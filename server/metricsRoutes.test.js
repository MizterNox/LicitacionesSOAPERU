import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
test('real API applies identical filters to the list, unpaged summary, monthly series and export',async()=>{
  const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
  const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  const child=spawn(process.execPath,['server.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,stdio:'ignore',
    env:{...process.env,NODE_ENV:'development',DATABASE_URL:'',AUTH_MODE:'legacy',HOST:'127.0.0.1',PORT:String(port),SEED_DEMO_USERS:'true'}});
  const base='http://127.0.0.1:'+port;
  const json=async route=>{const r=await fetch(base+route);assert.equal(r.status,200);return r.json();};
  try {
    for(let i=0;i<100;i++) {assert.equal(child.exitCode,null);try{if((await fetch(base+'/api/v1/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,40));}
    const filter='tipo=Bienes&classification_ti=TI';
    const snapshot=await json('/api/licitaciones?'+filter+'&limit=1&include_summary=true');
    assert.equal(snapshot.summary.coverage.indexed_records,18);
    assert.equal(snapshot.summary.coverage.matching_records,snapshot.summary.total_convocatorias);
    assert.ok(snapshot.summary.coverage.api_read_at);
    const updated=await json('/api/licitaciones?sort=updated&include_summary=true&limit=1000');
    assert.equal(updated.summary.coverage.indexed_records,updated.convocatorias.length);
    const summary=await json('/api/v1/metrics/summary?'+filter+'&limit=1&offset=999');
    const full=await json('/api/licitaciones?'+filter+'&limit=1000');
    assert.equal(snapshot.convocatorias.length,1);assert.ok(full.length>1);
    assert.equal(summary.total_convocatorias,full.length);assert.equal(snapshot.summary.total_convocatorias,full.length);
    assert.equal(snapshot.summary.monto_total,summary.monto_total);assert.equal(summary.clasificacion_ti.TI,full.length);
    assert.equal(summary.monto_total,full.reduce((sum,t)=>sum+t.valor_estimado,0));
    const monthly=await json('/api/v1/metrics/monthly?'+filter+'&meses=12');
    assert.equal(monthly.data.reduce((sum,m)=>sum+m.total,0),full.length);
    const csv=await (await fetch(base+'/api/licitaciones/export?'+filter)).text();
    assert.equal(csv.trim().split('\r\n').length,full.length+1);assert.ok(csv.includes('Afinidad TI (0-100)'));
    const missing=await json('/api/v1/metrics/summary?'+filter+'&q=imposible-no-hay');
    assert.equal(missing.total_convocatorias,0);assert.equal(missing.ticket_promedio,null);
    const login=await fetch(base+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'admin@soaperu.pe',password:'SoaPeru2026!'})});
    assert.equal(login.status,200);const {access_token}=await login.json();
    const recalculated=await fetch(base+'/api/v1/etl/recalculate-scoring',{method:'POST',headers:{Authorization:'Bearer '+access_token}});
    assert.equal(recalculated.status,200);const recalc=await recalculated.json();
    const all=await json('/api/licitaciones?limit=1000');
    assert.equal(Object.values(recalc.resultado.clasificacion_ti).reduce((sum,n)=>sum+n,0),all.length);
    for(const row of all){assert.equal(row.scoring_version,2);assert.equal(row.match_score,row.relevance_score);}
  } finally {const exited=once(child,'exit');child.kill();await exited;}
});
