import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import {importOptions,fetchOecePage,normalizeRecord,mergeBatch,LIMITS,uploadedOeceBatch} from './oece.js';
import {createManualImportHandler} from './manualImport.js';
import {filterAndSortTenders} from './store.js';
const now=new Date('2026-11-28T20:00:00Z'), opts=importOptions({},now);
const fixture=(id='1',date='2026-11-28T12:00:00Z')=>({ocid:'ocds-dgv273-'+id,compiledRelease:{ocid:'ocds-dgv273-'+id,date,buyer:{id:'buyer',name:'Municipalidad'},parties:[{id:'buyer',address:{department:'LAMBAYEQUE',region:'CHICLAYO'}}],tender:{id,title:'Software',description:'Desarrollo de software',datePublished:'2026-11-27T10:00:00-05:00',mainProcurementCategory:'services',value:{amount:0,currency:'PEN'},tenderPeriod:{startDate:'2026-11-27T00:00:00-05:00',endDate:'2026-11-27T00:00:00-05:00'},items:[],documents:[]}}});
test('limits range, page count and category, using Peru calendar dates',()=>{
 assert.equal(opts.startDate,'2026-11-21');assert.equal(opts.endDate,'2026-11-28');
 assert.equal(importOptions({dias_atras:0},new Date('2026-11-29T02:00:00Z')).endDate,'2026-11-28');
 for(const b of [{dias_atras:31},{dias_atras:-1},{max_pages:2},{objeto:'http://bad'}])assert.throws(()=>importOptions(b,now));
});
test('unknown status, zero value and zero-length deadline stay unknown',()=>{
 const row=normalizeRecord(fixture(),opts,now);
 assert.equal(row.estado,'Estado no confirmado');assert.equal(row.valor_estimado,null);
 assert.equal(row.fecha_limite,null);assert.equal(row.is_minor_contract,false);assert.equal(row.region,'LAMBAYEQUE');
 assert.equal(row.ia_estado,'SCORING_REGLAS');
});
test('foreign currency is not labeled as PEN without an official converted amount',()=>{
 const f=fixture();f.compiledRelease.tender.value={amount:100,currency:'USD'};
 let row=normalizeRecord(f,opts,now);assert.equal(row.valor_estimado,null);assert.equal(row.valor_original,100);assert.equal(row.is_minor_contract,false);
 f.compiledRelease.tender.value.amount_PEN=375;row=normalizeRecord(f,opts,now);assert.equal(row.valor_estimado,375);
});
test('valid active state needs a real future deadline; invalid IDs/dates are discarded',()=>{
 const f=fixture();f.compiledRelease.tender.status='active';
 f.compiledRelease.tender.tenderPeriod.endDate='2026-12-04T23:00:00-05:00';
 assert.equal(normalizeRecord(f,opts,now).estado,'Vigente');
 f.compiledRelease.tender.datePublished='2024-01-01T00:00:00Z';assert.equal(normalizeRecord(f,opts,now),null);
 assert.equal(normalizeRecord({ocid:'bad',compiledRelease:{}},opts,now),null);
});
test('document links must be HTTPS on official domains; bidder lists are omitted',()=>{
 const f=fixture();f.compiledRelease.tender.tenderers=[{name:'Personal data'}];
 f.compiledRelease.tender.documents=[{url:'javascript:alert(1)'},{url:'https://evil-seace.gob.pe/file'},{url:'https://prod1.seace.gob.pe/file'}];
 const row=normalizeRecord(f,opts,now);assert.equal(row.documentos.length,1);assert.equal(row.raw_payload.tender.tenderers,undefined);
});
test('idempotent merge updates newer versions and refuses old or manual records',()=>{
 const state={tenders:[]};const batch={records:[fixture()],hasMore:true,bytes:100};
 assert.equal(mergeBatch(state,batch,opts,now).total_nuevos,1);
 assert.equal(mergeBatch(state,batch,opts,now).total_ignorados,1);
 assert.equal(mergeBatch(state,{...batch,records:[fixture('1','2026-11-27T12:00:00Z')]},opts,now).total_ignorados,1);
 assert.equal(mergeBatch(state,{...batch,records:[fixture('1','2026-11-29T12:00:00Z')]},opts,now).total_actualizados,1);
 assert.equal(state.tenders.length,1);state.tenders[0].source='manual';
 assert.equal(mergeBatch(state,batch,opts,now).total_ignorados,1);
});
test('all states includes unknown, finalized excludes unknown',()=>{
 const rows=[{ocid:'1',estado:'Estado no confirmado'},{ocid:'2',estado:'Finalizado'}];
 assert.equal(filterAndSortTenders(rows,{}).length,2);assert.equal(filterAndSortTenders(rows,{estado:'Finalizado'}).length,1);
});
test('client sends documented filters once and never follows the next link',async()=>{
 let calls=0;const r=await fetchOecePage({...opts,target:'Servicios'},{fetchImpl:async(url,config)=>{
 calls++;assert.equal(url.hostname,'contratacionesabiertas.oece.gob.pe');assert.equal(url.searchParams.get('size'),'20');
 assert.equal(url.searchParams.get('mainProcurementCategory'),'services');assert.equal(url.searchParams.get('startDate'),opts.startDate);
 assert.equal(config.redirect,'error');
 return new Response(JSON.stringify({records:[fixture()],links:{next:'https://evil.example/'}}),{headers:{'content-type':'application/json'}});
 }});
 assert.equal(calls,1);assert.equal(r.hasMore,true);assert.equal(r.records.length,1);
});
test('client rejects oversized, invalid JSON and failed HTTP pages',async()=>{
 for(const response of [
  new Response('{}',{status:429,headers:{'content-type':'application/json'}}),
  new Response('<html>',{headers:{'content-type':'text/html'}}),
  new Response('not json',{headers:{'content-type':'application/json'}}),
  new Response(JSON.stringify({records:Array(21).fill(fixture())}),{headers:{'content-type':'application/json'}}),
  new Response('x'.repeat(LIMITS.bytes+1),{headers:{'content-type':'application/json'}})
 ])await assert.rejects(fetchOecePage(opts,{fetchImpl:async()=>response}));
});
test('unauthorized/non-admin requests never call the upstream API',async()=>{
 let requests=0;const secret='x'.repeat(40);
 const pool={query:async()=>({rows:[{rol:'user',activo:'true'}]})};
 const handler=createManualImportHandler({pool,jwtSecret:secret,fetchPage:async()=>{requests++;}});
 const res={status(n){this.code=n;return this},json(data){this.data=data;return this}};
 await handler({headers:{},body:{}},res);assert.equal(res.code,401);
 const token=jwt.sign({sub:'1',type:'access'},secret);
 await handler({headers:{authorization:'Bearer '+token},body:{}},res);assert.equal(res.code,403);assert.equal(requests,0);
});

