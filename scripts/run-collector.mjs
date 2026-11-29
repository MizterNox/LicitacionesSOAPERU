import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {importOptions,fetchOecePage,uploadedOeceBatch,LIMITS} from '../server/oece.js';
import {APP_API} from './sync-oece-local.mjs';
import {unprotectSecret} from './windows-secret.mjs';

export async function runCollector({fetchPage=fetchOecePage,fetchImpl=fetch,getToken,now=new Date()}={}) {
 const options=importOptions({dias_atras:7,objeto:'Todos',max_pages:1},now);
 const batch=await fetchPage(options);
 if(!batch.records.length)return {status:'empty',records:0};
 const payload={records:batch.records,has_more:Boolean(batch.hasMore)};
 uploadedOeceBatch(payload,options,now);
 const body=JSON.stringify({dias_atras:7,objeto:'Todos',max_pages:1,package:payload});
 if(Buffer.byteLength(body)>LIMITS.bytes)throw Error('El lote completo supera 2 MiB.');
 const token=await getToken();
 if(!/^lc_[A-Za-z0-9_-]{43}$/.test(token))throw Error('La credencial del recolector no es válida.');
 // Wake Render separately; never retry an import whose response was lost.
 let health;
 try{health=await fetchImpl(APP_API+'/api/v1/health',{redirect:'error',signal:AbortSignal.timeout(90000)});}
 catch{throw Error('No se pudo despertar el backend de Render. No se envió el lote.');}
 if(!health.ok)throw Error('El backend no está disponible. No se envió el lote.');
 let response;
 try{response=await fetchImpl(APP_API+'/api/v1/etl/collector',{method:'POST',redirect:'error',
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body,signal:AbortSignal.timeout(30000)});}
 catch{throw Error('Carga sin respuesta confirmada. Revisar historial antes de repetir; no hubo reintentos.');}
 let result;
 try{result=await response.json();}catch{throw Error('La carga no devolvió JSON; revisar historial antes de repetir.');}
 if(!response.ok)throw Error('Carga rechazada por el backend (HTTP '+response.status+').');
 if(result.status!=='success'||result.mode!=='local_collector')throw Error('El backend no confirmó una importación del recolector.');
 return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
 const [flag,directory,...extra]=process.argv.slice(2);
 if(flag!=='--state-dir'||!directory||extra.length)throw Error('Uso: node scripts/run-collector.mjs --state-dir DIRECTORIO_PRIVADO');
 const started=new Date().toISOString();let entry;
 try {
  const result=await runCollector({getToken:async()=>unprotectSecret(await fs.readFile(path.join(directory,'credential.dpapi'),'utf8'))});
  entry={started,finished:new Date().toISOString(),...result};
 }catch(error){entry={started,finished:new Date().toISOString(),status:'failed',error:error.message};process.exitCode=1;}
 // Only bounded summaries; raw records and credentials are never logged.
 await fs.mkdir(directory,{recursive:true});
 const log=path.join(directory,'runs.jsonl');
 const previous=await fs.readFile(log,'utf8').catch(()=> '');
 const lines=[...previous.trim().split('\n').filter(Boolean).slice(-99),JSON.stringify(entry)];
 await fs.writeFile(log,lines.join('\n')+'\n');
 console.log(JSON.stringify(entry));
}
