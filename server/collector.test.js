import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {runCollector} from '../scripts/run-collector.mjs';
import {APP_API} from '../scripts/sync-oece-local.mjs';
import {sourcePageUrl} from './collectorProtocol.js';
const token='lc_'+'x'.repeat(43);
const row=(id='1')=>({ocid:'ocds-dgv273-'+id,compiledRelease:{date:'2026-11-28T20:00:00Z',tender:{id,datePublished:'2026-11-28T20:00:00Z',mainProcurementCategory:'services'}}});
const plan=()=>({protocol_version:2,run_id:crypto.randomUUID(),cycle_id:crypto.randomUUID(),revision:3,startDate:'2026-11-22',endDate:'2026-11-29',target:'Servicios',cursor:null,stream_index:0,max_records:40,max_pages:2,detail_limit:5});
const nextCursor=job=>{const url=new URL(sourcePageUrl(job));url.searchParams.set('searchAfter','opaque-next');return sourcePageUrl(job,url.href);};
const success={status:'success',mode:'local_collector',collector_version:2,run_complete:true,resultado:{total_extraidos:2}};
function harness(job,{upload,source,detail,elapsedClock}={}) {
  const calls=[],sources=[],details=[];
  return {calls,sources,details,run:()=>runCollector({runId:job.run_id,getToken:async()=>token,elapsedClock,
    fetchPage:async options=>{sources.push(options);return source?source(options,sources.length):{records:[row()],hasMore:false};},
    fetchDetail:async record=>{details.push(record);if(detail)return detail(record);throw Error('no official details');},
    fetchImpl:async(url,config)=>{
      calls.push({url,config});assert.equal(config.redirect,'error');
      if(url.endsWith('/health'))return Response.json({});
      assert.equal(config.headers.Authorization,'Bearer '+token);
      const body=JSON.parse(config.body);
      if(url.endsWith('/plan'))return Response.json({status:'ready',job});
      if(url.endsWith('/finish'))return Response.json({status:'closed',resultado:success.resultado});
      return upload?upload(body,calls):Response.json(success);
    }})};
}
test('collector reads server configuration before source access and follows confirmed pages with the same plan',async()=>{
  const job=plan();let uploads=0;
  const h=harness(job,{source:(options,n)=>{
    assert.equal(h.calls[1].url,APP_API+'/api/v1/etl/collector/plan');assert.equal(options.target,'Servicios');
    assert.equal(options.cursor,n===1?null:nextCursor(job));
    return {records:[row(String(n))],hasMore:n===1,nextCursor:n===1?nextCursor(job):null};
  },upload:body=>{
    uploads++;assert.equal(body.revision,3);assert.equal(body.details_count,1);assert.equal(body.detail_warnings,1);
    assert.equal(body.next_cursor,uploads===1?nextCursor(job):null);
    return Response.json(uploads===1?{...success,run_complete:false,next:{...job,cursor:nextCursor(job)}}:success);
  }});
  assert.deepEqual(await h.run(),success);assert.equal(uploads,2);assert.equal(h.sources.length,2);
  assert.equal(h.calls[0].config.headers,undefined);assert.ok(!JSON.stringify(success).includes(token));
});
test('empty terminal pages are uploaded so the backend can finish the stream',async()=>{
  const h=harness(plan(),{source:()=>({records:[],hasMore:false}),upload:body=>{
    assert.deepEqual(body.package.records,[]);assert.equal(body.next_cursor,null);return Response.json(success);
  }});
  await h.run();assert.equal(h.details.length,0);assert.equal(h.calls.length,3);
});
test('upstream failure or invalid data closes the lease and never uploads a page',async()=>{
  for(const source of [()=>{throw Error('403')},()=>({records:[{}],hasMore:false}),()=>({records:[row()],hasMore:true,nextCursor:'https://evil.example/'})]) {
    const h=harness(plan(),{source});await assert.rejects(h.run());
    assert.equal(h.calls.filter(c=>c.url===APP_API+'/api/v1/etl/collector').length,0);
    assert.ok(h.calls.at(-1).url.endsWith('/finish'));
    assert.equal(JSON.parse(h.calls.at(-1).config.body).status,'FAILED');
  }
});
test('an ambiguous upload is not retried and only the lease is closed afterwards',async()=>{
  let uploads=0;
  const h=harness(plan(),{upload:()=>{uploads++;throw Error('lost response')}});
  await assert.rejects(h.run(),/sin respuesta confirmada/);assert.equal(uploads,1);
  assert.equal(JSON.parse(h.calls.at(-1).config.body).error_code,'UPLOAD_UNCONFIRMED');
});
test('at most five detail requests are made per execution, with original records retained on failure',async()=>{
  const h=harness(plan(),{source:()=>({records:Array.from({length:20},(_,i)=>row(String(i))),hasMore:false}),upload:body=>{
    assert.equal(body.details_count,5);assert.equal(body.detail_warnings,5);assert.equal(body.package.records.length,20);return Response.json(success);
  }});
  await h.run();assert.equal(h.details.length,5);
});
test('the time budget stops before a new page and preserves the previous confirmed result',async()=>{
  let tick=0;const job=plan();job.detail_limit=0;
  const timed=harness(job,{elapsedClock:()=>tick,source:()=>({records:[row()],hasMore:true,nextCursor:nextCursor(job)}),upload:()=>{
    tick=120001;return Response.json({...success,run_complete:false,next:{...job,cursor:nextCursor(job)}});
  }});
  assert.equal((await timed.run()).stopped_by_time,true);assert.equal(timed.sources.length,1);
  assert.equal(JSON.parse(timed.calls.at(-1).config.body).status,'PARTIAL');
});
test('failed wakeup never plans or calls OECE',async()=>{
  let calls=0;await assert.rejects(runCollector({getToken:async()=>token,fetchPage:()=>assert.fail('no source'),fetchImpl:async()=>{calls++;throw Error('offline')}}),/despertar/);
  assert.equal(calls,1);
});
