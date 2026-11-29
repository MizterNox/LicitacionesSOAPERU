import {fetchOeceJson} from './oeceHttp.js';
export {fetchOeceJson} from './oeceHttp.js';
import crypto from 'node:crypto';
import { scoreTender,SCORING_VERSION } from './scorer.js';
import {officialPageUrl} from './oeceSource.js';
import {recordState,confirmedDeadline} from './oeceDetails.js';

import {LIMITS,ImportError} from './oeceCore.js';
export {LIMITS,ImportError} from './oeceCore.js';
const categories = {Servicios:'services',Bienes:'goods',Obras:'works'};
export function importOptions(body={},now=new Date()) {
  const days=Number(body.dias_atras ?? 7);
  const target=body.objeto ?? 'Todos';
  if(!Number.isInteger(days)||days<0||days>30) throw new ImportError('El rango permitido es de 0 a 30 días.',422);
  if(!['Todos',...Object.keys(categories)].includes(target)) throw new ImportError('Objeto contractual inválido.',422);
  if(body.max_pages!==undefined && Number(body.max_pages)!==1) throw new ImportError('Esta fase permite una sola página de hasta 20 procesos.',422);
  const end=now.toLocaleDateString('en-CA',{timeZone:'America/Lima'});
  const start=new Date(end+'T12:00:00Z');start.setUTCDate(start.getUTCDate()-days);
  return {startDate:start.toISOString().slice(0,10),endDate:end,target};
}
export async function fetchOecePage(options,{fetchImpl=fetch}={}) {
  let url;
  try {url=officialPageUrl(options,options.cursor||null);}catch(error){throw new ImportError(error.message,422);}
  const {data,bytes}=await fetchOeceJson(new URL(url),{fetchImpl});
  if(!Array.isArray(data.records)||data.records.length>LIMITS.records)throw new ImportError('OECE devolvió una página inválida o mayor de 20 procesos.');
  let nextCursor=data.links?.next||null;
  if(options.incremental && nextCursor) {
    try {nextCursor=officialPageUrl(options,nextCursor);}catch(error){throw new ImportError(error.message,422);}
    if(nextCursor===options.cursor || !data.records.length)throw new ImportError('OECE devolvió una continuación repetida o vacía.');
  }
  return {records:data.records,hasMore:Boolean(nextCursor),nextCursor,bytes,sourceUrl:url};
}
const date=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)) ? value : null;
const positive=value=>typeof value==='number' && Number.isFinite(value) && value>0 ? value : null;
function officialUrl(value){
  try{const u=new URL(value);return u.protocol==='https:' && ['seace.gob.pe','oece.gob.pe'].some(d=>u.hostname===d||u.hostname.endsWith('.'+d)) ? u.href : null;}catch{return null;}
}
export function normalizeRecord(record,options,now=new Date()) {
  const r=record?.compiledRelease,t=r?.tender,ocid=record?.ocid;
  if(!r||!t||typeof ocid!=='string'||!ocid.startsWith('ocds-dgv273-')||(r.ocid && r.ocid!==ocid))return null;
  const published=date(t.datePublished),updated=date(r.date);
  if(!published||!updated||published.slice(0,10)<options.startDate||published.slice(0,10)>options.endDate)return null;
  const category=Object.entries(categories).find(([,v])=>v===t.mainProcurementCategory)?.[0] || 'Sin especificar';
  if(options.target!=='Todos' && category!==options.target)return null;
  const buyer=r.buyer || t.procuringEntity || {};
  const party=(r.parties || []).find(p=>p.id===buyer.id) || {};
  const region=party.address?.department || party.address?.region || '';
  const amount=positive(t.value?.amount),currency=t.value?.currency || null;
  const amountPen=currency==='PEN'?amount:positive(t.value?.amount_PEN);
  const deadline=confirmedDeadline(t,published);
  const {status,origin:statusOrigin,itemStates}=recordState(t,deadline,now);
  const enquiryEnd=date(t.enquiryPeriod?.endDate),enquiryStart=date(t.enquiryPeriod?.startDate);
  const enquiryDeadline=enquiryEnd&&enquiryStart&&Date.parse(enquiryEnd)>Date.parse(enquiryStart)?enquiryEnd:null;
  const scored=scoreTender({titulo:t.title,descripcion:t.description,objeto_contratacion:category,monto_estimado:amountPen,
    region,entidad_nombre:buyer.name,tipo_proceso:t.procurementMethodDetails,fecha_publicacion:published,raw_payload:r});
  const docs=(Array.isArray(t.documents)?t.documents:[]).map(d=>({id:String(d.id||''),nombre:String(d.title||'Documento oficial'),
    formato:d.format||'',actualizado:d.datePublished||null,url:officialUrl(d.url)})).filter(d=>d.url);
  const raw={ocid,id:r.id,date:r.date,buyer,tender:{...t,documents:(t.documents||[]).filter(d=>officialUrl(d.url))}};
  // Do not copy bidder/person lists into the app's public record.
  delete raw.tender.tenderers;
  return {...scored,id:ocid,ocid,id_proceso:String(t.id||''),codigo_seace:String(t.title||t.id||ocid),entidad:buyer.name||'Entidad no especificada',
    entidad_ruc:party.identifier?.scheme==='PE-RUC'?party.identifier.id:null,
    objeto:String(t.description||t.title||''),descripcion_limpia:String(t.description||t.title||''),descripcion_original:String(t.description||''),
    tipo_objeto:category,tipo_proceso:t.procurementMethodDetails||'',modalidad:t.procurementMethodDetails||'',
    estado:status,estado_fuente:t.status||null,estado_origen:statusOrigin,estados_items:itemStates,fecha_publicacion:published.slice(0,10),fecha_limite:deadline,
    fecha_limite_fuente:deadline?'tender.tenderPeriod':null,fecha_consultas_fin:enquiryDeadline,normalization_version:2,
    valor_estimado:amountPen,moneda:'PEN',valor_original:amount,moneda_original:currency,region,
    rubro:scored.primary_tag!=='OTROS'&&scored.primary_tag!=='EXCLUIDO'?'Tecnología y Software':'Otros',
    rubro_confianza:null,ia_estado:'SCORING_REGLAS',palabras_clave:scored.matched_keywords,
    relevance_score:scored.relevance_score,match_score:scored.relevance_score,primary_tag:scored.primary_tag,
    matched_tags:scored.matched_tags,matched_keywords:scored.matched_keywords,
    is_minor_contract:scored.is_minor_contract,es_menor_cuantia:scored.is_minor_contract,
    documentos:docs,items:(t.items||[]).map(i=>({id:String(i.id||''),codigo_cubso:i.classification?.scheme==='CUBSO'?i.classification.id:null,
      descripcion:i.description||'',cantidad:i.quantity??null,unidad:i.unit?.name||'',estado:i.statusDetails||i.status||'Sin especificar'})),
    hitos:[{nombre:'Convocatoria publicada',fecha:published},...(enquiryDeadline?[{nombre:'Cierre de consultas',fecha:enquiryDeadline}]:[]),...(deadline?[{nombre:'Cierre de ofertas',fecha:deadline}]:[])],fase_actual:null,motivos_ia:[...scored.classification_reasons,'Afinidad TI calculada por reglas de 0 a 100; no es una probabilidad ni IA generativa.'],
    raw_payload:raw,source:'OECE_OCDS',source_updated_at:updated,source_fingerprint:crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex'),
    source_url:'https://contratacionesabiertas.oece.gob.pe/api/v1/record/'+encodeURIComponent(ocid),imported_at:now.toISOString()};
}
export function mergeBatch(state,batch,options,now=new Date()) {
  const result={total_extraidos:batch.records.length,total_guardados_db:0,total_nuevos:0,total_actualizados:0,total_ignorados:0,total_invalidos:0,
    nuevos_ocids:[],hay_mas:batch.hasMore,limite:LIMITS.records,paginas:1,bytes:batch.bytes,fecha_desde:options.startDate,fecha_hasta:options.endDate};
  const byId=new Map(state.tenders.map((t,i)=>[t.ocid,i]));
  for(const raw of batch.records) {
    const item=normalizeRecord(raw,options,now);
    if(!item){result.total_invalidos++;continue;}
    if(batch.method)item.import_method=batch.method;
    const idx=byId.get(item.ocid),old=idx===undefined?null:state.tenders[idx];
    if(old && (old.source!=='OECE_OCDS'||Date.parse(old.source_updated_at)>Date.parse(item.source_updated_at)||(old.source_fingerprint===item.source_fingerprint && (old.normalization_version||1)>=2 && old.scoring_version>=SCORING_VERSION && old.estado===item.estado))){
      result.total_ignorados++;continue;
    }
    if(old){state.tenders[idx]=item;result.total_actualizados++;}
    else{byId.set(item.ocid,state.tenders.length);state.tenders.push(item);result.total_nuevos++;result.nuevos_ocids.push(item.ocid);}
    result.total_guardados_db++;
  }
  return result;
}

// Files are supplied by an authenticated administrator, not fetched by the server.
export function uploadedOeceBatch(payload,options,now=new Date()) {
 const rows=payload?.records;
 if(!Array.isArray(rows)||rows.length===0||rows.length>LIMITS.records)throw new ImportError('El archivo debe contener entre 1 y 20 records OCDS con compiledRelease.',422);
 const bytes=Buffer.byteLength(JSON.stringify(rows),'utf8');
 if(bytes>LIMITS.bytes)throw new ImportError('El archivo supera el límite de 2 MiB.',413);
 try {
  for(const row of rows)if(!normalizeRecord(row,options,now))throw Error('Invalid record');
 } catch {throw new ImportError('El archivo contiene procesos inválidos o fuera del rango y objeto seleccionados.',422);}
 return {records:rows,hasMore:Boolean(payload.links?.next||payload.has_more),bytes,method:'manual_json'};
}
