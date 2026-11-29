import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=['server.js',...['server','scripts','shared'].flatMap(dir=>fs.readdirSync(path.join(root,dir)).filter(name=>/\.(js|mjs)$/.test(name)).map(name=>dir+'/'+name))];
for(const file of files) {
  const result=spawnSync(process.execPath,['--check',path.join(root,file)],{stdio:'inherit'});
  if(result.status!==0)process.exit(result.status||1);
}
console.log('Sintaxis válida en '+files.length+' archivos JavaScript.');
