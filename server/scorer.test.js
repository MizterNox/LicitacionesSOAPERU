import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreTender, isMinorProcurement, cleanTextForMatching } from './scorer.js';
import { createStore, filterAndSortTenders, computeMetricsSummary, computeMonthlyMetrics } from './store.js';

test('cleanTextForMatching strips accents, punctuation and normalizes whitespace', () => {
  assert.equal(cleanTextForMatching('Implementación de Facturación Electrónica (SUNAT)!'), 'implementacion de facturacion electronica sunat');
});

test('SoaPeruOpportunityScorer scores high-priority Lambayeque Odoo minor contract >= 75', () => {
  const res = scoreTender({
    titulo: 'MC-SM-104-2026-MPCH-1',
    descripcion: 'Servicio de implementación de Odoo ERP y automatización de procesos',
    objeto_contratacion: 'Servicios',
    monto_estimado: 38500,
    region: 'Lambayeque',
    entidad_nombre: 'MUNICIPALIDAD PROVINCIAL DE CHICLAYO',
    tipo_proceso: 'MC',
    raw_payload: {
      tender: {
        items: [{ classification: { id: '8111150800341012', description: 'ERP Odoo' } }],
      },
    },
  });
  assert.equal(res.primary_tag, 'ERP_ODOO');
  assert.equal(res.is_minor_contract, true);
  assert.ok(res.relevance_score >= 75, `expected >= 75, got ${res.relevance_score}`);
});

test('SoaPeruOpportunityScorer excludes non-IT tenders without tech immunity', () => {
  const res = scoreTender({
    titulo: 'MC-SM-201-2026-MDE-1',
    descripcion: 'Servicio de limpieza pública y fumigación de parques',
    objeto_contratacion: 'Servicios',
    monto_estimado: 36000,
    region: 'Lambayeque',
    tipo_proceso: 'MC',
  });
  assert.equal(res.primary_tag, 'EXCLUIDO');
  assert.equal(res.relevance_score, 0);
});

test('SoaPeruOpportunityScorer preserves IT tenders via tech immunity even with exclusion term', () => {
  const res = scoreTender({
    titulo: 'MC-SM-999-2026-TEST',
    descripcion: 'Sistema de información y software de gestión de residuos sólidos',
    objeto_contratacion: 'Servicios',
    monto_estimado: 30000,
    region: 'Piura',
    tipo_proceso: 'MC',
  });
  assert.notEqual(res.primary_tag, 'EXCLUIDO');
  assert.ok(res.relevance_score > 0);
});

test('isMinorProcurement requires explicit modality and rejects a contradictory known amount', () => {
  assert.equal(isMinorProcurement(42800, 'AS',2026), false);
  assert.equal(isMinorProcurement(44000, 'MC',2026), true);
  assert.equal(isMinorProcurement(44001, 'MC',2026), false);
  assert.equal(isMinorProcurement(100000, 'MC',2026), false);
});

test('filterAndSortTenders filters by solo_menores, primary_tag, and search query', () => {
  const store = createStore();
  const menores = filterAndSortTenders(store.tenders, { solo_menores: true, vigentes: true });
  assert.ok(menores.length > 0);
  assert.ok(menores.every((t) => t.es_menor_cuantia === true));

  const odoo = filterAndSortTenders(store.tenders, { q: 'Odoo', vigentes: true });
  assert.equal(odoo.length, 1);
  assert.equal(odoo[0].primary_tag, 'ERP_ODOO');
});

test('computeMetricsSummary and computeMonthlyMetrics produce consistent totals', () => {
  const store = createStore();
  const summary = computeMetricsSummary(store.tenders);
  assert.equal(summary.total_convocatorias, store.tenders.length);
  assert.ok(summary.monto_total > 0);
  assert.ok(summary.soaperu.alta_relevancia > 0);

  const monthly = computeMonthlyMetrics(store.tenders, 12, 'tipo');
  assert.ok(monthly.data.length > 0);
  assert.ok(monthly.grupos.includes('Servicios'));
});
