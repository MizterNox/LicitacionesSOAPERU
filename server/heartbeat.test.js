import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {deviceId,heartbeatFromDirectory,sendHeartbeat} from '../scripts/heartbeat.mjs';
import {runObservedCollector} from '../scripts/collector-observed.mjs';
import {APP_API} from '../scripts/sync-oece-local.mjs';
import {toApiFilters,advancedFilterCount} from '../frontend/src/lib/query.js';
const token='lc_'+'x'.repeat(43),scheduleInfo={schedule:{state:'manual',next_run:null},pulse_task:'unavailable'};
async function temporary(action) {
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'licitlens-pulse-'));
  try{return await action(folder);}finally{assert.equal(path.dirname(path.resolve(folder)),path.resolve(os.tmpdir()));assert.ok(path.basename(folder).startsWith('licitlens-pulse-'));await fs.rm(folder,{recursive:true});}
}
test('a local installation keeps its UUID and sends a small authenticated pulse without consulting OECE or storing a token',async()=>temporary(async directory=>{
  const id=await deviceId(directory);assert.equal(await deviceId(directory),id);
  let calls=0;
  const result=await heartbeatFromDirectory(directory,'portable',{getToken:async()=>token,readSchedule:()=>scheduleInfo,fetchImpl:async(url,options)=>{
    calls++;assert.equal(url,APP_API+'/api/v1/etl/collector/heartbeat');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+token);
    const body=JSON.parse(options.body);assert.equal(body.device_id,id);assert.equal(body.mode,'portable');assert.equal(body.schedule.state,'manual');assert.ok(Buffer.byteLength(options.body)<2048);
    return Response.json({status:'received',server_time:'2026-11-29T17:00:00Z',config_revision:1});
  }});
  assert.equal(calls,1);assert.equal(result.status,'received');
  for(const file of ['device.json','heartbeat.json'])assert.ok(!(await fs.readFile(path.join(directory,file),'utf8')).includes(token));
}));
test('pulse failures do not retry or turn a confirmed ETL upload into a failure',async()=>temporary(async directory=>{
  let pulses=0,extractions=0;
  const result=await runObservedCollector({directory,mode:'portable',getToken:async()=>token,readSchedule:()=>scheduleInfo,
    pulse:async()=>{pulses++;throw Error('unavailable')},run:async options=>{extractions++;assert.equal(await options.getToken(),token);assert.ok(options.deviceId);assert.equal(options.deviceMode,'portable');return {status:'success',resultado:{total_nuevos:1}};}});
  assert.equal(result.status,'success');assert.equal(result.resultado.total_nuevos,1);assert.equal(extractions,1);assert.equal(pulses,2);assert.ok(result.communication_warning);
  let calls=0;await assert.rejects(sendHeartbeat({id:await deviceId(directory),mode:'portable',token,scheduleInfo,fetchImpl:async()=>{calls++;throw Error('network')}}));assert.equal(calls,1);
}));
test('a failing extraction keeps its own error and still attempts the closing communication',async()=>temporary(async directory=>{
  let pulses=0;await assert.rejects(runObservedCollector({directory,mode:'portable',getToken:async()=>token,readSchedule:()=>scheduleInfo,pulse:async()=>{pulses++},run:async()=>{throw Error('OECE unavailable')}}),/OECE unavailable/);assert.equal(pulses,2);
}));
test('specialty and object filters are independent, preserve legacy TI preferences and count only active advanced controls',()=>{
  assert.deepEqual(toApiFilters({filters:{tipoObjeto:'Bienes',especialidad:'NO_TI'}}),{sort:'date',tipo:'Bienes',classification_ti:'NO_TI'});
  assert.equal(toApiFilters({filters:{tipoObjeto:'Servicios',especialidad:'POR_REVISAR'}}).classification_ti,'POR_REVISAR');
  assert.equal(toApiFilters({filters:{soloRelevantesTI:true}}).classification_ti,'TI');
  assert.equal(advancedFilterCount({tipo:'Todos',estado:'todos',primaryTag:'todas'}),0);
  assert.equal(advancedFilterCount({tipo:'Todos',estado:'todos',primaryTag:'ERP_ODOO',valorMin:0}),2);
});