function mockDb({failCommit=false}={}) {
 const events=[],writes=[];
 const user={collection:'users',id:'1',data:{id:1,rol:'admin',activo:true,email:'admin@example.com'}};
 const client={release(){events.push('release')},async query(sql,args){
  events.push(sql);
  if(sql.includes("data->>'rol'"))return {rows:[{rol:'admin',activo:'true'}]};
  if(sql.startsWith('select collection'))return {rows:[user]};
  if(sql.startsWith('insert into'))writes.push({collection:args[0],id:args[1],data:JSON.parse(args[2])});
  if(sql==='commit' && failCommit)throw Error('DB unavailable');
  return {rows:[]};
 }};
 return {events,writes,pool:{query:client.query,connect:async()=>{events.push('connect');return client;}}};
}
const response=events=>({code:200,setHeader(){},status(n){this.code=n;return this;},json(data){events.push('response');this.data=data;return this;}});
test('manual import fetches before BEGIN and confirms COMMIT before returning success, with cooldown',async()=>{
 const db=mockDb(),secret='test'.repeat(10),req={body:{max_pages:1},headers:{authorization:'Bearer '+jwt.sign({sub:'1',type:'access'},secret)}};
 let count=0;
 const handler=createManualImportHandler({pool:db.pool,jwtSecret:secret,clock:()=>now,fetchPage:async()=>{count++;db.events.push('fetch');return {records:[fixture()],bytes:100,hasMore:true};}});
 const res=response(db.events);await handler(req,res);
 assert.equal(res.code,200);assert.equal(res.data.resultado.total_nuevos,1);
 assert.ok(db.events.indexOf('fetch')<db.events.indexOf('begin'));
 assert.ok(db.events.indexOf('commit')<db.events.indexOf('response'));
 assert.ok(db.writes.some(w=>w.collection==='tenders'));
 const second=response(db.events);await handler(req,second);assert.equal(second.code,429);assert.equal(count,1);
});
test('upstream failures save failed history without inserting tenders',async()=>{
 const db=mockDb(),secret='test'.repeat(10),req={body:{},headers:{authorization:'Bearer '+jwt.sign({sub:'1',type:'access'},secret)}};
 const handler=createManualImportHandler({pool:db.pool,jwtSecret:secret,clock:()=>now,fetchPage:async()=>{throw Error('Network');}});
 const res=response(db.events);await handler(req,res);assert.equal(res.code,502);
 assert.ok(db.writes.some(w=>w.collection==='cronHistory' && w.data.estado==='FAILED'));
 assert.ok(!db.writes.some(w=>w.collection==='tenders'));
});
test('database commit failure never produces a successful response',async()=>{
 const db=mockDb({failCommit:true}),secret='test'.repeat(10),req={body:{},headers:{authorization:'Bearer '+jwt.sign({sub:'1',type:'access'},secret)}};
 const handler=createManualImportHandler({pool:db.pool,jwtSecret:secret,clock:()=>now,fetchPage:async()=>({records:[fixture()],bytes:100})});
 const res=response(db.events);await handler(req,res);assert.equal(res.code,503);assert.equal(res.data.status,undefined);assert.ok(db.events.includes('rollback'));
});

