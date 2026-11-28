import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {connectDatabase} from './database.js';
test('Supabase keeps accounts and filters after API restart', {skip:process.env.RUN_DATABASE_TESTS !== 'true', timeout:60000}, async()=>{
 const pool=connectDatabase(), email='deploy-test-'+Date.now()+'@example.com';
 let child,uid;
 const start=async()=>{child=spawn(process.execPath,['server.js'],{stdio:'pipe',env:{...process.env,PORT:'3101'}});let logs='';child.stderr.on('data',d=>logs+=d);for(let n=0;n<100;n++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch('http://127.0.0.1:3101/api/v1/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Startup timeout '+logs);};
 const stop=async()=>{if(child&&child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill();});};
 const req=async(path,method='GET',body,token)=>{const r=await fetch('http://127.0.0.1:3101'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
 await start();
 assert.equal((await req('/api/v1/health')).data.mode,'postgresql');
 const reg=await req('/api/v1/auth/register','POST',{email,password:'Integration987!Test',nombre:'Prueba temporal'});
 assert.equal(reg.status,201);uid=reg.data.user.id;
 const f=await req('/api/v1/me/filters','POST',{nombre:'Persistencia',filtros:{q:'test'}},reg.data.access_token);assert.equal(f.status,201);
 assert.equal((await req('/api/v1/auth/register','POST',{email,password:'Integration987!Test',nombre:'Duplicado'})).status,400);
 await stop();await start();
 const login=await req('/api/v1/auth/login','POST',{email,password:'Integration987!Test'});assert.equal(login.status,200);
 assert.ok((await req('/api/v1/me/filters','GET',null,login.data.access_token)).data.some(x=>x.id===f.data.id));
 assert.equal((await req('/api/v1/me/filters/'+f.data.id,'PUT',{nombre:'Editado'},login.data.access_token)).status,200);
 assert.equal((await req('/api/v1/me/filters/'+f.data.id,'DELETE',null,login.data.access_token)).status,200);
 assert.equal((await req('/api/v1/me/filters','GET',null,login.data.access_token)).data.length,0);
 }finally{
 await stop();
 if(uid){await pool.query("delete from licitlens.records where collection='savedFilters' and data->>'user_id'=$1",[String(uid)]);await pool.query("delete from licitlens.records where collection='users' and data->>'email'=$1",[email]);}
 await pool.end();
 }
});
