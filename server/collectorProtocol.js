import crypto from 'node:crypto';
import {ImportError, importOptions} from './oece.js';
import {officialPageUrl} from './oeceSource.js';
import {communicationView,executionCommunication} from './collectorCommunication.js';

export const COLLECTOR_VERSION = 2;
export const OBJECTS = ['Servicios','Bienes','Obras'];
export {SOURCE_ENDPOINT} from './oeceSource.js';
export const MAX_DETAILS = 5;
export const LEASE_MS = 4*60*1000;
export const isUuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);

export function defaultCollector() {
  return {config:{objects:[...OBJECTS],days:7,max_records:20,revision:1,updated_at:null},progress:null,active_run:null,last_run:null};
}
export function parseCollectorConfig(body) {
  if (!Array.isArray(body?.objects) || !body.objects.length || body.objects.length>3 ||
      new Set(body.objects).size!==body.objects.length || body.objects.some(value=>!OBJECTS.includes(value))) {
    throw new ImportError('Selecciona Servicios, Bienes, Obras o una combinación sin duplicados.',422);
  }
  const days=Number(body.days), max_records=Number(body.max_records);
  if (!Number.isInteger(days)||days<0||days>30) throw new ImportError('El rango permitido es de 0 a 30 días.',422);
  if (![20,40,60,80,100].includes(max_records)) throw new ImportError('El límite debe ser 20, 40, 60, 80 o 100 procesos por ejecución.',422);
  return {objects:OBJECTS.filter(value=>body.objects.includes(value)),days,max_records};
}
export function updateCollectorConfig(state, body, now=new Date()) {
  const collector=state.collector || defaultCollector();
  if (body.revision!==collector.config.revision) throw new ImportError('La configuración cambió. Actualiza el panel antes de guardar.',409);
  const config=parseCollectorConfig(body);
  const old=collector.config;
  const restart=old.days!==config.days || JSON.stringify(old.objects)!==JSON.stringify(config.objects);
  if (!restart && old.max_records===config.max_records) return collector;
  collector.config={...config,revision:old.revision+1,updated_at:now.toISOString()};
  // Any in-flight upload has to re-plan against the new revision.
  if (collector.active_run) finishRun(state,collector,'INTERRUPTED','CONFIG_CHANGED',now);
  if (restart) collector.progress=null;
  state.collector=collector;
  return collector;
}
export function streamTargets(config) { return config.objects.length===3?['Todos']:[...config.objects]; }
export function newProgress(config, now=new Date()) {
  const range=importOptions({dias_atras:config.days,objeto:'Todos'},now);
  return {cycle_id:crypto.randomUUID(),startDate:range.startDate,endDate:range.endDate,
    streams:streamTargets(config),stream_index:0,cursor:null,pages:0,records:0,complete:false,started_at:now.toISOString()};
}
export function pageOptions(progress) {
  return {startDate:progress.startDate,endDate:progress.endDate,target:progress.streams[progress.stream_index]};
}
export function sourcePageUrl(options,cursor=null) {
  try {return officialPageUrl(options,cursor);} catch(error) {throw new ImportError(error.message,422);}
}
export function jobFor(collector) {
  const p=collector.progress, run=collector.active_run;
  return {protocol_version:2,run_id:run.run_id,revision:collector.config.revision,cycle_id:p.cycle_id,
    ...pageOptions(p),stream_index:p.stream_index,cursor:p.cursor,max_records:collector.config.max_records,
    max_pages:collector.config.max_records/20,detail_limit:MAX_DETAILS};
}
export function collectorView(collector=defaultCollector(),now=new Date()) {
  const progress=collector.progress;
  return {...collector,communication:communicationView(collector,now),protocol_version:2,pending_count:progress?.complete?0:null,
    continuation_available:Boolean(progress?.cursor),has_more:progress? !progress.complete:null,
    streams_pending:progress&&!progress.complete?progress.streams.length-progress.stream_index:0};
}
export function finishRun(state,collector,status,errorCode,now=new Date()) {
  const run=collector.active_run;
  if (!run) return;
  const entry=state.cronHistory.find(item=>item.run_id===run.run_id);
  if (entry) {
    entry.estado=status;entry.finalizado_en=now.toISOString();entry.duracion_segundos=(now-new Date(entry.iniciado_en))/1000;
    entry.error=errorCode||null;entry.extraccion_parcial=!collector.progress?.complete;
    entry.pendientes=collector.progress?.complete?0:null;
    executionCommunication(collector,entry,now);
    collector.last_run={...entry};
    state.ultimoEstadoEtl={status:status==='COMPLETED'?'completed':status==='PARTIAL'?'partial':'failed',
      ultima_ejecucion:entry.finalizado_en,resultado:entry.resultado||null,error:entry.error};
  }
  collector.active_run=null;
}
