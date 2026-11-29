import crypto from 'node:crypto';
import {fetchOecePage,uploadedOeceBatch,LIMITS} from '../server/oece.js';
import {fetchOeceDetail,confirmedDeadline} from '../server/oeceDetails.js';
import {sourcePageUrl,isUuid} from '../server/collectorProtocol.js';
import {APP_API} from './sync-oece-local.mjs';

const MAX_RUN_MS=120000;
function failure(message,code='LOCAL_ERROR') {const error=Error(message);error.collector_code=code;return error;}

export async function runIncrementalCollector({fetchPage=fetchOecePage,fetchDetail=fetchOeceDetail,
  fetchImpl=fetch,sourceFetch=fetch,getToken,elapsedClock=()=>Date.now(),runId=crypto.randomUUID(),deviceId,deviceMode='scheduled'}={}) {
  const token=await getToken();
  if(!/^lc_[A-Za-z0-9_-]{43}$/.test(token)) throw Error('La credencial del recolector no es válida.');
  if(!isUuid(runId)) throw Error('Identificador de ejecución inválido.');
  if(deviceId!==undefined&&(!isUuid(deviceId)||!['scheduled','portable'].includes(deviceMode)))throw Error('Instalación de recolector inválida.');
  let health;
  try {health=await fetchImpl(APP_API+'/api/v1/health',{redirect:'error',signal:AbortSignal.timeout(90000)});}
  catch {throw Error('No se pudo despertar el backend de Render.');}
  if(!health.ok) throw Error('El backend no está disponible.');
  async function post(route,body) {
    let response;
    try {response=await fetchImpl(APP_API+route,{method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});}
    catch {throw failure('Operación sin respuesta confirmada. Revisa el historial antes de repetir; no hubo reintentos de carga.','UPLOAD_UNCONFIRMED');}
    let data;
    try {data=await response.json();}catch {throw failure('El backend no devolvió JSON; revisa el historial.','UPLOAD_UNCONFIRMED');}
    if(!response.ok) throw failure('El backend rechazó la operación (HTTP '+response.status+'). '+String(data.detail||'Revisa la configuración.'));
    return data;
  }
  const plan=await post('/api/v1/etl/collector/plan',{protocol_version:2,run_id:runId,...(deviceId?{device_id:deviceId,device_mode:deviceMode}:{})});
  let job=plan.job;
  if(plan.status!=='ready'||job?.protocol_version!==2||job.run_id!==runId||![1,2,3,4,5].includes(job.max_pages)) throw Error('El backend no confirmó un plan de extracción compatible.');
  const started=elapsedClock();let detailsUsed=0,pages=0,last;
  try {
    while(job && pages<job.max_pages) {
      if(pages && elapsedClock()-started>MAX_RUN_MS) {
        const closed=await post('/api/v1/etl/collector/finish',{run_id:runId,status:'PARTIAL',error_code:'TIME_LIMIT'});
        return {status:'success',mode:'local_collector',collector_version:2,resultado:closed.resultado||last?.resultado,stopped_by_time:true};
      }
      const options={startDate:job.startDate,endDate:job.endDate,target:job.target,cursor:job.cursor,incremental:true};
      let batch;
      try {batch=await fetchPage(options,{fetchImpl:sourceFetch});}
      catch(error){throw failure(error.message,'OECE_FETCH');}
      if(!Array.isArray(batch.records)||batch.records.length>20) throw failure('OECE devolvió una página inválida.','OECE_FETCH');
      const nextCursor=batch.hasMore?sourcePageUrl(options,batch.nextCursor):null;
      if(batch.hasMore && (!batch.nextCursor||!batch.records.length||nextCursor===job.cursor)) throw failure('La página oficial no proporciona una continuación válida.','OECE_FETCH');
      let detailCount=0,warnings=0;
      const rows=[...batch.records];
      // At most five official detail requests per run. An unavailable detail never invents a deadline.
      for(let i=0;i<rows.length && detailsUsed<Math.min(job.detail_limit||0,5);i++) {
        if(elapsedClock()-started>MAX_RUN_MS-45000) break;
        const row=rows[i];
        if(confirmedDeadline(row.compiledRelease?.tender,row.compiledRelease?.tender?.datePublished))continue;
        detailsUsed++;detailCount++;
        try {
          const enriched=await fetchDetail(row,{fetchImpl:sourceFetch});
          uploadedOeceBatch({records:[enriched]},options);
          const candidate=[...rows];candidate[i]=enriched;
          if(Buffer.byteLength(JSON.stringify(candidate))<LIMITS.bytes-32768) rows[i]=enriched;
          else warnings++;
        } catch {warnings++;}
      }
      if(rows.length) uploadedOeceBatch({records:rows},options);
      const body={protocol_version:2,run_id:runId,revision:job.revision,cycle_id:job.cycle_id,
        stream_index:job.stream_index,cursor:job.cursor,next_cursor:nextCursor,package:{records:rows},
        details_count:detailCount,detail_warnings:warnings};
      if(Buffer.byteLength(JSON.stringify(body))>LIMITS.bytes) throw Error('El lote completo supera 2 MiB. El cursor no se avanzó.');
      last=await post('/api/v1/etl/collector',body);pages++;
      if(last.status!=='success'||last.mode!=='local_collector'||last.collector_version!==2) throw failure('No se confirmó la carga del recolector.','UPLOAD_UNCONFIRMED');
      if(last.run_complete) return last;
      const next=last.next;
      if(!next||next.run_id!==runId||next.cycle_id!==job.cycle_id||next.revision!==job.revision||next.max_pages!==job.max_pages) throw Error('La continuación del backend no es compatible.');
      job=next;
    }
    throw Error('Se alcanzó el límite de páginas sin una confirmación de cierre. Revisa el historial.');
  } catch(error) {
    // Release only the run lease; never retry an upload that may already have committed.
    try {await post('/api/v1/etl/collector/finish',{run_id:runId,status:'FAILED',error_code:error.collector_code||'LOCAL_ERROR'});}catch {}
    throw error;
  }
}
