import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {scheduleFor,matchesClosing,closingTime,closingSummary} from '../shared/schedule.js';
import {filterAndSortTenders,computeMetricsSummary,generateCsvBuffer,generateXlsxBuffer} from './store.js';
import {toApiFilters,advancedFilterCount} from '../frontend/src/lib/query.js';
const now=new Date('2026-11-30T04:30:00Z'); // 29 November, 23:30 Peru
const item=(id,consultation,offer=null,estado='Activo (según ítems)')=>({ocid:id,estado,fecha_limite:offer,fecha_consultas_fin:consultation,fecha_publicacion:'2026-11-27',raw_payload:{tender:{tenderPeriod:{startDate:'2026-11-27T00:00:00-05:00',endDate:'2026-11-27T00:00:00-05:00'},enquiryPeriod:{startDate:'2026-11-28T00:00:00-05:00',endDate:consultation}}}});
test('equal source convocatoria dates are retained without becoming an offer deadline',()=>{
 const data=item('same','2026-12-02T23:59:00-05:00');const schedule=scheduleFor(data);
 assert.equal(schedule.convocatoria.same_day,true);assert.equal(schedule.convocatoria.start,schedule.convocatoria.end);
 assert.equal(schedule.ofertas.end,null);assert.ok(Number.isNaN(closingTime(data,'ofertas')));
 assert.equal(schedule.consultas.end,data.fecha_consultas_fin);
 const invalid=item('invalid',null);invalid.raw_payload.tender.enquiryPeriod.endDate=invalid.raw_payload.tender.enquiryPeriod.startDate;
 assert.equal(scheduleFor(invalid).consultas.end,null);
});
test('today uses Peru and the rolling 48 hours include the exact boundary and exclude expired/terminal records',()=>{
 const rows=[item('today','2026-11-30T04:59:00Z'),item('tomorrow','2026-11-30T05:00:00Z'),item('boundary','2026-12-02T04:30:00Z'),item('late','2026-12-02T04:30:01Z'),item('past','2026-11-30T04:29:59Z'),item('cancelled','2026-12-01T00:00:00Z',null,'Nulo (según ítems)'),item('missing',null)];
 const select=plazo=>rows.filter(t=>matchesClosing(t,{cierre_tipo:'consultas',plazo},now)).map(t=>t.ocid);
 assert.deepEqual(select('hoy'),['today']);assert.deepEqual(select('48h'),['today','tomorrow','boundary']);assert.deepEqual(select('sin_confirmar'),['missing']);
 assert.deepEqual(select('invalid'),[]);assert.equal(rows.filter(t=>matchesClosing(t,{plazo:'sin_confirmar'},now)).length,7);
 assert.equal(matchesClosing(rows[0],{plazo:'48h'},now),false);
 assert.equal(matchesClosing(item('legacy',null,'2026-11-30T05:00:00Z','Vigente'),{plazo:'48h'},now),true);
});
test('table, summary, saved criteria, deadline order and exported schedule stay aligned for consultations',()=>{
 const rows=[item('later','2026-12-02T00:00:00Z'),item('earlier','2026-12-01T00:00:00Z'),item('missing',null)];
 const params=toApiFilters({filters:{cierreTipo:'consultas',plazo:'48h'},sort:'deadline'});
 assert.equal(params.cierre_tipo,'consultas');assert.equal(params.plazo,'48h');assert.equal(advancedFilterCount({plazo:'48h'}),0);
 const filtered=filterAndSortTenders(rows,params,{paginate:false,now});assert.deepEqual(filtered.map(t=>t.ocid),['earlier','later']);
 assert.equal(computeMetricsSummary(filtered,now).cierres.consultas.proximos_48h,2);
 assert.equal(closingSummary(rows,now).ofertas.sin_confirmar,3);
 const csv=generateCsvBuffer(filtered).toString();assert.match(csv,/Consultas cierre/);assert.match(csv,/Ofertas cierre confirmado/);assert.match(csv,/2026-12-01T00:00:00Z/);
 const workbook=XLSX.read(generateXlsxBuffer(filtered),{type:'buffer'});const exported=XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
 assert.equal(exported[0]['Consultas cierre'],filtered[0].fecha_consultas_fin);assert.equal(exported[0]['Ofertas cierre confirmado'],undefined);
 assert.equal(toApiFilters({filters:{plazo:'48h'}}).cierre_tipo,undefined);
});
