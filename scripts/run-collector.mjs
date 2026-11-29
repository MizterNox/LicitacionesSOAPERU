import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {unprotectSecret} from './windows-secret.mjs';
import {runIncrementalCollector} from './collector-client.mjs';
import {runObservedCollector} from './collector-observed.mjs';
export const runCollector=runIncrementalCollector;

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
 const [flag,directory,...extra]=process.argv.slice(2);
 if(flag!=='--state-dir'||!directory||extra.length)throw Error('Uso: node scripts/run-collector.mjs --state-dir DIRECTORIO_PRIVADO');
 const started=new Date().toISOString();let entry;
 try {
  const result=await runObservedCollector({directory,mode:'scheduled',getToken:async()=>unprotectSecret(await fs.readFile(path.join(directory,'credential.dpapi'),'utf8'))});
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
