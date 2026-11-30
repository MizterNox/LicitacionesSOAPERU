import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {compareFreshness,freshnessFor,publicationDate} from '../shared/freshness.js';
import {participationFor,MINOR_ACCESS,SELECTION_ACCESS,OFFICIAL_ACCESS} from '../shared/participation.js';
import {filterAndSortTenders,generateCsvBuffer,generateXlsxBuffer} from './store.js';
const now=new Date('2026-11-29T20:00:00Z');
const row=(ocid,published,updated)=>({ocid,fecha_publicacion:published?.slice(0,10),source_updated_at:updated,imported_at:'2026-11-29T19:00:00Z',raw_payload:{tender:{datePublished:published}}});
test('publication and source-update sorting use timestamps, keep unknowns last and have stable ties',()=>{
 const rows=[row('b','2026-11-27T18:00:00-05:00','2026-11-29T11:00:00-05:00'),row('a','2026-11-27T15:00:00Z','2026-11-29T19:00:00Z'),row('c','2026-11-28T00:00:00-05:00',null),{ocid:'missing'}];
 assert.deepEqual(filterAndSortTenders(rows,{sort:'date'}).map(x=>x.ocid),['c','b','a','missing']);
 assert.deepEqual(filterAndSortTenders(rows,{sort:'updated'}).map(x=>x.ocid),['a','b','c','missing']);
 assert.deepEqual([...rows].reverse().sort((a,b)=>compareFreshness(a,b,'date')).map(x=>x.ocid),['c','b','a','missing']);
 const tied=[row('z','2026-11-28T01:00:00Z',null),row('a','2026-11-28T01:00:00Z',null)];assert.deepEqual(tied.sort(compareFreshness).map(x=>x.ocid),['a','z']);
 const conflict=row('bad','2026-11-27T20:00:00-05:00',null);conflict.fecha_publicacion='2026-11-28';assert.equal(publicationDate(conflict),'2026-11-28');
 assert.equal(freshnessFor({fecha_publicacion:'2026-11-28',source_updated_at:'invalid'}).updated,null);
 assert.equal(freshnessFor({}).observed,null);
});
test('exports preserve three separate dates without substituting source-update for publication',()=>{
 const data=row('real','2026-11-27T10:00:00-05:00','2026-11-29T12:00:00Z');
 const csv=generateCsvBuffer([data]).toString();assert.match(csv,/Actualización OECE/);assert.match(csv,/Publicación con precisión de fuente/);assert.match(csv,/carga de versión/);
 const workbook=XLSX.read(generateXlsxBuffer([data]),{type:'buffer'});const exported=XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]])[0];
 assert.equal(exported['Publicación con precisión de fuente'],data.raw_payload.tender.datePublished);assert.equal(exported['Actualización OECE'],data.source_updated_at);assert.equal(exported['Consulta registrada en LicitLens (carga de versión)'],data.imported_at);
});
test('participation follows explicit modality and never infers the minor channel from amount or technology',()=>{
 const base={fecha_publicacion:'2026-11-27',estado:'Activo (según ítems)',valor_estimado:1000,tipo_objeto:'Servicios',classification_ti:'TI'};
 const selection=participationFor({...base,tipo_proceso:'Concurso Público Abreviado'},now);assert.equal(selection.url,SELECTION_ACCESS);assert.equal(selection.kind,'selection');assert.match(selection.steps.join(' '),/no equivale a presentar/);
 const minor=participationFor({...base,tipo_proceso:'Contratación menor'},now);assert.equal(minor.url,MINOR_ACCESS);assert.match(minor.steps.join(' '),/cotización/);
 for(const tipo_proceso of ['Otros','Régimen Especial','Contratos Estandarizados',''])assert.equal(participationFor({...base,tipo_proceso},now).url,OFFICIAL_ACCESS);
 assert.equal(participationFor({...base,tipo_proceso:'Contratación menor',valor_estimado:100000},now).kind,'unconfirmed');
 assert.match(participationFor({...base,tipo_proceso:'LP',estado:'Adjudicado (según ítems)'},now).next,/terminó/);
 const expired=participationFor({...base,tipo_proceso:'CP',fecha_limite:'2026-11-28T20:00:00Z'},now);assert.match(expired.next,/ya pasó/);
 assert.equal(selection.offer_deadline_confirmed,false);assert.match(selection.access_note,/no la ficha individual/);
});
