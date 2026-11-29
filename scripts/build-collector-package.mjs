import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = path.join(root, 'outputs', 'collector-portable', 'Recolector-LicitLens');
const modules = ['scripts/run-collector.mjs', 'scripts/collector-client.mjs', 'scripts/windows-secret.mjs',
  'scripts/sync-oece-local.mjs', 'scripts/portable.mjs', 'scripts/transfer.mjs',
  'scripts/heartbeat.mjs','scripts/collector-observed.mjs','scripts/install-heartbeat.mjs',
  'scripts/read-collector-schedule.ps1','scripts/install-heartbeat-task.ps1','scripts/run-heartbeat-task.ps1','scripts/run-heartbeat-hidden.vbs',
  'server/collectorCommunication.js',
  'server/oece.js', 'server/scorer.js', 'server/oeceCore.js', 'server/oeceHttp.js', 'server/oeceDetails.js', 'server/oeceSource.js', 'server/collectorProtocol.js', 'shared/procurement.js'];
const launchers = ['Preparar transferencia.cmd', 'Activar en este equipo.cmd',
  'Actualizar ahora.cmd', 'Comprobar OECE.cmd', 'Diagnosticar Windows.cmd', 'Instalar pulso.cmd', 'Retirar pulso.cmd', 'LEEME.txt'];
// Never scan or copy private state; refuse an existing destination instead of overwriting it.
await fs.mkdir(path.dirname(bundle), {recursive:true});
await fs.mkdir(bundle);
for (const name of modules) {
  await fs.mkdir(path.dirname(path.join(bundle, name)), {recursive:true});
  await fs.copyFile(path.join(root, name), path.join(bundle, name));
}
for (const name of launchers) {
  await fs.copyFile(path.join(root, 'collector-portable', name), path.join(bundle, name));
}
await fs.writeFile(path.join(bundle, 'package.json'),
  JSON.stringify({private:true, type:'module', engines:{node:'>=22'}}, null, 2)+'\n');
console.log('Paquete sin credenciales creado en outputs/collector-portable/Recolector-LicitLens.');
console.log('Si necesitas compartirlo, comprime esa carpeta ANTES de preparar la transferencia.');
