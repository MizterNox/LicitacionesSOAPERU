import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../frontend/functions/api/oece.js';
import {fetchOeceViaCloudflare} from './oece.js';
import {validateOeceRange} from '../frontend/src/lib/oece-http.js';
const date=new Date().toLocaleDateString('en-CA',{timeZone:'America/Lima'});
const query=new URLSearchParams({startDate:date,endDate:date,target:'Todos'}).toString();
const req=token=>({request:new Request('https://licitacionessoaperu.pages.dev/api/oece?'+query,{headers:token?{Authorization:'Bearer '+token}:{}})});
test('relay rejects unauthenticated requests before making any external request',async()=>{
 let calls=0;const handler=createRelay({fetchImpl:async()=>{calls++;}});
 assert.equal((await handler(req())).status,401);assert.equal(calls,0);
});
test('relay rejects non-admin users and never queries OECE',async()=>{
 let calls=0;const handler=createRelay({fetchImpl:async url=>{calls++;assert.equal(new URL(url).hostname,'licitacionessoaperu.onrender.com');return Response.json({rol:'user',activo:true});}});
 assert.equal((await handler(req('token'))).status,403);assert.equal(calls,1);
});
test('relay validates range and object without accepting client-supplied upstream URLs',()=>{
 for(const options of [{startDate:'2026-02-31',endDate:date,target:'Todos'},{startDate:date,endDate:date,target:'https://evil.com'},{startDate:'2020-01-01',endDate:date,target:'Todos'}])assert.throws(()=>validateOeceRange(options));
});
test('relay forwards session only to auth API, never to OECE, and fetches one page',async()=>{
 const calls=[];
 const handler=createRelay({fetchImpl:async(url,options)=>{
  calls.push(String(url));
  if(calls.length===1){assert.equal(options.headers.Authorization,'Bearer secret-token');return Response.json({rol:'admin',activo:true});}
  assert.equal(new URL(url).hostname,'contratacionesabiertas.oece.gob.pe');
  assert.equal(new URL(url).searchParams.get('size'),'20');assert.equal(options.headers.Authorization,undefined);
  assert.equal(options.redirect,'manual');return Response.json({records:[{ocid:'sample'}],links:{next:'https://evil.example'}});
 }});
 const res=await handler(req('secret-token'));assert.equal(res.status,200);assert.equal((await res.json()).records.length,1);assert.equal(calls.length,2);
 assert.equal(res.headers.get('cache-control'),'no-store');
});
test('backend uses only the fixed Cloudflare relay and preserves source provenance',async()=>{
 const page=await fetchOeceViaCloudflare({startDate:date,endDate:date,target:'Todos'},{accessToken:'private',fetchImpl:async(url,options)=>{
  assert.equal(url.hostname,'licitacionessoaperu.pages.dev');assert.equal(url.pathname,'/api/oece');
  assert.equal(options.headers.Authorization,'Bearer private');
  return Response.json({records:[],links:{}});
 }});
 assert.equal(page.via,'cloudflare');assert.ok(page.sourceUrl.startsWith('https://contratacionesabiertas.oece.gob.pe/'));
});
test('relay does not turn an upstream rejection into a successful result',async()=>{
 let n=0;const handler=createRelay({fetchImpl:async()=>++n===1?Response.json({rol:'admin',activo:true}):new Response('Blocked',{status:403})});
 assert.equal((await handler(req('token'))).status,403);
});
