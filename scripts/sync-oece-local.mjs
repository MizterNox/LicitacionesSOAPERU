// One bounded synchronization from the operator's computer. No scheduler or stored credentials.
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { importOptions, fetchOecePage, uploadedOeceBatch, LIMITS } from '../server/oece.js';

export const APP_API = 'https://licitacionessoaperu.onrender.com';
async function requestJson(route, body, {fetchImpl, token, timeout}) {
 let response;
 try {
  response = await fetchImpl(APP_API + route, {method:'POST', redirect:'error',
   headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
   body:JSON.stringify(body), signal:AbortSignal.timeout(timeout)});
 } catch {
  throw Error(route.endsWith('import-json')
   ? 'No se confirmó la respuesta de la carga. Revisa el historial del panel antes de volver a ejecutar.'
   : 'No se pudo iniciar sesión. Comprueba tu conexión y que Render esté disponible.');
 }
 let data;
 try { data = await response.json(); } catch { throw Error('La aplicación no devolvió una respuesta JSON válida.'); }
 if (!response.ok) throw Error('Aplicación HTTP '+response.status+': '+String(data.detail || 'Solicitud rechazada.'));
 return data;
}

export async function syncFromComputer({days=7, target='Todos', dryRun=false, getCredentials,
 fetchPage=fetchOecePage, fetchImpl=fetch, now=new Date()}={}) {
 const options = importOptions({dias_atras:days, objeto:target, max_pages:1}, now);
 const batch = await fetchPage(options);
 if (!batch.records.length) return {status:'empty', records:0, ...options};
 // Validate the whole package before requesting a password or making any app request.
 const payload = {records:batch.records, has_more:Boolean(batch.hasMore)};
 uploadedOeceBatch(payload, options, now);
 const body = {dias_atras:Number(days), objeto:target, max_pages:1, package:payload};
 if (Buffer.byteLength(JSON.stringify(body)) > LIMITS.bytes) throw Error('La carga completa supera 2 MiB. No se enviaron datos.');
 if (dryRun) return {status:'dry_run', records:batch.records.length, bytes:batch.bytes, has_more:batch.hasMore, ...options};
 if (typeof getCredentials !== 'function') throw Error('Se requiere iniciar sesión como administrador.');
 let credentials = await getCredentials();
 let session;
 try { session = await requestJson('/api/v1/auth/login', credentials, {fetchImpl, timeout:90000}); }
 finally { credentials = undefined; }
 if (session.user?.rol !== 'admin' || !session.access_token) throw Error('La cuenta debe tener rol administrador.');
 return await requestJson('/api/v1/etl/import-json', body, {fetchImpl, token:session.access_token, timeout:30000});
}

async function promptCredentials() {
 if (!process.stdin.isTTY) throw Error('Ejecuta este comando en una terminal interactiva para introducir tu contraseña.');
 const emailPrompt = createInterface({input:process.stdin, output:process.stdout});
 let email;
 try { email = (await emailPrompt.question('Correo de administrador: ')).trim(); }
 finally { emailPrompt.close(); }
 if (!email) throw Error('El correo es obligatorio.');
 // Readline owns/restores raw mode; a muted output prevents password echo.
 const muted = new Writable({write(_chunk, _encoding, done){done();}});
 const secretPrompt = createInterface({input:process.stdin, output:muted, terminal:true});
 process.stdout.write('Contraseña (no se muestra): ');
 let password;
 const abort = new AbortController();
 secretPrompt.once('SIGINT', ()=>abort.abort());
 try { password = await secretPrompt.question('', {signal:abort.signal}); }
 finally { secretPrompt.close(); muted.end(); process.stdout.write('\n'); }
 if (!password) throw Error('La contraseña es obligatoria.');
 return {email, password};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 const args = process.argv.slice(2), dryRun=args.includes('--dry-run');
 const positional=args.filter(a=>a!=='--dry-run');
 try {
  if (positional.length>2 || positional.some(a=>a.startsWith('--'))) throw Error('Uso: npm run sync:local -- [días:0..30] [Todos|Servicios|Bienes|Obras] [--dry-run]');
  console.log(dryRun ? 'Comprobando una página de OECE; no se enviarán datos a la aplicación.'
   : 'Consultando hasta 20 procesos de OECE desde este equipo. No hay reintentos ni tareas programadas.');
  const result = await syncFromComputer({days:positional[0]??7, target:positional[1]??'Todos', dryRun, getCredentials:promptCredentials});
  console.log(JSON.stringify(result,null,2));
 } catch (error) { console.error(error.message); process.exitCode=1; }
}
