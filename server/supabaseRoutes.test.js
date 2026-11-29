import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

test('rutas reales: bootstrap, permisos, aislamiento de cuentas y rechazo del login legado en modo Supabase', async () => {
  const socket = net.createServer();
  socket.listen(0,'127.0.0.1'); await once(socket,'listening');
  const port = socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const env = {...process.env, NODE_ENV:'development', DATABASE_URL:'', HOST:'127.0.0.1', PORT:String(port),
    SEED_DEMO_USERS:'false', ADMIN_EMAIL:'',ADMIN_PASSWORD:'', AUTH_MODE:'supabase',
    SUPABASE_URL:'https://auth-fixture.example.invalid',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'};
  const child = spawn(process.execPath, ['--import','./server/fixtures/supabase-fetch.mjs','server.js'], {
    cwd:fileURLToPath(new URL('../',import.meta.url)),env,stdio:['ignore','ignore','ignore'],windowsHide:true,
  });
  const base = 'http://127.0.0.1:'+port;
  const call=(route,options={})=>fetch(base+route,options);
  const headers={Authorization:'Bearer test-user-access'};
  try {
    for (let attempt=0;attempt<100;attempt++) {
      assert.equal(child.exitCode,null,'El servidor debe permanecer activo');
      try { if ((await call('/api/v1/health')).ok) break; } catch {}
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    const config = await (await call('/api/v1/auth/config')).json();
    assert.equal(config.mode,'supabase'); assert.equal(config.googleEnabled,true);
    assert.equal((await call('/api/v1/auth/me',{headers})).status,401);
    assert.equal((await call('/api/v1/auth/login',{method:'POST'})).status,409);
    const linked = await call('/api/v1/auth/supabase',{method:'POST',headers});
    assert.equal(linked.status,200);
    const {user} = await linked.json();
    assert.equal(user.rol,'user'); assert.equal(user.password_hash,undefined);
    assert.equal((await call('/api/v1/auth/me',{headers})).status,200);
    assert.equal((await call('/api/v1/admin/overview',{headers})).status,403);
    const again = await (await call('/api/v1/auth/supabase',{method:'POST',headers})).json();
    assert.equal(again.user.id,user.id);
    assert.equal((await call('/api/v1/auth/me',{headers:{Authorization:'Bearer lc_fake'}})).status,401);
    assert.equal((await call('/api/v1/auth/logout',{method:'POST'})).status,200);
  } finally {
    const exited = once(child,'exit'); child.kill(); await exited;
  }
});
