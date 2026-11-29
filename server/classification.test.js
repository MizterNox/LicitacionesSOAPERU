import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreTender,assessTender} from './scorer.js';
import {createStore,computeMetricsSummary,computeMonthlyMetrics,filterAndSortTenders} from './store.js';
import {uitInfo,procurementFacts} from '../shared/procurement.js';
import {toApiFilters} from '../frontend/src/lib/query.js';
import {normalizeRecord} from './oece.js';
const now=new Date('2026-11-29T17:00:00Z');
const base={fecha_publicacion:'2026-11-28',objeto_contratacion:'Servicios',region:'Lambayeque'};

test('civil irrigation supervision is No TI, technological irrigation software is TI and absent evidence remains reviewable',()=>{
  for(const descripcion of ['Consultoría para supervisión de la obra de mejoramiento del sistema de riego','Supervisión de obras civiles','Servicio de limpieza pública']) {
    const result=scoreTender({...base,descripcion});assert.equal(result.classification_ti,'NO_TI');assert.equal(result.relevance_score,0);
    assert.ok(result.classification_evidence.some(e=>e.kind==='NO_TI'));
  }
  const tech=scoreTender({...base,descripcion:'Desarrollo de software para la gestión del sistema de riego'});
  assert.equal(tech.classification_ti,'TI');assert.ok(tech.relevance_score>0);
  for(const descripcion of ['', 'Servicio especializado según términos de referencia', 'Gestión de procesos logísticos']) {
    const review=scoreTender({...base,descripcion,entidad_nombre:'Ministerio de software y Power BI'});
    assert.equal(review.classification_ti,'POR_REVISAR');assert.equal(review.relevance_score,0);assert.equal(review.primary_tag,'OTROS');
  }
});
test('item descriptions and CUBSO descriptions supply evidence; broad engineering prefixes and other schemes do not grant IT status',()=>{
  const classify=items=>scoreTender({...base,descripcion:'Servicio especializado',raw_payload:{tender:{items}}});
  assert.equal(classify([{description:'Implementación de Odoo ERP'}]).classification_ti,'TI');
  assert.equal(classify([{classification:{scheme:'CUBSO',id:'8111150000000000',description:'Desarrollo de software'}}]).classification_ti,'TI');
  for(const scheme of ['CUBSO','UNSPSC','OTHER']) {
    const c=classify([{classification:{scheme,id:'8111000000000000'}}]);assert.equal(c.classification_ti,'POR_REVISAR');
    assert.equal(classify([{classification:{scheme,id:'4323000000000000'}}]).classification_ti,'POR_REVISAR');
  }
  assert.equal(classify([{description:'Licencias de Microsoft 365'},{description:'Construcción de obra civil de riego'}]).classification_ti,'POR_REVISAR');
  const codeOnly=classify([{classification:{scheme:'CUBSO',id:'4323000000000000'}}]);assert.ok(codeOnly.classification_evidence.some(e=>e.kind==='INDICIO_TI'));
});
test('recalculation clears stale positive scores and tags and produces the same assessment as an import',()=>{
  const tender={ocid:'test',objeto:'Supervisión de obra civil de riego',tipo_objeto:'Servicios',fecha_publicacion:'2026-11-28',valor_estimado:30000,tipo_proceso:'AS',match_score:99,relevance_score:99,matched_tags:['ERP_ODOO'],primary_tag:'ERP_ODOO'};
  const assessed=assessTender(tender);
  assert.equal(assessed.match_score,0);assert.equal(assessed.relevance_score,0);assert.equal(assessed.classification_ti,'NO_TI');assert.deepEqual(assessed.matched_tags,[]);
  assert.equal(assessed.is_minor_contract,false);assert.equal(assessed.is_below_8_uit,true);
  const snapshot=JSON.stringify(assessed);assessTender(assessed);assert.equal(JSON.stringify(assessed),snapshot);
  const state=createStore({seedDemoUsers:false});state.tenders=[assessed];state.recalculateAllScores();assert.equal(state.tenders[0].match_score,0);
  for(const row of createStore().tenders)assert.equal(row.match_score,row.relevance_score);
});
test('UIT is configured by publication year without projecting an unknown future value or equating low price with modality',()=>{
  assert.equal(uitInfo(2025).limit,42800);assert.equal(uitInfo(2026).limit,44000);assert.equal(uitInfo(2027).limit,null);
  assert.equal(procurementFacts(44000,'AS','2026-01-01').is_below_8_uit,true);
  assert.equal(procurementFacts(44000,'AS','2025-01-01').is_below_8_uit,false);
  assert.equal(procurementFacts(44000,'AS','2026-01-01').is_minor_contract,false);
  assert.equal(procurementFacts(44000,'Contratación menor','2026-01-01').is_minor_contract,true);
  assert.equal(procurementFacts(44000.01,'Contratación menor','2026-01-01').minor_contract_status,'INCONSISTENTE');
  assert.equal(procurementFacts(null,'MC','2026-01-01').is_below_8_uit,null);
  assert.equal(procurementFacts(30000,'AS','2027-01-01').is_below_8_uit,null);
  assert.equal(procurementFacts(30000,'AS',null).uit_year,null);
});
test('twenty processes with three known amounts use a divisor of three and report coverage and confirmed active amounts separately',()=>{
  const rows=Array.from({length:20},(_,id)=>({ocid:String(id),valor_estimado:id===0?300000:id===1?300000:id===2?214140:null,moneda:'PEN',estado:'Estado no confirmado',classification_ti:'POR_REVISAR',fecha_publicacion:'2026-11-28'}));
  let summary=computeMetricsSummary(rows,now);
  assert.equal(summary.monto_total,814140);assert.equal(summary.ticket_promedio,271380);assert.equal(summary.montos_conocidos,3);assert.equal(summary.cobertura_montos,15);
  assert.equal(summary.monto_vigentes_confirmados,null);assert.equal(summary.vigentes,0);
  rows[0].estado='Vigente';rows[0].fecha_limite='2026-11-30T12:00:00-05:00';
  rows[1].estado='Vigente';rows[1].fecha_limite='2026-11-28T12:00:00-05:00';
  rows[2].estado='Vigente';rows[2].fecha_limite=null;
  summary=computeMetricsSummary(rows,now);assert.equal(summary.monto_vigentes_confirmados,300000);assert.equal(summary.vigentes,1);assert.equal(summary.cierres_48h,1);
  assert.equal(filterAndSortTenders(rows,{vigentes:true},{paginate:false,now}).length,1);
});
test('unknown, zero, invalid and foreign amounts are excluded rather than treated as measured zero',()=>{
  const rows=[null,0,-1,NaN,Infinity,'100'].map((valor_estimado,i)=>({ocid:String(i),valor_estimado}));
  rows.push({ocid:'usd',valor_estimado:100,moneda:'USD'});
  const summary=computeMetricsSummary(rows,now);assert.equal(summary.monto_total,null);assert.equal(summary.ticket_promedio,null);assert.equal(summary.montos_conocidos,0);
  assert.equal(filterAndSortTenders(rows,{monto_max:44000},{paginate:false}).length,0);
  assert.equal(computeMetricsSummary([],now).ticket_promedio,null);
});
test('pagination does not cap aggregate scope and the monthly period never falls back to old or future records',()=>{
  const rows=Array.from({length:140},(_,i)=>({ocid:String(i),valor_estimado:10,fecha_publicacion:'2026-11-01',tipo_objeto:'Servicios'}));
  assert.equal(filterAndSortTenders(rows).length,100);
  assert.equal(computeMetricsSummary(filterAndSortTenders(rows,{}, {paginate:false}),now).monto_total,1400);
  assert.equal(computeMonthlyMetrics(rows,1,'tipo',now).data[0].montos_conocidos,140);
  const outside=[{ocid:'old',fecha_publicacion:'2024-01-01',valor_estimado:100},{ocid:'future',fecha_publicacion:'2026-12-01',valor_estimado:200}];
  assert.deepEqual(computeMonthlyMetrics(outside,12,'tipo',now).data,[]);
});
test('table, analytics and exports share filter semantics, including exact final state, zero bounds and classification',()=>{
  const query=toApiFilters({query:'riego',sort:'match',filters:{estado:'Finalizado',tipoObjeto:'Servicios',region:'Piura',entidad:'Municipalidad',tipo:'AS',soloMenores:true,soloRelevantesTI:true,valorMin:0,valorMax:44000,primaryTag:'ERP_ODOO',plazo:'48h'}});
  assert.equal(query.estado,'Finalizado');assert.equal(query.vigentes,undefined);assert.equal(query.monto_min,0);assert.equal(query.classification_ti,'TI');assert.equal(query.primary_tag,'ERP_ODOO');assert.equal(query.entidad,'Municipalidad');
});
test('import and recalculation agree, monetary aggregates round cents, and unknown group amounts stay unknown',()=>{
  const raw={ocid:'ocds-dgv273-phase2',compiledRelease:{date:'2026-11-29T10:00:00Z',tender:{title:'Licencias de software',description:'Software para sistema de riego',datePublished:'2026-11-28T10:00:00Z',mainProcurementCategory:'services',procurementMethodDetails:'AS',value:{amount:44000,currency:'PEN'}}}};
  const row=normalizeRecord(raw,{startDate:'2026-11-22',endDate:'2026-11-29',target:'Todos'},now);
  const again=assessTender(structuredClone(row));
  for(const key of ['classification_ti','relevance_score','match_score','primary_tag','matched_tags','matched_keywords','is_minor_contract','is_below_8_uit','uit_year','classification_evidence'])assert.deepEqual(again[key],row[key]);
  const cents=computeMetricsSummary([{valor_estimado:.1},{valor_estimado:.2}],now);assert.equal(cents.monto_total,.3);assert.equal(cents.ticket_promedio,.15);
  const monthly=computeMonthlyMetrics([{fecha_publicacion:'2026-11-28',tipo_objeto:'Servicios',valor_estimado:null}],1,'tipo',now);
  assert.equal(monthly.data[0].monto,null);assert.equal(monthly.data[0].monto_Servicios,null);assert.equal(monthly.data[0].montos_conocidos,0);
});
