import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {defaultCollector,updateCollectorConfig,newProgress,sourcePageUrl,collectorView,LEASE_MS} from './collectorProtocol.js';
import {createCollectorHandlers} from './collectorRoutes.js';
import {records,emptyStore} from './database.js';
import {normalizeRecord,mergeBatch} from './oece.js';
import {recordState,confirmedDeadline,fetchOeceDetail} from './oeceDetails.js';
import {RECENT_MS,communicationView,recordHeartbeat} from './collectorCommunication.js';

const now=new Date('2026-11-29T17:00:00Z');
const opts={startDate:'2026-11-22',endDate:'2026-11-29',target:'Todos'};
const fixture=(id='1',category='services')=>({ocid:'ocds-dgv273-'+id,compiledRelease:{date:'2026-11-29T10:00:00Z',tender:{id,title:'Servicio de software',datePublished:'2026-11-28T10:00:00-05:00',mainProcurementCategory:category}}});
function cursor(options=opts,value='next') {
  const url=new URL(sourcePageUrl(options));url.searchParams.set('searchAfter',value);return sourcePageUrl(options,url.href);
}
test('configuration is revisioned, validates bounds and only resets the cycle when filters change',()=>{
  const state={collector:defaultCollector(),cronHistory:[]};
  state.collector.progress=newProgress(state.collector.config,now);
  const cycle=state.collector.progress.cycle_id;
  updateCollectorConfig(state,{objects:['Obras','Bienes','Servicios'],days:7,max_records:40,revision:1},now);
  assert.equal(state.collector.config.revision,2);assert.equal(state.collector.progress.cycle_id,cycle);
  assert.throws(()=>updateCollectorConfig(state,{objects:['Servicios'],days:7,max_records:20,revision:1},now),/cambió/);
  for(const patch of [{objects:[]},{objects:['Servicios','Servicios']},{objects:['Otro']},{days:31},{days:-1},{max_records:101},{max_records:21}]) {
    assert.throws(()=>updateCollectorConfig(state,{...state.collector.config,...patch},now));
  }
  updateCollectorConfig(state,{objects:['Servicios','Obras'],days:30,max_records:40,revision:2},now);
  assert.equal(state.collector.progress,null);
  assert.deepEqual(newProgress(state.collector.config,now).streams,['Servicios','Obras']);
});
test('continuations preserve all filters, are canonical and reject injected origins, parameters and duplicates',()=>{
  const valid=cursor();assert.equal(sourcePageUrl(opts,valid),valid);
  const bad=[valid.replace('https:','http:'),valid.replace('contratacionesabiertas.oece.gob.pe','evil.example'),valid+'#x',valid+'&size=20',valid+'&redirect=x',valid.replace('size=20','size=100'),valid.replace('2026-11-22','2026-11-01'),valid.replace('/recordsAfter','/record/x'),valid.replace('https://','https://user:password@'),valid.replace('searchAfter=next','searchAfter=')];
  for(const value of bad)assert.throws(()=>sourcePageUrl(opts,value));
  assert.throws(()=>sourcePageUrl({...opts,target:'Servicios'},valid));
  assert.equal(collectorView(defaultCollector()).pending_count,null);
});
test('changing configuration interrupts in-flight work while preserving confirmed progress for a limit-only change',()=>{
  const state={collector:defaultCollector(),cronHistory:[]};
  const collector=state.collector;collector.progress=newProgress(collector.config,now);collector.progress.cursor=cursor();collector.progress.pages=1;
  collector.active_run={run_id:crypto.randomUUID()};
  state.cronHistory.push({run_id:collector.active_run.run_id,iniciado_en:now.toISOString(),estado:'RUNNING'});
  updateCollectorConfig(state,{...collector.config,max_records:40},now);
  assert.equal(collector.active_run,null);assert.equal(collector.progress.cursor,cursor());assert.equal(state.cronHistory[0].estado,'INTERRUPTED');assert.equal(state.cronHistory[0].error,'CONFIG_CHANGED');
});
test('item states stay explicit and consultation dates do not become offer deadlines',()=>{
  assert.equal(recordState({items:[{status:'unsuccessful',statusDetails:'NULO'}]},null,now).status,'Nulo (según ítems)');
  assert.equal(recordState({items:[{statusDetails:'NULO'},{statusDetails:'ADJUDICADO'}]},null,now).status,'Estados distintos por ítem');
  assert.equal(recordState({items:[{statusDetails:'NULO'},{}]},null,now).status,'Estado no confirmado');
  assert.equal(recordState({status:'active'},null,now).status,'Activo (plazo no confirmado)');
  const t=fixture().compiledRelease.tender;t.enquiryPeriod={startDate:'2026-11-29T10:00:00Z',endDate:'2026-12-02T10:00:00Z'};
  let row=normalizeRecord({ocid:'ocds-dgv273-1',compiledRelease:{date:'2026-11-29T10:00:00Z',tender:t}},opts,now);
  assert.equal(row.fecha_limite,null);assert.equal(row.fecha_consultas_fin,t.enquiryPeriod.endDate);
  assert.deepEqual(row.hitos.map(h=>h.nombre),['Convocatoria publicada','Cierre de consultas']);
  t.tenderPeriod={startDate:t.datePublished,endDate:t.datePublished};assert.equal(confirmedDeadline(t,t.datePublished),null);
  t.tenderPeriod.endDate='2026-12-01T10:00:00Z';t.status='active';
  const raw={ocid:'ocds-dgv273-1',compiledRelease:{date:'2026-11-29T10:00:00Z',tender:t}};
  const state={tenders:[]};mergeBatch(state,{records:[raw]},opts,now);
  assert.equal(state.tenders[0].estado,'Vigente');
  assert.equal(mergeBatch(state,{records:[raw]},opts,new Date('2026-12-02T10:00:00Z')).total_actualizados,1);
  assert.equal(state.tenders[0].estado,'Plazo vencido');
});
test('official details must match identity, category and a source version at least as recent',async()=>{
  const row=fixture();
  const get=detail=>fetchOeceDetail(row,{fetchImpl:async(url,config)=>{
    assert.equal(url,'https://contratacionesabiertas.oece.gob.pe/api/v1/record/'+row.ocid);assert.equal(config.redirect,'error');
    return Response.json({records:[detail]});
  }});
  assert.deepEqual(await get(row),row);
  for(const change of [r=>r.ocid='other',r=>r.compiledRelease.date='2020-01-01T00:00:00Z',r=>r.compiledRelease.tender.id='other',r=>r.compiledRelease.tender.mainProcurementCategory='works']) {
    const changed=structuredClone(row);change(changed);await assert.rejects(get(changed));
  }
});

