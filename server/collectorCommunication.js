import {ImportError} from './oeceCore.js';
export const RECENT_MS=12*60*1000;
export const MAX_INSTALLATIONS=4;
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export function installation(collector,id,mode,now=new Date()) {
  if(!uuid(id)||!['scheduled','portable'].includes(mode))throw new ImportError('Identificador o modo de instalación inválido.',422);
  collector.communication ||= {installations:[]};
  let item=collector.communication.installations.find(item=>item.id===id);
  if(!item){
    collector.communication.installations.sort((a,b)=>String(b.last_seen_at).localeCompare(String(a.last_seen_at)));
    collector.communication.installations=collector.communication.installations.slice(0,MAX_INSTALLATIONS-1);
    item={id,mode,last_applied_config:null,last_execution:null};collector.communication.installations.push(item);
  }
  Object.assign(item,{mode,last_seen_at:now.toISOString(),client_version:3});
  return item;
}
export function recordHeartbeat(collector,body,now=new Date()) {
  if(Buffer.byteLength(JSON.stringify(body))>2048)throw new ImportError('El pulso supera 2 KiB.',413);
  if(Object.keys(body).some(key=>!['device_id','mode','client_version','schedule','pulse_task'].includes(key))||body.client_version!==3)throw new ImportError('Formato de pulso no compatible.',422);
  const schedule=body.schedule;
  if(!schedule||Object.keys(schedule).some(key=>!['state','next_run'].includes(key))||!['enabled','disabled','unavailable','manual'].includes(schedule.state)||!['enabled','disabled','unavailable'].includes(body.pulse_task))throw new ImportError('Estado del programador inválido.',422);
  let next=null;
  if(schedule.next_run!==null) {
    if(typeof schedule.next_run!=='string'||!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(schedule.next_run)||!Number.isFinite(Date.parse(schedule.next_run))||Math.abs(Date.parse(schedule.next_run)-now.getTime())>8*86400000)throw new ImportError('Próximo horario inválido.',422);
    next=new Date(schedule.next_run).toISOString();
  }
  if(schedule.state!=='enabled'&&next!==null)throw new ImportError('Un programador sin habilitar no puede anunciar un horario.',422);
  if(body.mode==='portable'&&schedule.state!=='manual')throw new ImportError('La instalación de presentación informa ejecución manual.',422);
  if(body.mode==='scheduled'&&schedule.state==='manual')throw new ImportError('El programador Windows debe informar su estado real.',422);
  const item=installation(collector,body.device_id,body.mode,now);
  item.schedule={state:schedule.state,next_run:next};item.pulse_task=body.pulse_task;
  return {status:'received',server_time:now.toISOString(),config_revision:collector.config.revision};
}
export function executionCommunication(collector,entry,now=new Date(),applied=false) {
  const item=collector.communication?.installations.find(item=>item.id===entry.device_id);
  if(!item)return;
  item.last_seen_at=now.toISOString();
  item.last_execution={run_id:entry.run_id,started_at:entry.iniciado_en,finished_at:entry.finalizado_en,status:entry.estado,pages:entry.paginas};
  if(applied){item.last_applied_config=structuredClone(entry.configuracion_aplicada);item.last_applied_at=now.toISOString();}
}
export function communicationView(collector,now=new Date()) {
  const items=collector.communication?.installations||[];
  return {recent_minutes:RECENT_MS/60000,server_time:now.toISOString(),installations:items.map(item=>({...item,
    recency:now.getTime()-Date.parse(item.last_seen_at)<=RECENT_MS?'recent':'stale',
    update_pending:item.last_applied_config?.revision!==collector.config.revision,
    next_run_expired:item.schedule?.next_run?Date.parse(item.schedule.next_run)<=now.getTime():false,
  })).sort((a,b)=>String(b.last_seen_at).localeCompare(String(a.last_seen_at)))};
}
