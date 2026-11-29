import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Writable} from 'node:stream';
import {createInterface} from 'node:readline/promises';
import {protectSecret, unprotectSecret} from './windows-secret.mjs';
import {encryptTransfer, decryptTransfer} from './transfer.mjs';
import {runObservedCollector} from './collector-observed.mjs';
import {installHeartbeat} from './install-heartbeat.mjs';
import {syncFromComputer} from './sync-oece-local.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const transfer = path.join(root, 'transferencia.cifrada.json');
async function prompt(label, hidden=false) {
  if (!process.stdin.isTTY) throw Error('Abre el lanzador en una terminal interactiva.');
  const output = hidden ? new Writable({write(_chunk, _encoding, done) { done(); }}) : process.stdout;
  const rl = createInterface({input:process.stdin, output, terminal:true});
  const abort = new AbortController();
  rl.once('SIGINT', () => abort.abort());
  try {
    if (hidden) process.stdout.write(label);
    return await rl.question(hidden ? '' : label, {signal:abort.signal});
  } finally { rl.close(); if (hidden) { output.end(); process.stdout.write('\n'); } }
}
function stateDirectory() {
  if (!process.env.LOCALAPPDATA) throw Error('No se encontro LOCALAPPDATA.');
  return path.join(process.env.LOCALAPPDATA, 'LicitLens', 'RecolectorPresentacion');
}
async function limitedRead(file) {
  if ((await fs.stat(file)).size > 4096) throw Error('Archivo de credencial o transferencia demasiado grande.');
  return fs.readFile(file, 'utf8');
}
try {
  if (process.platform !== 'win32' || Number(process.versions.node.split('.')[0]) < 22) throw Error('Se requiere Windows con Node.js 22 o superior.');
  const [action, ...extra] = process.argv.slice(2);
  if (extra.length) throw Error('No pases credenciales ni frases en argumentos.');
  if (action === 'export') {
    console.log('Ejecuta esto en tu laptop, con el usuario Windows del recolector actual.');
    const original = (await prompt('Carpeta privada del recolector actual: ')).trim().replace(/^"|"$/g, '');
    if (!original || !path.isAbsolute(original)) throw Error('Indica la ruta absoluta de la carpeta privada del recolector actual.');
    const token = unprotectSecret(await limitedRead(path.join(original, 'credential.dpapi')));
    console.log('Elige una frase privada larga y unica; no la envies por chat ni junto al archivo.');
    const password = await prompt('Frase de transferencia (oculta): ', true);
    if (password !== await prompt('Repite la frase (oculta): ', true)) throw Error('Las frases no coinciden.');
    const encrypted = encryptTransfer(token, password);
    await fs.writeFile(transfer, encrypted, {flag:'wx'});
    console.log('Transferencia cifrada creada junto a los lanzadores. La instalacion original sigue intacta.');
  } else if (action === 'diagnose') {
    console.log('Comprobando cifrado Windows con un dato ficticio; no se leen credenciales ni se consulta Internet.');
    const sample = 'LicitLens-diagnostico-sin-credenciales';
    if (unprotectSecret(protectSecret(sample)) !== sample) throw Error('WIN-ROUNDTRIP: El cifrado no devolvio el dato de prueba.');
    console.log('OK: Windows puede proteger y descifrar datos con el usuario actual.');
  } else if (action === 'import') {
    const encrypted = await limitedRead(transfer);
    const token = decryptTransfer(encrypted, await prompt('Frase de transferencia (oculta): ', true));
    const directory = stateDirectory();
    const protectedToken = protectSecret(token);
    await fs.mkdir(directory, {recursive:true});
    await fs.writeFile(path.join(directory, 'credential.dpapi'), protectedToken, {flag:'wx'});
    console.log('Credencial protegida para este usuario Windows. No se instalo una tarea programada.');
    await fs.unlink(transfer);
    console.log('Copia de transferencia eliminada de esta carpeta.');
  } else if (action === 'check') {
    const result = await syncFromComputer({dryRun:true});
    console.log(JSON.stringify(result, null, 2));
    console.log('Consulta OECE terminada; no se cargo nada a Render.');
  } else if (action === 'install-pulse' || action === 'remove-pulse') {
    console.log(JSON.stringify(await installHeartbeat(stateDirectory(),'portable',{remove:action==='remove-pulse'})));
    console.log(action==='install-pulse'?'Pulso registrado sin cambiar la activacion ni programar extracciones.':'Pulso retirado; credencial conservada.');
  } else if (action === 'run') {
    const directory = stateDirectory();
    // Check authorization before requesting official data.
    const token = unprotectSecret(await limitedRead(path.join(directory, 'credential.dpapi')));
    const lock = path.join(directory, 'ejecucion.lock');
    let handle;
    try { handle = await fs.open(lock, 'wx'); }
    catch (e) { if (e.code === 'EEXIST') throw Error('Ya existe una ejecucion o un bloqueo pendiente; revisa el historial antes de repetir.'); throw e; }
    const started = new Date().toISOString();
    let entry;
    try {
      try { entry = {started, finished:null, ...await runObservedCollector({directory,mode:'portable',getToken:async()=>token})}; }
      catch (error) { entry = {started, status:'failed', error:error.message}; process.exitCode=1; }
      entry.finished = new Date().toISOString();
      const log = path.join(directory, 'runs.jsonl');
      const previous = await fs.readFile(log, 'utf8').catch(e => {if (e.code === 'ENOENT') return ''; throw e;});
      await fs.writeFile(log, [...previous.trim().split('\n').filter(Boolean).slice(-99), JSON.stringify(entry)].join('\n')+'\n');
      console.log(JSON.stringify(entry, null, 2));
      console.log('En la web, Actualizar historial consulta el resultado. Una carga puede tener cero procesos nuevos.');
    } finally { await handle.close(); await fs.unlink(lock); }
  } else { throw Error('Accion no valida: export, import, check, diagnose, run, install-pulse o remove-pulse.'); }
} catch (error) {
  // Never print child-process output, secret values, or stack traces.
  const known = error.code === 'ENOENT' ? 'Falta un archivo necesario. Revisa la activacion y las rutas.' :
    error.code === 'EEXIST' ? 'El archivo ya existe; no se sobrescribio ninguna credencial ni transferencia.' : error.message;
  console.error(known); process.exitCode=1;
}
