// Manual, bounded export. Does not connect to a database or schedule anything.
// node scripts/fetch-oece-batch.mjs <output.json> [days:0..30] [Todos|Servicios|Bienes|Obras]
import fs from 'node:fs/promises';
import path from 'node:path';
import {importOptions,fetchOecePage,normalizeRecord} from '../server/oece.js';
const [output,days='7',target='Todos']=process.argv.slice(2);
if(!output)throw Error('Indica un archivo de salida .json nuevo.');
const now=new Date(),options=importOptions({dias_atras:days,objeto:target,max_pages:1},now);
const batch=await fetchOecePage(options);
const tenders=batch.records.map(r=>normalizeRecord(r,options,now)).filter(Boolean);
const result={created_at:now.toISOString(),method:'manual_local',source:batch.sourceUrl,
 options,limit:20,requests:1,bytes:batch.bytes,has_more:batch.hasMore,received:batch.records.length,
 invalid:batch.records.length-tenders.length,records:batch.records,tenders};
await fs.mkdir(path.dirname(path.resolve(output)),{recursive:true});
await fs.writeFile(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({file:path.resolve(output),records:tenders.length,received:result.received,bytes:result.bytes,has_more:result.has_more}));