function database(config={}) {
  const store=emptyStore();store.users=[{id:1,rol:'admin',activo:true,email:'test@example.com'}];
  Object.assign(store.collector.config,config);
  let committed=records(store),pending;
  const db={events:[],failCommit:false,now:new Date(now),role:'admin',active:'true'};
  const query=async(sql,args)=>{
    db.events.push(sql);
    if(sql.includes("data->>'rol'"))return {rows:[{rol:db.role,activo:db.active}]};
    if(sql==='begin')pending=new Map(committed);
    if(sql.startsWith('select collection'))return {rows:[...pending.values()].filter(r=>!sql.includes("where collection='settings'")||r.collection==='settings').map(r=>({...r,data:JSON.parse(r.data)}))};
    if(sql.startsWith('insert into'))pending.set(args[0]+':'+args[1],{collection:args[0],id:args[1],data:args[2]});
    if(sql.startsWith('delete from'))pending.delete(args[0]+':'+args[1]);
    if(sql==='commit'){if(db.failCommit)throw Error('test commit failed');committed=pending;}
    if(sql==='rollback')pending=null;
    return {rows:[]};
  };
  const token='lc_'+'t'.repeat(43),auth={tokenHash:crypto.createHash('sha256').update(token).digest('hex'),userId:'1'};
  const pool={query,connect:async()=>({query,release(){}})};
  const handlers=createCollectorHandlers({pool,collectorAuth:auth,clock:()=>db.now});
  db.call=async(name,body,key=token)=>{
    const res={code:200,setHeader(){},status(code){this.code=code;return this},json(data){db.events.push('response');this.data=data;return this}};
    await handlers[name]({headers:{authorization:'Bearer '+key},body},res);return res;
  };
  db.read=key=>JSON.parse(committed.get(key).data);
  db.all=collection=>[...committed.values()].filter(r=>r.collection===collection).map(r=>JSON.parse(r.data));
  db.plan=()=>db.call('plan',{protocol_version:2,run_id:crypto.randomUUID()});
  return db;
}
const uploadBody=(job,rows=[fixture()],next=cursor({...opts,target:job.target}))=>({protocol_version:2,run_id:job.run_id,revision:job.revision,cycle_id:job.cycle_id,stream_index:job.stream_index,cursor:job.cursor,next_cursor:next,package:{records:rows},details_count:0,detail_warnings:0});
test('a bounded run commits data, cursor and history together and resumes the frozen window across runs',async()=>{
  const db=database();const {job}= (await db.plan()).data;
  const res=await db.call('upload',uploadBody(job));assert.equal(res.code,200);assert.equal(res.data.run_complete,true);assert.equal(res.data.cycle_complete,false);
  assert.equal(res.data.resultado.pendientes,null);assert.equal(res.data.resultado.hay_continuacion,true);
  const saved=db.read('settings:app').collector;
  assert.equal(saved.progress.cursor,cursor());assert.equal(saved.last_run.estado,'PARTIAL');assert.equal(saved.last_run.total_nuevos,1);assert.equal(saved.active_run,null);
  assert.equal(db.all('tenders').length,1);assert.equal(db.events.at(-2),'commit');assert.equal(db.events.at(-1),'response');
  db.now=new Date('2026-11-30T17:00:00Z');const resumed=(await db.plan()).data.job;
  assert.equal(resumed.cycle_id,job.cycle_id);assert.equal(resumed.endDate,'2026-11-29');assert.equal(resumed.cursor,cursor());
  const end=await db.call('upload',uploadBody(resumed,[],null));assert.equal(end.code,200);assert.equal(end.data.cycle_complete,true);assert.equal(end.data.resultado.pendientes,0);
  assert.equal(db.read('settings:app').collector.last_run.estado,'COMPLETED');
  const fresh=(await db.plan()).data.job;assert.notEqual(fresh.cycle_id,job.cycle_id);assert.equal(fresh.endDate,'2026-11-30');
});
test('replays, old cursors, stale revisions and duplicate plans never duplicate data or advance progress',async()=>{
  const db=database({max_records:40});const job=(await db.plan()).data.job;
  assert.equal((await db.plan()).code,409);
  assert.equal((await db.call('plan',{protocol_version:2,run_id:job.run_id})).code,409);
  for(const patch of [{revision:99},{cycle_id:crypto.randomUUID()},{cursor:cursor()},{stream_index:2},{next_cursor:undefined},{next_cursor:'https://evil.example/'},{details_count:6}]) {
    assert.equal((await db.call('upload',{...uploadBody(job),...patch})).code,patch.next_cursor!==undefined||Object.hasOwn(patch,'details_count')||Object.hasOwn(patch,'next_cursor')?422:409);
    assert.equal(db.read('settings:app').collector.progress.pages,0);
  }
  const first=await db.call('upload',uploadBody(job));assert.equal(first.data.run_complete,false);
  assert.equal((await db.call('upload',uploadBody(job))).code,409);assert.equal(db.all('tenders').length,1);
  const second=await db.call('upload',uploadBody(first.data.next,[fixture()],null));assert.equal(second.code,200);assert.equal(second.data.resultado.total_ignorados,1);
  assert.equal(db.all('tenders').length,1);assert.equal(db.read('settings:app').collector.last_run.paginas,2);
  assert.equal((await db.call('plan',{protocol_version:2,run_id:job.run_id})).code,409);
});
test('commit failure rolls back rows and cursor; lost confirmation cannot overwrite a completed run',async()=>{
  const db=database();const job=(await db.plan()).data.job;db.failCommit=true;
  assert.equal((await db.call('upload',uploadBody(job))).code,503);assert.equal(db.all('tenders').length,0);assert.equal(db.read('settings:app').collector.progress.cursor,null);
  db.failCommit=false;const completed=await db.call('upload',uploadBody(job,[fixture()],null));assert.equal(completed.data.cycle_complete,true);
  assert.equal((await db.call('finish',{run_id:job.run_id,status:'FAILED',error_code:'UPLOAD_UNCONFIRMED'})).data.status,'unchanged');
  assert.equal(db.read('settings:app').collector.last_run.estado,'COMPLETED');
});
test('expired or failed runs preserve previously confirmed pages and release the lease',async()=>{
  const db=database({max_records:40});const job=(await db.plan()).data.job;
  await db.call('upload',uploadBody(job));db.now=new Date(now.getTime()+LEASE_MS+1);
  assert.equal((await db.call('upload',uploadBody(job))).code,409);
  const next=(await db.plan()).data.job;assert.equal(next.cursor,cursor());
  assert.equal(db.all('cronHistory').find(h=>h.run_id===job.run_id).estado,'INTERRUPTED');
  const res=await db.call('finish',{run_id:next.run_id,status:'FAILED',error_code:'OECE_FETCH'});assert.equal(res.code,200);
  assert.equal(db.read('settings:app').collector.progress.pages,1);assert.equal(db.read('settings:app').collector.last_run.error,'OECE_FETCH');
});
test('category combinations advance on empty terminal pages with a shared page budget',async()=>{
  const db=database({objects:['Servicios','Obras'],max_records:40});const job=(await db.plan()).data.job;
  assert.equal(job.target,'Servicios');const first=await db.call('upload',uploadBody(job,[],null));assert.equal(first.data.next.target,'Obras');
  const last=await db.call('upload',uploadBody(first.data.next,[fixture('works','works')],null));assert.equal(last.data.cycle_complete,true);
  assert.equal(db.all('tenders')[0].tipo_objeto,'Obras');assert.equal(last.data.resultado.paginas,2);
});
test('detail and page limits apply across the whole execution and older source versions remain protected',async()=>{
  const db=database({max_records:40});const job=(await db.plan()).data.job;
  const first=await db.call('upload',{...uploadBody(job),details_count:5,detail_warnings:2});assert.equal(first.code,200);
  const next=first.data.next;
  assert.equal((await db.call('upload',{...uploadBody(next,[fixture()],null),details_count:1})).code,422);
  const old=fixture();old.compiledRelease.date='2026-11-28T10:00:00Z';
  const last=await db.call('upload',uploadBody(next,[old],cursor(opts,'third')));assert.equal(last.code,200);assert.equal(last.data.run_complete,true);
  assert.equal(last.data.resultado.total_ignorados,1);assert.equal(db.read('settings:app').collector.last_run.detalles_consultados,5);
  assert.equal(db.all('tenders')[0].source_updated_at,'2026-11-29T10:00:00Z');
  assert.equal((await db.call('upload',uploadBody(next))).code,409);
});
test('disabled owners, non-admin roles and wrong tokens cannot open transactions',async()=>{
  for(const scenario of ['disabled','role','token']) {
    const db=database();if(scenario==='disabled')db.active='false';if(scenario==='role')db.role='user';
    const res=await db.call('plan',{protocol_version:2,run_id:crypto.randomUUID()},scenario==='token'?'invalid':undefined);
    assert.equal(res.code,scenario==='role'?403:401);assert.equal(db.events.includes('begin'),false);
  }
});
const pulse=(id=crypto.randomUUID())=>({device_id:id,mode:'scheduled',client_version:3,schedule:{state:'enabled',next_run:'2026-11-30T14:00:00Z'},pulse_task:'enabled'});
test('heartbeats only update settings, preserve processes and cursor, require the collector token and commit before acknowledgement',async()=>{
  const db=database();const job=(await db.plan()).data.job;await db.call('upload',uploadBody(job));
  const progress=db.read('settings:app').collector.progress,history=db.all('cronHistory'),tenders=db.all('tenders');
  db.events.length=0;const sent=pulse();const result=await db.call('heartbeat',sent);
  assert.equal(result.code,200);assert.equal(result.data.status,'received');assert.equal(result.data.server_time,now.toISOString());
  assert.deepEqual(db.read('settings:app').collector.progress,progress);assert.deepEqual(db.all('cronHistory'),history);assert.deepEqual(db.all('tenders'),tenders);
  assert.ok(db.events.includes("select collection,id,data from licitlens.records where collection='settings' and id='app'"));
  assert.ok(!db.events.includes('select collection,id,data from licitlens.records order by collection,id'));
  assert.equal(db.events.at(-2),'commit');assert.equal(db.events.at(-1),'response');
  assert.equal((await db.call('heartbeat',sent,'not-the-token')).code,401);
  db.failCommit=true;db.now=new Date(now.getTime()+60000);
  assert.equal((await db.call('heartbeat',sent)).code,503);
  assert.equal(db.read('settings:app').collector.communication.installations[0].last_seen_at,now.toISOString());
});
test('a pulse cannot claim applied configuration; a confirmed page applies it and records its installation execution',async()=>{
  const db=database();const id=crypto.randomUUID();await db.call('heartbeat',pulse(id));
  let collector=db.read('settings:app').collector;
  assert.equal(communicationView(collector,now).installations[0].update_pending,true);
  assert.equal(collector.communication.installations[0].last_applied_config,null);
  assert.equal((await db.call('heartbeat',{...pulse(id),applied_revision:1})).code,422);
  const plan=await db.call('plan',{protocol_version:2,run_id:crypto.randomUUID(),device_id:id,device_mode:'scheduled'});
  assert.equal(plan.code,200);await db.call('upload',uploadBody(plan.data.job));
  collector=db.read('settings:app').collector;
  const item=communicationView(collector,now).installations[0];assert.equal(item.update_pending,false);assert.equal(item.last_applied_config.revision,1);assert.equal(item.last_execution.status,'PARTIAL');
  await db.call('heartbeat',pulse(id));assert.equal(db.read('settings:app').collector.communication.installations[0].last_execution.status,'PARTIAL');
});
test('communication freshness, pending changes and reported schedules stay distinct and bounded',()=>{
  const collector=defaultCollector();assert.equal(communicationView(collector,now).installations.length,0);
  const body=pulse();recordHeartbeat(collector,body,now);
  let item=communicationView(collector,now).installations[0];assert.equal(item.recency,'recent');assert.equal(item.update_pending,true);
  item=communicationView(collector,new Date(now.getTime()+RECENT_MS+1)).installations[0];assert.equal(item.recency,'stale');
  item=communicationView(collector,new Date('2026-12-01T17:00:00Z')).installations[0];assert.equal(item.next_run_expired,true);
  for(let n=1;n<=5;n++)recordHeartbeat(collector,pulse(),new Date(now.getTime()+n*60000));
  assert.equal(collector.communication.installations.length,4);assert.ok(!collector.communication.installations.some(item=>item.id===body.device_id));
  for(const patch of [{hostname:'private-host'},{client_version:99},{mode:'bad'},{device_id:'bad'},{pulse_task:'online'},{schedule:{state:'enabled',next_run:'not-a-date'}},{schedule:{state:'disabled',next_run:'2026-11-30T14:00:00Z'}},{schedule:{state:'enabled',next_run:'2035-01-01T00:00:00Z'}}])assert.throws(()=>recordHeartbeat(collector,{...pulse(),...patch},now));
});
