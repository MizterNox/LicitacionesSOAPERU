import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {authConfig, createIdentityVerifier, resolveIdentity, createAccessResolver} from './supabaseAuth.js';

const id = '11111111-1111-4111-8111-111111111111';
const identity = (extra={}) => ({id, email:'owner@gmail.com', email_confirmed_at:'2026-11-28T12:00:00Z',
  identities:[{provider:'google',identity_data:{email:'owner@gmail.com',email_verified:true}}], ...extra});
const state = (users=[]) => ({users, nextUserId:()=>Math.max(0,...users.map(user=>user.id))+1});
const config = {enabled:true,mode:'supabase',url:'https://project.supabase.co',publishableKey:'sb_publishable_test'};

test('configuración: valor local legado y validación estricta al activar Supabase', () => {
  assert.equal(authConfig({}).enabled, false);
  assert.throws(()=>authConfig({AUTH_MODE:'inventado'}));
  assert.throws(()=>authConfig({AUTH_MODE:'supabase', SUPABASE_URL:'http://localhost'}));
  assert.throws(()=>authConfig({AUTH_MODE:'supabase',SUPABASE_URL:config.url,SUPABASE_PUBLISHABLE_KEY:'sb_secret_no'}));
  assert.equal(authConfig({AUTH_MODE:'supabase',SUPABASE_URL:config.url,SUPABASE_PUBLISHABLE_KEY:config.publishableKey}).mode,'supabase');
});
test('tokens se verifican en el servidor Auth configurado, sin redirecciones', async () => {
  const verify = createIdentityVerifier(config,{fetchImpl:async(url,options)=>{
    assert.equal(url,config.url+'/auth/v1/user');
    assert.equal(options.headers.Authorization,'Bearer test-access');
    assert.equal(options.redirect,'error');
    return Response.json(identity());
  }});
  assert.equal((await verify('test-access')).id,id);
});
test('rechaza token falso, identidad anónima y correo sin confirmar; fallo de red es 503', async () => {
  for (const response of [new Response('',{status:401}), Response.json(identity({is_anonymous:true})),
    Response.json(identity({email_confirmed_at:null})),Response.json({id:'not-uuid'})]) {
    const verify = createIdentityVerifier(config,{fetchImpl:async()=>response});
    await assert.rejects(verify('bad'),error=>error.status===401);
  }
  await assert.rejects(createIdentityVerifier(config,{fetchImpl:async()=>{throw Error('network');}})('t'),error=>error.status===503);
});
test('vinculación autorizada conserva ID, rol, contraseña histórica y relaciones', () => {
  const admin = {id:1,email:'owner@gmail.com',rol:'admin',activo:true,password_hash:'old-hash',
    supabase_link_email:'owner@gmail.com',supabase_link_provider:'google'};
  const data = {...state([admin]), savedFilters:[{user_id:1}],cronHistory:[{ejecutado_por:1}]};
  const linked = resolveIdentity(data,identity(),{create:true});
  assert.equal(linked.id,1); assert.equal(linked.rol,'admin'); assert.equal(linked.password_hash,'old-hash');
  assert.equal(data.users.length,1); assert.equal(linked.supabase_user_id,id);
  assert.equal(linked.supabase_link_email,undefined);
  assert.equal(data.savedFilters[0].user_id,linked.id);
  assert.equal(data.cronHistory[0].ejecutado_por,linked.id);
  assert.equal(resolveIdentity(data,identity()).id,1);
});
test('no vincula un correo coincidente sin permiso previo ni con Google no verificado', () => {
  const admin = {id:1,email:'owner@gmail.com',rol:'admin',activo:true};
  assert.throws(()=>resolveIdentity(state([admin]),identity(),{create:true}),error=>error.status===409);
  admin.supabase_link_email=admin.email; admin.supabase_link_provider='google';
  for (const identities of [[],[{provider:'email'}],[{provider:'google',identity_data:{email:admin.email,email_verified:false}}],
    [{provider:'google',identity_data:{email:'other@gmail.com',email_verified:true}}]]) {
    assert.throws(()=>resolveIdentity(state([admin]),identity({identities}),{create:true}),error=>error.status===409);
    assert.equal(admin.supabase_user_id,undefined);
  }
});
test('metadatos editables nunca conceden privilegios y cuentas inactivas permanecen bloqueadas', () => {
  const data = state();
  const user = resolveIdentity(data,identity({user_metadata:{rol:'admin',role:'admin',full_name:'Monitor'}}),{create:true});
  assert.equal(user.rol,'user'); assert.equal(user.id,1);
  user.activo=false;
  assert.throws(()=>resolveIdentity(data,identity()),error=>error.status===403);
});
test('el vínculo es por UUID, no cambia al editar correo, no se duplica y no se reasigna', () => {
  const data = state([{id:1,email:'old@gmail.com',rol:'admin',activo:true,supabase_user_id:id}]);
  assert.equal(resolveIdentity(data,identity({email:'new@gmail.com'})).id,1);
  assert.equal(data.users[0].email,'old@gmail.com');
  data.users.push({...data.users[0],id:2});
  assert.throws(()=>resolveIdentity(data,identity()),error=>error.status===409);
});
test('modo Supabase rechaza JWT legado y credencial de recolector; modo híbrido permite transición', async () => {
  const secret = 'local-test-secret-with-32-characters';
  const old = jwt.sign({sub:'1',type:'access'},secret);
  const verifyIdentity=async(token)=>{if(token !== 'supabase-access')throw Error('invalid');return identity();};
  const findBySubject=async(subject)=>subject===id?{id:1,activo:true}:null;
  const strict = createAccessResolver({config,jwtSecret:secret,verifyIdentity,findBySubject});
  await assert.rejects(strict(old)); await assert.rejects(strict('lc_'+'a'.repeat(43)));
  assert.equal(await strict('supabase-access'),'1');
  const hybrid = createAccessResolver({config:{...config,mode:'hybrid'},jwtSecret:secret,verifyIdentity,findBySubject});
  assert.equal(await hybrid(old),'1'); assert.equal(await hybrid('supabase-access'),'1');
});
