import crypto from 'node:crypto';
import {hydrate,records,persist} from './database.js';
import {ImportError,uploadedOeceBatch,mergeBatch,LIMITS} from './oece.js';
import {defaultCollector,newProgress,jobFor,pageOptions,sourcePageUrl,finishRun,isUuid,LEASE_MS,MAX_DETAILS,collectorView} from './collectorProtocol.js';
import {recordHeartbeat,installation,executionCommunication} from './collectorCommunication.js';

export function createCollectorHandlers({pool,collectorAuth={},clock=()=>new Date()}={}) {
  async function authorize(req,db) {
    if (!/^[a-f0-9]{64}$/.test(collectorAuth.tokenHash||'')||!/^\d+$/.test(String(collectorAuth.userId||''))) throw new ImportError('Recolector no configurado.',503);
    const header=req.headers.authorization||'';
    const token=header.startsWith('Bearer ')?header.slice(7):'';
    const digest=crypto.createHash('sha256').update(token).digest();
    if (!token||token.length>256||!crypto.timingSafeEqual(digest,Buffer.from(collectorAuth.tokenHash,'hex'))) throw new ImportError('Credencial de recolector no válida.',401);
    const {rows}=await db.query("select data->>'rol' as rol,data->>'activo' as activo from licitlens.records where collection='users' and id=$1",[String(collectorAuth.userId)]);
    if (rows.length!==1||rows[0].activo!=='true') throw new ImportError('Propietario del recolector no válido.',401);
    if (rows[0].rol!=='admin') throw new ImportError('El propietario debe conservar el rol administrador.',403);
  }
  function transaction(action,{settingsOnly=false}={}) {
    return async (req,res) => {
      if (!pool) return res.status(503).json({detail:'El recolector requiere PostgreSQL.'});
      let client;
      try {
        await authorize(req,pool);
        client=await pool.connect();await client.query('begin');
        await client.query("set local statement_timeout='10s'");
        await client.query('select pg_advisory_xact_lock(734021)');
        await authorize(req,client);
        const {rows}=await client.query(settingsOnly?"select collection,id,data from licitlens.records where collection='settings' and id='app'":'select collection,id,data from licitlens.records order by collection,id');
        const settings=rows[0]?.data||{};
        const state=settingsOnly?{collector:settings.collector||defaultCollector()}:hydrate(rows);
        const before=settingsOnly?null:records(state);
        state.collector ||= defaultCollector();
        const result=action(req.body||{},state,state.collector,clock());
        if(settingsOnly)await client.query('insert into licitlens.records(collection,id,data) values($1,$2,$3::jsonb) on conflict(collection,id) do update set data=excluded.data',['settings','app',JSON.stringify({...settings,collector:state.collector})]);
        else await persist(client,before,state);
        await client.query('commit');
        res.setHeader('Cache-Control','no-store');
        return res.json(result);
      } catch (error) {
        if (client) await client.query('rollback').catch(()=>{});
        return res.status(error instanceof ImportError?error.status:503).json({detail:error instanceof ImportError?error.message:'No se confirmó la operación del recolector.'});
      } finally {client?.release();}
    };
  }
  const plan=transaction((body,state,collector,now) => {
    if (body.protocol_version!==2||!isUuid(body.run_id)) throw new ImportError('Versión o identificador de ejecución inválido.',422);
    if (state.cronHistory.some(entry=>entry.run_id===body.run_id)) throw new ImportError('Esta ejecución ya fue registrada. Revisa el historial antes de iniciar otra.',409);
    if(body.device_id!==undefined)installation(collector,body.device_id,body.device_mode,now);
    if (collector.active_run) {
      if (new Date(collector.active_run.expires_at)>now) throw new ImportError('Ya existe una ejecución del recolector en curso. Espera a que termine.',409);
      finishRun(state,collector,'INTERRUPTED','LEASE_EXPIRED',now);
    }
    if (!collector.progress||collector.progress.complete) collector.progress=newProgress(collector.config,now);
    collector.active_run={run_id:body.run_id,device_id:body.device_id||null,expires_at:new Date(now.getTime()+LEASE_MS).toISOString(),pages:0,records:0,details:0};
    const p=collector.progress;
    state.cronHistory.unshift({id:state.nextCronId(),run_id:body.run_id,iniciado_en:now.toISOString(),finalizado_en:null,
      tipo_ejecucion:'AUTOMATICO',origen:'WINDOWS_COLLECTOR',actor:'collector',collector_version:2,device_id:body.device_id||null,
      ejecutado_por:Number(collectorAuth.userId),estado:'RUNNING',objetos_procesados:collector.config.objects,
      configuracion_aplicada:{...collector.config},cycle_id:p.cycle_id,fecha_desde:p.startDate,fecha_hasta:p.endDate,
      total_extraidos:0,total_guardados:0,total_nuevos:0,total_actualizados:0,total_ignorados:0,total_invalidos:0,
      paginas:0,detalles_consultados:0,advertencias_detalle:0,duracion_segundos:0,error:null});
    state.cronHistory=state.cronHistory.slice(0,100);
    executionCommunication(collector,state.cronHistory[0],now);
    return {status:'ready',job:jobFor(collector),progress:collectorView(collector).progress};
  });
  const upload=transaction((body,state,collector,now) => {
    const run=collector.active_run,p=collector.progress;
    if (!run||body.run_id!==run.run_id||new Date(run.expires_at)<=now) throw new ImportError('La ejecución terminó o caducó; vuelve a iniciarla.',409);
    if (body.protocol_version!==2||body.revision!==collector.config.revision||body.cycle_id!==p.cycle_id||
        body.stream_index!==p.stream_index||(body.cursor??null)!==p.cursor) throw new ImportError('El cursor o la configuración cambió. No se avanzó el recorrido.',409);
    const options=pageOptions(p);
    const rows=body.package?.records;
    if (!Array.isArray(rows)||rows.length>20) throw new ImportError('El lote debe tener de 0 a 20 procesos.',422);
    if (Buffer.byteLength(JSON.stringify(body))>LIMITS.bytes) throw new ImportError('El lote supera 2 MiB.',413);
    if(body.next_cursor!==null && (typeof body.next_cursor!=='string'||!body.next_cursor)) throw new ImportError('Falta la continuación explícita de OECE.',422);
    const next=body.next_cursor===null?null:sourcePageUrl(options,body.next_cursor);
    if (next && (!rows.length||next===p.cursor)) throw new ImportError('OECE devolvió una continuación vacía o repetida.',422);
    const details=body.details_count??0,warnings=body.detail_warnings??0;
    if (!Number.isInteger(details)||details<0||run.details+details>MAX_DETAILS||!Number.isInteger(warnings)||warnings<0||warnings>details) throw new ImportError('Contadores de detalle inválidos.',422);
    if (run.pages+1>collector.config.max_records/20||run.records+rows.length>collector.config.max_records) throw new ImportError('Se alcanzó el límite configurado de esta ejecución.',422);
    const batch=rows.length?uploadedOeceBatch({records:rows,has_more:Boolean(next)},options,now):{records:[],hasMore:false,bytes:0};
    batch.method='windows_collector';
    const result=mergeBatch(state,batch,options,now);
    run.pages++;run.records+=rows.length;run.details+=details;
    p.pages++;p.records+=rows.length;p.cursor=next;
    if (!next) {
      p.stream_index++;
      if (p.stream_index>=p.streams.length) {p.complete=true;p.completed_at=now.toISOString();}
    }
    const entry=state.cronHistory.find(item=>item.run_id===run.run_id);
    for (const key of ['total_extraidos','total_nuevos','total_actualizados','total_ignorados','total_invalidos']) entry[key]+=result[key];
    entry.total_guardados+=result.total_guardados_db;entry.paginas=run.pages;
    entry.detalles_consultados=run.details;entry.advertencias_detalle+=warnings;
    executionCommunication(collector,entry,now,true);
    entry.resultado={total_extraidos:entry.total_extraidos,total_nuevos:entry.total_nuevos,total_actualizados:entry.total_actualizados,
      total_guardados_db:entry.total_guardados,total_ignorados:entry.total_ignorados,total_invalidos:entry.total_invalidos,
      paginas:entry.paginas,hay_mas:!p.complete,pendientes:p.complete?0:null,hay_continuacion:Boolean(p.cursor),
      extraccion_parcial:!p.complete,limite:collector.config.max_records,fecha_desde:p.startDate,fecha_hasta:p.endDate};
    const done=p.complete||run.pages>=collector.config.max_records/20||run.records>=collector.config.max_records;
    const nextJob=done?null:jobFor(collector);
    if (done) finishRun(state,collector,p.complete?'COMPLETED':'PARTIAL',null,now);
    return {status:'success',mode:'local_collector',collector_version:2,run_complete:done,cycle_complete:p.complete,
      resultado:entry.resultado,next:nextJob};
  });
  const finish=transaction((body,state,collector,now) => {
    if (!isUuid(body.run_id)||!['FAILED','PARTIAL'].includes(body.status)) throw new ImportError('Cierre de ejecución inválido.',422);
    if (collector.active_run?.run_id!==body.run_id) return {status:'unchanged',message:'La ejecución ya no está activa. Revisa el historial.'};
    const code=['OECE_FETCH','UPLOAD_UNCONFIRMED','TIME_LIMIT','LOCAL_ERROR'].includes(body.error_code)?body.error_code:'LOCAL_ERROR';
    const result=state.cronHistory.find(item=>item.run_id===body.run_id)?.resultado||null;
    finishRun(state,collector,body.status,code,now);
    return {status:'closed',resultado:result};
  });
  const heartbeat=transaction((body,state,collector,now)=>recordHeartbeat(collector,body,now),{settingsOnly:true});
  return {plan,upload,finish,heartbeat};
}
