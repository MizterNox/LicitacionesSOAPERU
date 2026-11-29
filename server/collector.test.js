import test from 'node:test';
import assert from 'node:assert/strict';
import {runCollector} from '../scripts/run-collector.mjs';
import {APP_API} from '../scripts/sync-oece-local.mjs';
const now=new Date('2026-11-28T20:00:00Z');
const row={ocid:'ocds-dgv273-collector-test',compiledRelease:{date:now.toISOString(),tender:{datePublished:now.toISOString(),mainProcurementCategory:'goods'}}};
const fetchPage=async()=>({records:[row],hasMore:true,bytes:500});
const token='lc_'+'x'.repeat(43);
const ok={status:'success',mode:'local_collector',resultado:{total_extraidos:1,total_nuevos:0,total_ignorados:1}};
test('collector validates source, wakes Render and sends one authenticated package without login',async()=>{
 const calls=[];
 const result=await runCollector({now,fetchPage,getToken:async()=>token,fetchImpl:async(url,config)=>{
  calls.push(url);assert.equal(config.redirect,'error');
  if(calls.length===1){assert.equal(url,APP_API+'/api/v1/health');assert.equal(config.headers,undefined);return new Response('{}');}
  assert.equal(url,APP_API+'/api/v1/etl/collector');assert.equal(config.headers.Authorization,'Bearer '+token);
  assert.deepEqual(JSON.parse(config.body).package,{records:[row],has_more:true});return Response.json(ok);
 }});
 assert.equal(calls.length,2);assert.deepEqual(result,ok);assert.ok(!JSON.stringify(result).includes(token));
});
test('source failures and invalid packages never load a secret or call Render',async()=>{
 for(const source of [async()=>{throw Error('403');},async()=>({records:[{}]})])
  await assert.rejects(runCollector({now,fetchPage:source,getToken:()=>assert.fail('secret'),fetchImpl:()=>assert.fail('network')}));
});
test('empty source skips secret and upload',async()=>{
 assert.equal((await runCollector({now,fetchPage:async()=>({records:[]}),getToken:()=>assert.fail('secret')})).status,'empty');
});
test('failed wakeup never uploads and ambiguous upload is not retried',async()=>{
 for(const mode of ['wakeup','upload']) {
  let calls=0;
  await assert.rejects(runCollector({now,fetchPage,getToken:async()=>token,fetchImpl:async()=>{
   calls++;if(mode==='wakeup'||calls===2)throw Error('timeout');return new Response('{}');
  }}),mode==='wakeup'?/No se envió/:/sin respuesta confirmada/);
  assert.equal(calls,mode==='wakeup'?1:2);
 }
});
