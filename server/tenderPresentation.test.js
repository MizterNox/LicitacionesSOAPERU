import test from 'node:test'
import assert from 'node:assert/strict'
import {statusPresentation,basesDocuments,documentFormat,deadlinePresentation,officialDocumentUrl} from '../frontend/src/lib/tenderPresentation.js'
test('active item status is presented as convocado without claiming confirmed bidding validity',()=>{
  assert.equal(statusPresentation('Activo (según ítems)').label,'Convocado')
  assert.match(statusPresentation('Activo (según ítems)').description,/no confirmado/)
  for(const estado of ['Vigente','Nulo (según ítems)','Estados distintos por ítem','Adjudicado (según ítems)'])assert.equal(statusPresentation(estado).label,estado)
})
test('bases action selects named official bases, prioritizes integrated versions and keeps actual formats',()=>{
  const doc=(nombre,url='https://prod1.seace.gob.pe/file',formato='7z')=>({nombre,url,formato})
  const bid={documentos:[doc('Acta de adjudicación'),doc('Bases Administrativas'),doc('BASES_INTEGRADAS'),doc('Bases falsas','https://seace.gob.pe.evil.test/file'),doc('Bases','javascript:alert(1)')]}
  const result=basesDocuments(bid)
  assert.deepEqual(result.map(x=>x.nombre),['BASES_INTEGRADAS','Bases Administrativas'])
  assert.equal(bid.documentos[0].nombre,'Acta de adjudicación')
  assert.equal(documentFormat(result[0]),'7Z');assert.equal(documentFormat({formato:'application/pdf'}),'PDF');assert.equal(documentFormat({}),'Formato no informado')
  assert.equal(basesDocuments({documentos:[doc('Acta')]}).length,0)
  assert.equal(officialDocumentUrl('https://user:password@seace.gob.pe/file'),null)
})
test('consultation dates never become offer deadlines, and expiry uses time in Peru',()=>{
  assert.equal(deadlinePresentation(null).label,'Sin confirmar')
  assert.equal(deadlinePresentation('invalid').label,'Sin confirmar')
  assert.equal(deadlinePresentation('2026-12-02',0).label,'02/12/2026 · hora no informada')
  const date=deadlinePresentation('2026-12-02T02:00:00Z',Date.parse('2026-12-02T02:00:01Z'))
  assert.match(date.label,/01\/12\/2026/);assert.match(date.label,/21:00/);assert.equal(date.expired,true)
})
