import {execFileSync} from 'node:child_process';

// Secrets travel through stdin/stdout pipes, never process arguments or logs.
export function protectSecret(secret,{machine=false}={}) {
 const scope=machine?'LocalMachine':'CurrentUser';
 return invoke("$b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd());$r=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::"+scope+");[Console]::Write([Convert]::ToBase64String($r))",secret);
}
export function unprotectSecret(encrypted,{machine=false}={}) {
 const scope=machine?'LocalMachine':'CurrentUser';
 return invoke("$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());$r=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::"+scope+");[Console]::Write([Text.Encoding]::UTF8.GetString($r))",encrypted);
}
function invoke(code,input) {
 if(process.platform!=='win32')throw Error('La credencial cifrada requiere Windows y el mismo usuario que la creó.');
 try {
  return execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+code],
   {input,encoding:'utf8',windowsHide:true,timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
 }catch{throw Error('No se pudo acceder a la credencial cifrada de Windows.');}
}
