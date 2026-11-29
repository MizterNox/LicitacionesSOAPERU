import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import pg from 'pg';
import { createStore } from './store.js';
import {defaultCollector} from './collectorProtocol.js';

const context = new AsyncLocalStorage();
const collections = ['users', 'tenders', 'savedFilters', 'alertLogs', 'cronHistory'];

export function emptyStore() {
  const state = createStore({ seedDemoUsers: false });
  for (const key of collections) state[key] = [];
  state.ultimoEstadoEtl = { status: 'not_configured', ultima_ejecucion: null, resultado: null, error: null };
  state.collector=defaultCollector();
  return state;
}

export function hydrate(rows) {
  const state = emptyStore();
  for (const row of rows) {
    if (collections.includes(row.collection)) state[row.collection].push(row.data);
    else if (row.collection === 'settings' && row.id === 'app') {
      state.tiposActivos = row.data.tiposActivos || ['Servicios'];
      state.collector = row.data.collector || defaultCollector();
      state.ultimoEstadoEtl = row.data.ultimoEstadoEtl || state.ultimoEstadoEtl;
    }
  }
  state.cronHistory.sort((a,b) => b.id - a.id);
  state.alertLogs.sort((a,b) => b.alert_id - a.alert_id);
  for (const [name,key] of [['User','users'],['Filter','savedFilters'],['Cron','cronHistory']]) {
    let id = Math.max(0,...state[key].map(row => Number(row.id) || 0));
    state['next'+name+'Id'] = () => ++id;
  }
  return state;
}

export function records(state) {
  const out = new Map();
  for (const collection of collections) {
    for (const row of state[collection]) {
      const id = String(collection === 'tenders' ? row.ocid : collection === 'alertLogs' ? row.alert_id : row.id);
      out.set(collection+':'+id, { collection, id, data: JSON.stringify(row) });
    }
  }
  out.set('settings:app', { collection:'settings', id:'app', data:JSON.stringify({
    tiposActivos: state.tiposActivos, ultimoEstadoEtl: state.ultimoEstadoEtl,collector:state.collector||defaultCollector(),
  }) });
  return out;
}

export async function persist(client, before, state) {
  const after = records(state);
  for (const [key,row] of before) {
    if (!after.has(key)) await client.query('delete from licitlens.records where collection=$1 and id=$2',[row.collection,row.id]);
  }
  for (const [key,row] of after) {
    if (before.get(key)?.data !== row.data) {
      await client.query('insert into licitlens.records(collection,id,data) values($1,$2,$3::jsonb) on conflict(collection,id) do update set data=excluded.data',
        [row.collection,row.id,row.data]);
    }
  }
}

export function connectDatabase(env = process.env) {
  if (!env.DATABASE_URL) {
    if (env.NODE_ENV === 'production') throw new Error('DATABASE_URL es obligatorio en producción.');
    return null;
  }
  const url = new URL(env.DATABASE_URL);
  // TLS configuration belongs to the driver, not query parameters that can override it.
  for (const key of ['sslmode','sslcert','sslkey','sslrootcert']) url.searchParams.delete(key);
  const ca = env.DATABASE_CA_CERT || (env.DATABASE_CA_FILE ? fs.readFileSync(env.DATABASE_CA_FILE,'utf8') : undefined);
  const pool = new pg.Pool({ connectionString:url.toString(), max:5, connectionTimeoutMillis:10000,
    idleTimeoutMillis:30000, ssl:{ rejectUnauthorized:true, ...(ca ? {ca} : {}) } });
  pool.on('error', () => console.error('[database] Idle connection failed.'));
  return pool;
}

export function requestStore(fallback) {
  return new Proxy({}, { get:(_,key) => (context.getStore() || fallback)[key],
    set:(_,key,value) => { (context.getStore() || fallback)[key] = value; return true; } });
}

// Compatibility layer for the existing synchronous business rules.
// Each request loads a consistent snapshot. Writes lock, save only changed rows,
// and commit before sending a response. This is intended for modest internal use.
export function databaseMiddleware(pool) {
  return async (req,res,next) => {
    let client;
    let done = false;
    try {
      client = await pool.connect();
      await client.query('begin');
      await client.query("set local statement_timeout = '15s'");
      await client.query("set local idle_in_transaction_session_timeout = '30s'");
      const mutable = !['GET','HEAD','OPTIONS'].includes(req.method);
      if (mutable) await client.query('select pg_advisory_xact_lock(734021)');
      const { rows } = await client.query('select collection,id,data from licitlens.records order by collection,id');
      const state = hydrate(rows);
      const before = records(state);
      const originalEnd = res.end.bind(res);
      const release = () => { client.release(); };
      res.end = function(chunk, encoding, callback) {
        if (done) return res;
        done = true;
        (async () => {
          try {
            if (res.statusCode < 400) {
              if (mutable) await persist(client,before,state);
              await client.query('commit');
            } else await client.query('rollback');
            release();
            originalEnd(chunk,encoding,callback);
          } catch {
            await client.query('rollback').catch(()=>{});
            release();
            res.removeHeader('Set-Cookie');
            res.removeHeader('Content-Length');
            res.removeHeader('ETag');
            res.statusCode = 503;
            res.setHeader('Content-Type','application/json; charset=utf-8');
            originalEnd(JSON.stringify({detail:'No se pudo guardar la operación. Intente nuevamente.'}));
          }
        })();
        return res;
      };
      res.on('close', () => {
        if (!done) { done = true; client.query('rollback').catch(()=>{}).finally(release); }
      });
      context.run(state,next);
    } catch {
      if (client) { await client.query('rollback').catch(()=>{}); client.release(); }
      res.status(503).json({detail:'Base de datos no disponible.'});
    }
  };
}