test('uploaded packages require 1..20 valid compiled records and enforce date/category limits',()=>{
 const valid={records:[fixture()]};assert.equal(uploadedOeceBatch(valid,opts,now).method,'manual_json');
 for(const pkg of [{},{records:[]},{records:Array(21).fill(fixture())},{records:[{}]},{tenders:[fixture()]}])assert.throws(()=>uploadedOeceBatch(pkg,opts,now),/archivo|procesos/);
 const old=fixture();old.compiledRelease.tender.datePublished='2020-01-01T00:00:00Z';assert.throws(()=>uploadedOeceBatch({records:[old]},opts,now),/rango/);
 assert.throws(()=>uploadedOeceBatch(valid,{...opts,target:'Obras'},now),/objeto/);
 const huge=fixture();huge.compiledRelease.tender.description='x'.repeat(LIMITS.bytes);assert.throws(()=>uploadedOeceBatch({records:[huge]},opts,now),/2 MiB/);
});
test('JSON import authenticates and persists without consulting an upstream',async()=>{
 const db=mockDb(),secret='test'.repeat(10);
 const req={body:{package:{records:[fixture()]},max_pages:1},headers:{authorization:'Bearer '+jwt.sign({sub:'1',type:'access'},secret)}};
 let count=0;
 const handler=createManualImportHandler({pool:db.pool,jwtSecret:secret,clock:()=>now,mode:'json',fetchPage:async()=>{count++;throw Error('Must not fetch');}});
 const res=response(db.events);await handler(req,res);
 assert.equal(res.code,200);assert.equal(res.data.mode,'manual_json');assert.equal(count,0);
 assert.ok(db.writes.some(w=>w.collection==='cronHistory'&&w.data.tipo_ejecucion==='MANUAL_JSON'&&w.data.ejecutado_por===1));
 assert.ok(db.writes.some(w=>w.collection==='tenders'&&w.data.import_method==='manual_json'));
 assert.ok(db.events.indexOf('commit')<db.events.indexOf('response'));
});
test('invalid upload is rejected before opening a transaction or writing anything',async()=>{
 const db=mockDb(),secret='test'.repeat(10);
 const req={body:{package:{records:Array(21).fill(fixture())}},headers:{authorization:'Bearer '+jwt.sign({sub:'1',type:'access'},secret)}};
 const handler=createManualImportHandler({pool:db.pool,jwtSecret:secret,clock:()=>now,mode:'json'});
 const res=response(db.events);await handler(req,res);
 assert.equal(res.code,422);assert.equal(db.writes.length,0);assert.ok(!db.events.includes('begin'));
});
test('an uploaded replay does not duplicate or replace the same source version',()=>{
 const state={tenders:[normalizeRecord(fixture(),opts,now)]};
 const batch=uploadedOeceBatch({records:[fixture()]},opts,now);
 const result=mergeBatch(state,batch,opts,now);assert.equal(result.total_ignorados,1);assert.equal(state.tenders.length,1);
});

