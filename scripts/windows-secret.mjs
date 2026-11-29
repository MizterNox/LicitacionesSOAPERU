import {execFileSync} from 'node:child_process';
import path from 'node:path';

// Only stdin/stdout carry secrets. Never report child-process output or arguments.
export function protectSecret(secret, {machine=false}={}) {
  const scope = machine ? 'LocalMachine' : 'CurrentUser';
  return invoke("$b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd());$r=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::"+scope+");[Console]::Write([Convert]::ToBase64String($r))", secret, 'proteger');
}
export function unprotectSecret(encrypted, {machine=false}={}) {
  const scope = machine ? 'LocalMachine' : 'CurrentUser';
  return invoke("$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());$r=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::"+scope+");[Console]::Write([Text.Encoding]::UTF8.GetString($r))", encrypted, 'descifrar');
}
function invoke(code, input, operation) {
  if (process.platform !== 'win32') throw Error('DPAPI requiere Windows.');
  if (!process.env.SystemRoot) throw Error('WIN-ROOT: Windows no informa su carpeta del sistema.');
  const executable = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = "$ErrorActionPreference='Stop';$phase=41;try {Add-Type -AssemblyName System.Security;$phase=42;"+code+"} catch {exit $phase}";
  try {
    return execFileSync(executable, ['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script, 'utf16le').toString('base64')],
      {input, encoding:'utf8', windowsHide:true, timeout:15000, maxBuffer:64*1024, stdio:['pipe','pipe','pipe']}).trim();
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('WIN-PS-MISSING: No se encuentra Windows PowerShell 5.1.');
    if (error.code === 'EACCES' || error.code === 'EPERM') throw Error('WIN-PS-DENIED: Windows impidio iniciar PowerShell. Consulta la politica del equipo.');
    if (error.code === 'ETIMEDOUT') throw Error('WIN-PS-TIMEOUT: PowerShell no respondio en 15 segundos.');
    if (error.status === 41) throw Error('WIN-SECURITY: No se pudo cargar System.Security en Windows PowerShell.');
    if (error.status === 42) throw Error('WIN-DPAPI: No se pudo '+operation+' la credencial con este usuario Windows. Comprueba que su sesion y perfil estan disponibles.');
    throw Error('WIN-PS-START: PowerShell termino antes de completar el cifrado. Codigo de salida: '+(Number.isInteger(error.status) ? error.status : 'no disponible')+'.');
  }
}
