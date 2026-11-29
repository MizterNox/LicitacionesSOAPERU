import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {heartbeatFromDirectory} from './heartbeat.mjs';
export async function installHeartbeat(directory,mode,{remove=false}={}) {
  if(process.platform!=='win32'||!process.env.SystemRoot||!path.isAbsolute(directory||'')||!['scheduled','portable'].includes(mode))throw Error('Se requiere Windows y la carpeta privada existente del recolector.');
  if(!remove)await heartbeatFromDirectory(directory,mode);
  const executable=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  try {
    execFileSync(executable,['-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('./install-heartbeat-task.ps1',import.meta.url)),'-StateDirectory',directory,'-Mode',mode,...(remove?['-Remove']:[])],{windowsHide:true,timeout:20000,maxBuffer:8192,stdio:['ignore','pipe','pipe']});
  }catch{throw Error('No se confirmó la tarea de pulso. Puede haberse registrado: revisa el Programador de tareas, permisos y políticas de Windows. La credencial no se modificó.');}
  if(!remove) {
    try{await heartbeatFromDirectory(directory,mode);}catch{console.log('Tarea registrada; no se confirmó el último pulso. Revisa el panel y heartbeat.json.');}
  }
  return {status:remove?'removed':'installed',interval_minutes:5,mode};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [flag,directory,modeFlag,mode,...extra]=process.argv.slice(2);
  try {
    if(flag!=='--state-dir'||modeFlag!=='--mode'||extra.some(v=>v!=='--remove')||extra.length>1)throw Error('Uso: install-heartbeat.mjs --state-dir DIRECTORIO_PRIVADO --mode scheduled|portable [--remove]');
    console.log(JSON.stringify(await installHeartbeat(directory,mode,{remove:extra.includes('--remove')})));
  }catch(error){console.error(error.code==='ENOENT'?'Falta la activación existente o un archivo del paquete.':error.message);process.exitCode=1;}
}