test('collector credential is scoped to package import and logs automatic origin after commit',async()=>{
 const db=mockDb(),token='lc_'+crypto.randomBytes(32).toString('base64url');
 const handler=createManualImportHandler({pool:db.pool,mode:'collector',clock:()=>now,
  collectorAuth:{tokenHash:crypto.createHash('sha256').update(token).digest('hex'),userId:'1'},
  fetchPage:async()=>assert.fail('must never fetch OECE from cloud')});
 const res=response(db.events);
 await handler({body:{package:{records:[fixture()]}},headers:{authorization:'Bearer '+token}},res);
 assert.equal(res.code,200);assert.equal(res.data.mode,'local_collector');
 assert.ok(db.writes.some(w=>w.collection==='cronHistory'&&w.data.tipo_ejecucion==='AUTOMATICO'&&w.data.actor==='collector'));
 assert.ok(db.writes.some(w=>w.collection==='tenders'&&w.data.import_method==='windows_collector'));
 assert.ok(db.events.indexOf('commit')<db.events.indexOf('response'));
 const ordinary=createManualImportHandler({pool:db.pool,jwtSecret:'unrelated',mode:'json',clock:()=>now});
 const denied=response([]);await ordinary({body:{package:{records:[fixture()]}},headers:{authorization:'Bearer '+token}},denied);
 assert.equal(denied.code,401);
});
test('collector rejects missing configuration, invalid key, disabled owner and invalid package before writes',async()=>{
 const token='lc_'+crypto.randomBytes(32).toString('base64url');
 const auth={tokenHash:crypto.createHash('sha256').update(token).digest('hex'),userId:'1'};
 for(const scenario of ['disabled','wrong-key','missing-config','invalid-package']) {
  const db=mockDb();
  const pool=scenario==='disabled'?{query:async()=>({rows:[{rol:'admin',activo:'false'}]}),connect:async()=>assert.fail('no transaction')}:db.pool;
  const handler=createManualImportHandler({pool,mode:'collector',collectorAuth:scenario==='missing-config'?{}:auth,clock:()=>now});
  const res=response([]);
  await handler({headers:{authorization:'Bearer '+(scenario==='wrong-key'?'wrong':token)},body:{package:{records:scenario==='invalid-package'?[{}]:[fixture()]}}},res);
  assert.equal(res.code,scenario==='missing-config'?503:scenario==='invalid-package'?422:401);
  assert.equal(db.writes.length,0);assert.ok(!db.events.includes('begin'));
 }
});

test('Supabase-resolved imports keep internal actor IDs and recheck database admin permissions',async()=>{
 const db=mockDb();
 const handler=createManualImportHandler({pool:db.pool,mode:'json',clock:()=>now,
  verifyAccessToken:async token=>{assert.equal(token,'supabase-access');return '1';}});
 const res=response(db.events);
 await handler({body:{package:{records:[fixture()]}},headers:{authorization:'Bearer supabase-access'}},res);
 assert.equal(res.code,200);
 assert.ok(db.writes.some(w=>w.collection==='cronHistory'&&w.data.ejecutado_por===1));
 const denied=createManualImportHandler({pool:{query:async()=>({rows:[{rol:'user',activo:'true'}]})},
  verifyAccessToken:async()=> '2',fetchPage:async()=>assert.fail('no external call')});
 const refused=response([]);await denied({body:{},headers:{authorization:'Bearer valid-user'}},refused);
 assert.equal(refused.code,403);
});
