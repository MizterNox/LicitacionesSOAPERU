import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isUuid} from '../server/collectorProtocol.js';
import {unprotectSecret} from './windows-secret.mjs';
import {APP_API} from './sync-oece-local.mjs';

export async function deviceId(directory) {
  const file=path.join(directory,'device.json');
  try {
    if((await fs.stat(file)).size>1024)throw Error('Identificador local inválido.');
    const item=JSON.parse(await fs.readFile(file,'utf8'));
    if(!isUuid(item.id))throw Error('Identificador local inválido.');
    return item.id;
  }catch(error){if(error.code!=='ENOENT')throw Error('Identificador local inválido o inaccesible; revisa device.json sin compartir su contenido.');}
  await fs.mkdir(directory,{recursive:true});const id=crypto.randomUUID();
  try {await fs.writeFile(file,JSON.stringify({id})+'\n',{flag:'wx'});}catch(error){if(error.code==='EEXIST')return deviceId(directory);throw error;}
  return id;
}
export function windowsSchedule(mode,{execImpl=execFileSync}={}) {
  const fallback={schedule:{state:mode==='portable'?'manual':'unavailable',next_run:null},pulse_task:'unavailable'};
  if(process.platform!=='win32'||!process.env.SystemRoot)return fallback;
  try {
    const executable=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const result=execImpl(executable,['-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('./read-collector-schedule.ps1',import.meta.url)),'-Mode',mode],{encoding:'utf8',windowsHide:true,timeout:5000,maxBuffer:8192,stdio:['ignore','pipe','pipe']});
    const parsed=JSON.parse(result.replace(/^\uFEFF/,''));
    return {schedule:parsed.schedule,pulse_task:parsed.pulse_task};
  }catch{return fallback;}
}
export async function sendHeartbeat({id,mode,token,scheduleInfo,fetchImpl=fetch,timeoutMs=90000}={}) {
  if(!isUuid(id)||!['scheduled','portable'].includes(mode)||!/^lc_[A-Za-z0-9_-]{43}$/.test(token||''))throw Error('Configuración del pulso inválida.');
  const body={device_id:id,mode,client_version:3,...scheduleInfo};
  let response;
  try {response=await fetchImpl(APP_API+'/api/v1/etl/collector/heartbeat',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal:AbortSignal.timeout(timeoutMs)});}
  catch{throw Error('No se confirmó la comunicación del recolector.');}
  if(!response.ok)throw Error('El pulso fue rechazado (HTTP '+response.status+').');
  let data;
  try{data=await response.json();}catch{throw Error('El backend no confirmó el pulso en formato válido.');}
  if(data.status!=='received')throw Error('El backend no confirmó el pulso.');
  return data;
}
export async function heartbeatFromDirectory(directory,mode,{getToken,fetchImpl=fetch,readSchedule=windowsSchedule}={}) {
  const id=await deviceId(directory);
  const token=getToken?await getToken():unprotectSecret(await fs.readFile(path.join(directory,'credential.dpapi'),'utf8'));
  try {
    const result=await sendHeartbeat({id,mode,token,scheduleInfo:readSchedule(mode),fetchImpl});
    await fs.writeFile(path.join(directory,'heartbeat.json'),JSON.stringify({status:'received',at:result.server_time})+'\n');
    return result;
  }catch(error){await fs.writeFile(path.join(directory,'heartbeat.json'),JSON.stringify({status:'unconfirmed',at:new Date().toISOString()})+'\n');throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [flag,directory,modeFlag,mode,...rest]=process.argv.slice(2);
  try {
    if(flag!=='--state-dir'||!path.isAbsolute(directory||'')||modeFlag!=='--mode'||!['scheduled','portable'].includes(mode)||rest.length)throw Error('Uso: heartbeat.mjs --state-dir DIRECTORIO_PRIVADO --mode scheduled|portable');
    console.log(JSON.stringify(await heartbeatFromDirectory(directory,mode)));
  }catch(error){console.error(error.code==='ENOENT'?'No se encontró la activación existente del recolector.':error.message);process.exitCode=1;}
}
