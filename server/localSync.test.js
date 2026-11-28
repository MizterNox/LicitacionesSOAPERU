import test from 'node:test';
import assert from 'node:assert/strict';
import {syncFromComputer,APP_API} from '../scripts/sync-oece-local.mjs';
const now=new Date('2026-11-28T20:00:00Z');
const record={ocid:'ocds-dgv273-local-test',compiledRelease:{date:'2026-11-28T12:00:00Z',tender:{datePublished:'2026-11-27T12:00:00Z',mainProcurementCategory:'services'}}};
const batch={records:[record],bytes:250,hasMore:true};
const fetchPage=async()=>batch;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
test('local dry run validates a page without requesting credentials or calling the application',async()=>{
 const result=await syncFromComputer({now,fetchPage,dryRun:true,getCredentials:()=>assert.fail('credentials'),fetchImpl:()=>assert.fail('app')});
 assert.equal(result.records,1);assert.equal(result.status,'dry_run');assert.equal(result.has_more,true);
});
test('source rejection, invalid package and invalid options never request credentials',async()=>{
 for(const override of [
  {fetchPage:async()=>{throw Error('OECE HTTP 403');}},
  {fetchPage:async()=>({records:[{}]})},
  {days:31},
 ]) await assert.rejects(syncFromComputer({now,fetchPage,getCredentials:()=>assert.fail('credentials'),fetchImpl:()=>assert.fail('app'),...override}));
});
test('empty source is a no-op',async()=>{
 const result=await syncFromComputer({now,fetchPage:async()=>({records:[]}),getCredentials:()=>assert.fail('credentials')});
 assert.equal(result.status,'empty');
});
test('one login followed by one authenticated upload uses fixed HTTPS origin and refuses redirects',async()=>{
 const calls=[];
 const expected={status:'success',resultado:{total_nuevos:0,total_ignorados:1}};
 const result=await syncFromComputer({now,fetchPage,getCredentials:async()=>({email:'admin@example.test',password:'test-password'}),fetchImpl:async(url,config)=>{
  calls.push(url);assert.equal(config.redirect,'error');
  if(calls.length===1){assert.equal(url,APP_API+'/api/v1/auth/login');assert.deepEqual(JSON.parse(config.body),{email:'admin@example.test',password:'test-password'});return json({user:{rol:'admin'},access_token:'test-token'});}
  assert.equal(url,APP_API+'/api/v1/etl/import-json');assert.equal(config.headers.Authorization,'Bearer test-token');
  assert.deepEqual(JSON.parse(config.body).package,{records:[record],has_more:true});
  assert.equal(config.body.includes('test-password'),false);
  return json(expected);
 }});
 assert.equal(calls.length,2);assert.deepEqual(result,expected);assert.equal(JSON.stringify(result).includes('test-token'),false);
});
test('rejected login and non-admin role do not upload',async()=>{
 for(const reply of [json({detail:'Credenciales incorrectas'},401),json({user:{rol:'user'},access_token:'token'})]){
  let calls=0;
  await assert.rejects(syncFromComputer({now,fetchPage,getCredentials:async()=>({email:'test',password:'secret'}),fetchImpl:async()=>{calls++;return reply;}}));
  assert.equal(calls,1);
 }
});
test('upload cooldown propagates; uncertain network result is not retried',async()=>{
 for(const outcome of ['cooldown','network']){
  let calls=0;
  await assert.rejects(syncFromComputer({now,fetchPage,getCredentials:async()=>({}),fetchImpl:async()=>{
   if(++calls===1)return json({user:{rol:'admin'},access_token:'token'});
   if(outcome==='network')throw Error('Timeout');
   return json({detail:'Espera un minuto.'},429);
  }}),outcome==='network'?/No se confirmó/:/429/);
  assert.equal(calls,2);
 }
});
