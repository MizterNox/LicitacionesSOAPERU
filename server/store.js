import {compareFreshness,freshnessFor} from '../shared/freshness.js';
import {matchesClosing,closingTime,closingSummary,scheduleFor} from '../shared/schedule.js';
/**
 * Almacén en memoria (in-memory DB) y lógica de consulta, métricas, autenticación y exportación
 * para LicitLens SEACE (migración desde PostgreSQL/SQLAlchemy a Node.js).
 */

import bcrypt from 'bcryptjs';
import * as XLSX from 'xlsx';
import { RUBROS_VALIDOS, cleanTextForMatching, assessTender } from './scorer.js';
import { createSeedTenders } from './seed.js';
import {amountSummary,knownPenAmount,confirmedActive,deadlineTime} from '../shared/metrics.js';

const MESES_ES = {
  1: 'Ene', 2: 'Feb', 3: 'Mar', 4: 'Abr', 5: 'May', 6: 'Jun',
  7: 'Jul', 8: 'Ago', 9: 'Set', 10: 'Oct', 11: 'Nov', 12: 'Dic',
};

export function formatMesLabel(yyyyMm) {
  const parts = String(yyyyMm || '').split('-');
  if (parts.length !== 2) return yyyyMm;
  const m = Number(parts[1]);
  return `${MESES_ES[m] || parts[1]} ${parts[0]}`;
}

export function createRateLimiter(maxAttempts, windowMs) {
  const buckets = new Map();
  return {
    retryAfter(key) {
      const now = Date.now();
      const hits = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
      buckets.set(key, hits);
      if (hits.length >= maxAttempts) {
        const oldest = hits[0];
        return Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      }
      return 0;
    },
    hit(key) {
      const now = Date.now();
      const hits = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
      hits.push(now);
      buckets.set(key, hits);
    },
    reset(key) {
      buckets.delete(key);
    },
  };
}

export function filterAndSortTenders(allTenders, params = {}, {paginate=true,now=new Date()} = {}) {
  const qRaw = String(params.q || params.search || '').trim();
  const qNorm = cleanTextForMatching(qRaw);
  const qTokens = qNorm ? qNorm.split(' ').filter(Boolean) : [];

  let items = allTenders.filter((t) => {
    // 1. Texto libre / FTS
    if (qTokens.length > 0) {
      const hay = cleanTextForMatching(
        `${t.codigo_seace} ${t.ocid} ${t.objeto} ${t.entidad} ${t.rubro} ${t.region} ${(t.palabras_clave || []).join(' ')} ${(t.matched_keywords || []).join(' ')}`,
      );
      const matchesAll = qTokens.every((tok) => hay.includes(tok));
      const matchesCode =
        t.ocid.toLowerCase().includes(qRaw.toLowerCase()) ||
        (t.codigo_seace || '').toLowerCase().includes(qRaw.toLowerCase()) ||
        (t.entidad || '').toLowerCase().includes(qRaw.toLowerCase());
      if (!matchesAll && !matchesCode) return false;
    }

    // 2. Vigentes
    if (params.vigentes === true || params.vigentes === 'true') {
      if (!confirmedActive(t,now)) return false;
    } else if (params.vigentes === false || params.vigentes === 'false') {
      if (confirmedActive(t,now)) return false;
    }

    if (params.estado && !['todos','all'].includes(String(params.estado).toLowerCase()) && t.estado !== params.estado) return false;

    // 3. Tipo de objeto (Servicios / Bienes / Obras)
    const tipo = String(params.tipo || '').trim();
    if (tipo && !['todos', 'all'].includes(tipo.toLowerCase())) {
      if (!String(t.tipo_objeto || '').toLowerCase().includes(tipo.toLowerCase())) return false;
    }

    // 4. Rubro IA
    const rubro = String(params.rubro || '').trim();
    if (rubro && !['todos', 'all'].includes(rubro.toLowerCase())) {
      if (t.rubro !== rubro) return false;
    }

    // 5. Región
    const region = String(params.region || '').trim();
    if (region && !['todas', 'todos', 'all'].includes(region.toLowerCase())) {
      const rLow = region.toLowerCase();
      if (
        !String(t.region || '').toLowerCase().includes(rLow) &&
        !String(t.codigo_seace || '').toLowerCase().includes(rLow)
      ) {
        return false;
      }
    }

    // 6. Entidad
    const entidad = String(params.entidad || '').trim();
    if (entidad && !['todas', 'todos', 'all'].includes(entidad.toLowerCase())) {
      if (!String(t.entidad || '').toLowerCase().includes(entidad.toLowerCase())) return false;
    }

    // 7. Tipo de proceso
    const tipoProceso = String(params.tipo_proceso || '').trim();
    if (tipoProceso && !['todos', 'all'].includes(tipoProceso.toLowerCase())) {
      if (String(t.tipo_proceso || '').toUpperCase() !== tipoProceso.toUpperCase()) return false;
    }

    // 8. Contrataciones menores
    if (params.solo_menores === true || params.solo_menores === 'true') {
      if (!t.is_minor_contract && !t.es_menor_cuantia) return false;
    }

    if(params.classification_ti && t.classification_ti!==params.classification_ti)return false;

    // 9. Línea SOAPERU
    const primaryTag = String(params.primary_tag || '').trim();
    if (primaryTag && !['todas', 'todos', 'all'].includes(primaryTag.toLowerCase())) {
      const tagUp = primaryTag.toUpperCase();
      const inMatched = Array.isArray(t.matched_tags) && t.matched_tags.includes(tagUp);
      if (t.primary_tag !== tagUp && !inMatched) return false;
    }

    // 10. Score mínimo
    if (params.min_score !== undefined && params.min_score !== null && params.min_score !== '') {
      const ms = Number(params.min_score);
      if (!Number.isNaN(ms) && ms > 0 && (t.relevance_score ?? 0) < ms) return false;
    }

    // 11. Montos
    if (params.monto_min !== undefined && params.monto_min !== null && params.monto_min !== '') {
      const minVal = Number(params.monto_min);
      if (!Number.isNaN(minVal) && (knownPenAmount(t)===null || knownPenAmount(t) < minVal)) return false;
    }
    if (params.monto_max !== undefined && params.monto_max !== null && params.monto_max !== '') {
      const maxVal = Number(params.monto_max);
      if (!Number.isNaN(maxVal) && (knownPenAmount(t)===null || knownPenAmount(t) > maxVal)) return false;
    }

    // Shared semantics for table, saved searches, metrics and exports.
    if(!matchesClosing(t,params,now))return false;

    // 13. Fecha publicación
    const fecha = String(params.fecha || '').trim().toLowerCase();
    if (fecha && !['todos', 'all'].includes(fecha)) {
      const todayStr = now.toLocaleDateString('en-CA',{timeZone:'America/Lima'});
      const target = fecha === 'hoy' ? todayStr : fecha;
      if (t.fecha_publicacion !== target) return false;
    }
    if (params.fecha_desde && t.fecha_publicacion < String(params.fecha_desde).trim()) return false;
    if (params.fecha_hasta && t.fecha_publicacion > String(params.fecha_hasta).trim()) return false;

    return true;
  });

  // Ordenamiento
  const sortMode = String(params.sort || 'relevance').toLowerCase();
  items = [...items].sort((a, b) => {
    if (sortMode === 'value' || sortMode === 'monto_desc') {
      return (b.valor_estimado || 0) - (a.valor_estimado || 0);
    }
    if (sortMode === 'monto_asc') {
      return (a.valor_estimado || 0) - (b.valor_estimado || 0);
    }
    if (sortMode === 'deadline') {
      const left=closingTime(a,params.cierre_tipo||'ofertas'),right=closingTime(b,params.cierre_tipo||'ofertas');
      return (Number.isFinite(left)?left:Infinity)-(Number.isFinite(right)?right:Infinity)||String(a.ocid||'').localeCompare(String(b.ocid||''));
    }
    if (sortMode === 'date'||sortMode==='updated') return compareFreshness(a,b,sortMode);
    if (sortMode === 'match') {
      return (b.relevance_score || 0) - (a.relevance_score || 0) || String(b.fecha_publicacion||'').localeCompare(String(a.fecha_publicacion||''));
    }
    // relevance (default)
    return (
      (b.relevance_score || 0) - (a.relevance_score || 0) ||
      String(b.fecha_publicacion || '').localeCompare(String(a.fecha_publicacion || ''))
    );
  });

  if(!paginate)return items;
  const offset = Math.max(0, Number(params.offset || 0));
  const limit = Math.max(1, Number(params.limit || 100));
  return items.slice(offset, offset + limit);
}

export function computeMonthlyMetrics(tenders, meses = 12, groupBy = 'tipo', now=new Date()) {
  const today=now.toLocaleDateString('en-CA',{timeZone:'America/Lima'});
  const [year,month]=today.split('-').map(Number);
  const count=Number.isInteger(Number(meses))?Math.min(60,Math.max(1,Number(meses))):12;
  const cutoff=new Date(Date.UTC(year,month-count,1)).toISOString().slice(0,10);
  const source=tenders.filter(t=>t.fecha_publicacion&&t.fecha_publicacion>=cutoff&&t.fecha_publicacion<=today);

  const mesesMap = new Map();
  const gruposSet = new Set();

  for (const t of source) {
    if (!t.fecha_publicacion) continue;
    const mes = t.fecha_publicacion.slice(0, 7);
    const grupo = groupBy === 'rubro' ? t.rubro || 'Otros' : t.tipo_objeto || 'Servicios';
    const known=knownPenAmount(t);
    const monto=known??0;
    gruposSet.add(grupo);

    if (!mesesMap.has(mes)) {
      mesesMap.set(mes, {
        mes,
        mes_label: formatMesLabel(mes),
        total: 0,
        monto: 0,
        montos_conocidos: 0,
        desglose: {},
      });
    }
    const entry = mesesMap.get(mes);
    entry.total += 1;
    if(known!==null)entry.montos_conocidos++;
    entry.monto += monto;
    entry[grupo] = (entry[grupo] || 0) + 1;
    entry[`monto_${grupo}`] = (entry[`monto_${grupo}`] || 0) + monto;
    if (!entry.desglose[grupo]) {
      entry.desglose[grupo] = { count: 0, monto: 0, montos_conocidos:0 };
    }
    entry.desglose[grupo].count += 1;
    entry.desglose[grupo].monto += monto;
    if(known!==null)entry.desglose[grupo].montos_conocidos++;
  }

  const grupos = [...gruposSet].sort();
  const data = [...mesesMap.keys()]
    .sort()
    .map((mes) => {
      const item = mesesMap.get(mes);
      for (const g of grupos) {
        if (item[g] === undefined) item[g] = 0;
        const detail=item.desglose[g];
        item[`monto_${g}`]=detail?.montos_conocidos?Math.round(detail.monto*100)/100:null;
        if(detail)detail.monto=item[`monto_${g}`];
      }
      item.monto=item.montos_conocidos?Math.round(item.monto*100)/100:null;
      return item;
    });

  return { group_by: groupBy, grupos, data };
}

export function computeMetricsSummary(tenders,now=new Date()) {
  const totalConvocatorias = tenders.length;
  const amounts=amountSummary(tenders);
  const active=tenders.filter(t=>confirmedActive(t,now));
  const activeAmounts=amountSummary(active);
  const closes=closingSummary(tenders,now);
  const montoTotal=amounts.sum,ticketPromedio=amounts.average,vigentes=active.length;
  const classification={TI:0,NO_TI:0,POR_REVISAR:0};
  for(const t of tenders)classification[t.classification_ti in classification?t.classification_ti:'POR_REVISAR']++;

  const tipoMap = new Map();
  const rubroMap = new Map();
  const entidadMap = new Map();
  const tagMap = new Map();

  let altaRelevancia = 0;
  let mediaRelevancia = 0;
  let totalOportunidadesTi = 0;
  let excluidas = 0;
  let menoresCuantia = 0;

  for (const t of tenders) {
    const known=knownPenAmount(t);
    const monto=known??0;
    const tipo = t.tipo_objeto || 'Servicios';
    const rubro = t.rubro || 'Otros';
    const entidad = t.entidad || 'Entidad del Estado';

    const tAgg = tipoMap.get(tipo) || { count: 0, monto: 0 };
    tAgg.count += 1;
    tAgg.monto += monto;
      tAgg.known=(tAgg.known||0)+(known===null?0:1);
    tipoMap.set(tipo, tAgg);

    const rAgg = rubroMap.get(rubro) || { count: 0, monto: 0 };
    rAgg.count += 1;
    rAgg.monto += monto;
      rAgg.known=(rAgg.known||0)+(known===null?0:1);
    rubroMap.set(rubro, rAgg);

    const eAgg = entidadMap.get(entidad) || { count: 0, monto: 0 };
    eAgg.count += 1;
    eAgg.monto += monto;
      eAgg.known=(eAgg.known||0)+(known===null?0:1);
    entidadMap.set(entidad, eAgg);

    const score = Number(t.relevance_score || 0);
    if (score >= 75) altaRelevancia += 1;
    if (score >= 40 && score < 75) mediaRelevancia += 1;
    if (t.classification_ti==='TI') totalOportunidadesTi += 1;
    if (t.primary_tag === 'EXCLUIDO') excluidas += 1;
    if (t.is_minor_contract || t.es_menor_cuantia) menoresCuantia += 1;

    if (t.primary_tag && !['OTROS', 'EXCLUIDO'].includes(t.primary_tag)) {
      const tagAgg = tagMap.get(t.primary_tag) || { count: 0, monto: 0 };
      tagAgg.count += 1;
      tagAgg.monto += monto;
      tagAgg.known=(tagAgg.known||0)+(known===null?0:1);
      tagMap.set(t.primary_tag, tagAgg);
    }
  }

  const distribucionTipo = [...tipoMap.entries()]
    .map(([tipo, v]) => ({
      tipo,
      count: v.count,
      monto: v.known?Math.round(v.monto*100)/100:null,
      montos_conocidos:v.known||0,
      porcentaje: totalConvocatorias > 0 ? Math.round((v.count / totalConvocatorias) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const topRubros = [...rubroMap.entries()]
    .map(([rubro, v]) => ({
      rubro,
      count: v.count,
      monto: v.known?Math.round(v.monto*100)/100:null,
      montos_conocidos:v.known||0,
      porcentaje: totalConvocatorias > 0 ? Math.round((v.count / totalConvocatorias) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const topEntidades = [...entidadMap.entries()]
    .map(([entidad, v]) => ({ entidad, count: v.count, monto:v.known?Math.round(v.monto*100)/100:null,montos_conocidos:v.known||0 }))
    .sort((a, b) => b.monto - a.monto)
    .slice(0, 8);

  const distribucionTags = [...tagMap.entries()]
    .map(([tag, v]) => ({ tag, count: v.count, monto:v.known?Math.round(v.monto*100)/100:null,montos_conocidos:v.known||0 }))
    .sort((a, b) => b.count - a.count);

  return {
    total_convocatorias: totalConvocatorias,
    monto_total: montoTotal,
    montos_conocidos: amounts.known, montos_desconocidos:amounts.unknown,cobertura_montos:amounts.coverage,
    monto_vigentes_confirmados:activeAmounts.sum,montos_conocidos_vigentes:activeAmounts.known,
    clasificacion_ti:classification,
    ticket_promedio: ticketPromedio,
    vigentes,
    cierres_48h:closes.ofertas.proximos_48h,
    cierres:closes,
    distribucion_tipo: distribucionTipo,
    top_rubros: topRubros,
    top_entidades: topEntidades,
    soaperu: {
      alta_relevancia: altaRelevancia,
      media_relevancia: mediaRelevancia,
      total_oportunidades_ti: totalOportunidadesTi,
      excluidas,
      menores_cuantia: menoresCuantia,
      distribucion_tags: distribucionTags,
    },
  };
}

export function computeSearchSuggestions(tenders, q, limit = 8) {
  const query = String(q || '').trim();
  if (query.length < 2) return [];
  const qLower = query.toLowerCase();
  const suggestions = [];

  for (const rubro of RUBROS_VALIDOS) {
    if (rubro.toLowerCase().includes(qLower)) {
      suggestions.push({
        tipo: 'rubro',
        texto: rubro,
        label: `Rubro: ${rubro}`,
      });
    }
  }

  for (const t of tenders) {
    if (suggestions.length >= limit) break;
    const match =
      String(t.codigo_seace || '').toLowerCase().includes(qLower) ||
      String(t.entidad || '').toLowerCase().includes(qLower) ||
      String(t.objeto || '').toLowerCase().includes(qLower) ||
      String(t.ocid || '').toLowerCase().includes(qLower);
    if (match) {
      suggestions.push({
        tipo: 'licitacion',
        ocid: t.ocid,
        texto: t.codigo_seace || t.ocid,
        rubro: t.rubro || 'General',
        entidad: t.entidad || '',
        label: t.codigo_seace || t.ocid,
      });
    }
  }

  return suggestions.slice(0, limit);
}

export function generateCsvBuffer(rows) {
  const headers = [
    'OCID', 'Código SEACE', 'Entidad', 'Región', 'Objeto', 'Rubro',
    'Tipo Objeto', 'Tipo Proceso', 'Estado', 'Monto Estimado (PEN)',
    'Fecha Publicación', 'Publicación con precisión de fuente', 'Actualización OECE', 'Consulta registrada en LicitLens (carga de versión)', 'Convocatoria inicio informada', 'Convocatoria fin informada', 'Consultas inicio', 'Consultas cierre', 'Ofertas cierre confirmado', 'Afinidad TI (0-100)', 'Línea SOAPERU', 'Modalidad menor confirmada', 'Clasificación TI', 'Monto dentro de 8 UIT', 'Año UIT',
  ];
  const esc = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(';')];
  for (const r of rows) {
    lines.push(
      [
        r.ocid, r.codigo_seace, r.entidad, r.region, r.objeto, r.rubro,
        r.tipo_objeto, r.tipo_proceso, r.estado, r.valor_estimado,
        r.fecha_publicacion, freshnessFor(r).published, freshnessFor(r).updated, freshnessFor(r).observed, scheduleFor(r).convocatoria.start, scheduleFor(r).convocatoria.end, scheduleFor(r).consultas.start, scheduleFor(r).consultas.end, scheduleFor(r).ofertas.end, r.relevance_score, r.primary_tag,
        r.es_menor_cuantia ? 'Sí' : 'No confirmado',r.classification_ti||'POR_REVISAR',r.is_below_8_uit==null?'Desconocido':r.is_below_8_uit?'Sí':'No',r.uit_year,
      ]
        .map(esc)
        .join(';'),
    );
  }
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf-8');
}

export function generateXlsxBuffer(rows) {
  const data = rows.map((r) => ({
    OCID: r.ocid,
    'Código SEACE': r.codigo_seace,
    Entidad: r.entidad,
    Región: r.region,
    Objeto: r.objeto,
    'Rubro': r.rubro,
    'Tipo Objeto': r.tipo_objeto,
    'Tipo Proceso': r.tipo_proceso,
    Estado: r.estado,
    'Monto Estimado (PEN)': r.valor_estimado,
    'Fecha Publicación': r.fecha_publicacion,
    'Publicación con precisión de fuente':freshnessFor(r).published,
    'Actualización OECE':freshnessFor(r).updated,
    'Consulta registrada en LicitLens (carga de versión)':freshnessFor(r).observed,
    'Convocatoria inicio informada':scheduleFor(r).convocatoria.start,
    'Convocatoria fin informada':scheduleFor(r).convocatoria.end,
    'Consultas inicio':scheduleFor(r).consultas.start,
    'Consultas cierre':scheduleFor(r).consultas.end,
    'Ofertas cierre confirmado':scheduleFor(r).ofertas.end,
    'Afinidad TI (0-100)': r.relevance_score,
    'Línea SOAPERU': r.primary_tag,
    'Modalidad menor confirmada':r.es_menor_cuantia?'Sí':'No confirmado',
    'Clasificación TI':r.classification_ti||'POR_REVISAR',
    'Monto dentro de 8 UIT':r.is_below_8_uit==null?'Desconocido':r.is_below_8_uit?'Sí':'No',
    'Año UIT':r.uit_year,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'Licitaciones');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

export function createStore({ seedDemoUsers = true, bootstrapAdmin = null } = {}) {
  const tenders = createSeedTenders();
  const nowIso = new Date().toISOString();

  // Usuarios semilla para desarrollo/demo (desactivables en producción con SEED_DEMO_USERS=false)
  const users = seedDemoUsers
    ? [
        {
          id: 1,
          email: 'admin@soaperu.pe',
          password_hash: bcrypt.hashSync('SoaPeru2026!', 10),
          nombre: 'Administrador SOAPERU S.R.L.',
          rol: 'admin',
          activo: true,
          creado_en: nowIso,
        },
        {
          id: 2,
          email: 'analista_test@licitlens.pe',
          password_hash: bcrypt.hashSync('PeruCompras2026!', 10),
          nombre: 'Analista Comercial LicitLens',
          rol: 'admin',
          activo: true,
          creado_en: nowIso,
        },
        {
          id: 3,
          email: 'usuario@licitlens.pe',
          password_hash: bcrypt.hashSync('Usuario2026!', 10),
          nombre: 'Usuario Estándar LicitLens',
          rol: 'user',
          activo: true,
          creado_en: nowIso,
        },
      ]
    : [];

  if (!seedDemoUsers && bootstrapAdmin?.email && bootstrapAdmin?.password) {
    users.push({
      id: 1,
      email: String(bootstrapAdmin.email).trim().toLowerCase(),
      password_hash: bcrypt.hashSync(String(bootstrapAdmin.password), 10),
      nombre: bootstrapAdmin.nombre || 'Administrador Principal',
      rol: 'admin',
      activo: true,
      creado_en: nowIso,
    });
  }

  let nextUserId = users.length + 1;

  const savedFilters = [
    {
      id: 1,
      user_id: 1,
      nombre: 'Oportunidades TI Lambayeque (≤ 8 UIT)',
      filtros: { tipo: 'Servicios', rubro: 'Tecnología y Software', vigentes: true, solo_menores: true },
      alertas_activas: true,
      frecuencia: 'inmediata',
      creado_en: nowIso,
      actualizado_en: nowIso,
    },
    {
      id: 2,
      user_id: 1,
      nombre: 'Ciberseguridad y Backup Corporativo',
      filtros: { q: 'ciberseguridad', vigentes: true },
      alertas_activas: true,
      frecuencia: 'diaria',
      creado_en: nowIso,
      actualizado_en: nowIso,
    },
  ];
  let nextFilterId = 3;

  const alertLogs = [
    {
      alert_id: 101,
      user_id: 1,
      saved_filter_id: 1,
      filtro_nombre: 'Oportunidades TI Lambayeque (≤ 8 UIT)',
      ocid: tenders[0].ocid,
      codigo_seace: tenders[0].codigo_seace,
      entidad: tenders[0].entidad,
      rubro: tenders[0].rubro,
      objeto: tenders[0].objeto,
      monto_estimado: tenders[0].valor_estimado,
      enviado_en: nowIso,
    },
    {
      alert_id: 102,
      user_id: 1,
      saved_filter_id: 2,
      filtro_nombre: 'Ciberseguridad y Backup Corporativo',
      ocid: tenders[1].ocid,
      codigo_seace: tenders[1].codigo_seace,
      entidad: tenders[1].entidad,
      rubro: tenders[1].rubro,
      objeto: tenders[1].objeto,
      monto_estimado: tenders[1].valor_estimado,
      enviado_en: nowIso,
    },
  ];

  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const twoHoursAgoEnd = new Date(twoHoursAgo.getTime() + 4200);
  const cronHistory = [
    {
      id: 1,
      iniciado_en: twoHoursAgo.toISOString(),
      finalizado_en: twoHoursAgoEnd.toISOString(),
      tipo_ejecucion: 'AUTOMATICO',
      estado: 'COMPLETED',
      objetos_procesados: ['Servicios', 'Bienes'],
      total_extraidos: tenders.length,
      total_guardados: tenders.length,
      total_ignorados: 0,
      duracion_segundos: 4.2,
      error: null,
    },
  ];
  let nextCronId = 2;

  const state = {
    tenders,
    users,
    savedFilters,
    alertLogs,
    cronHistory,
    tiposActivos: ['Servicios', 'Bienes', 'Obras'],
    ultimoEstadoEtl: {
      status: 'completed',
      ultima_ejecucion: twoHoursAgoEnd.toISOString(),
      resultado: {
        mensaje: `ETL completado. ${tenders.length} convocatorias activas indexadas.`,
        total_guardados_db: tenders.length,
        total_ignorados: 0,
      },
      error: null,
    },
    nextUserId: () => nextUserId++,
    nextFilterId: () => nextFilterId++,
    nextCronId: () => nextCronId++,
    recalculateAllScores() {
      let conRelevancia = 0;
      let excluidos = 0;
      const classification={TI:0,NO_TI:0,POR_REVISAR:0};
      for (const t of state.tenders) {
        const res=assessTender(t);
        classification[res.classification_ti]++;
        if(res.relevance_score>0)conRelevancia++;
        if (res.primary_tag === 'EXCLUIDO') {
          excluidos += 1;
        }
      }
      return {
        total_procesados: state.tenders.length,
        con_relevancia_mayor_cero: conRelevancia,
        excluidos,
        clasificacion_ti:classification,
      };
    },
  };

  return state;
}

const VALID_ROLES = new Set(['admin', 'user']);

export function computeAdminOverview(store,now=new Date()) {
  const tenders = store.tenders || [];
  const users = store.users || [];
  const vigentes = tenders.filter((t) => confirmedActive(t,now)).length;
  const menores = tenders.filter((t) => t.is_minor_contract || t.es_menor_cuantia).length;
  const oportunidadesTi = tenders.filter((t) => t.classification_ti==='TI').length;

  return {
    usuarios_totales: users.length,
    usuarios_activos: users.filter((u) => u.activo).length,
    administradores: users.filter((u) => u.rol === 'admin' && u.activo).length,
    filtros_guardados: (store.savedFilters || []).length,
    alertas_enviadas: (store.alertLogs || []).length,
    total_convocatorias: tenders.length,
    convocatorias_vigentes: vigentes,
    menores_cuantia: menores,
    oportunidades_ti: oportunidadesTi,
    tipos_activos: [...(store.tiposActivos || ['Servicios'])],
    ultima_ejecucion_etl: store.cronHistory?.[0] || null,
  };
}

export function updateAdminUser(users, actorId, targetId, payload = {}) {
  const idNum = Number(targetId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return { ok: false, status: 400, detail: 'Identificador de usuario inválido.' };
  }

  const target = users.find((u) => u.id === idNum);
  if (!target) {
    return { ok: false, status: 404, detail: 'Usuario no encontrado.' };
  }

  const hasRol = payload.rol !== undefined;
  const hasActivo = payload.activo !== undefined;
  if (!hasRol && !hasActivo) {
    return { ok: false, status: 400, detail: 'Debe especificar al menos un cambio (rol o activo).' };
  }

  let nextRol = target.rol;
  if (hasRol) {
    const cleanRol = String(payload.rol).trim().toLowerCase();
    if (!VALID_ROLES.has(cleanRol)) {
      return { ok: false, status: 422, detail: "Rol inválido. Valores permitidos: 'admin' o 'user'." };
    }
    if (target.id === actorId && cleanRol !== 'admin') {
      return { ok: false, status: 400, detail: 'No puedes quitarte el rol de administrador a tu propia cuenta.' };
    }
    nextRol = cleanRol;
  }

  let nextActivo = target.activo;
  if (hasActivo) {
    if (typeof payload.activo !== 'boolean') {
      return { ok: false, status: 422, detail: 'El campo activo debe ser booleano.' };
    }
    if (target.id === actorId && payload.activo === false) {
      return { ok: false, status: 400, detail: 'No puedes desactivar tu propia cuenta de administrador.' };
    }
    nextActivo = payload.activo;
  }

  // Evitar quedarse sin ningún administrador activo en el sistema
  if (target.rol === 'admin' && (nextRol !== 'admin' || !nextActivo)) {
    const otherActiveAdmins = users.filter((u) => u.id !== target.id && u.rol === 'admin' && u.activo).length;
    if (otherActiveAdmins === 0) {
      return { ok: false, status: 400, detail: 'Debe existir al menos un administrador activo en la plataforma.' };
    }
  }

  target.rol = nextRol;
  target.activo = nextActivo;
  return { ok: true, user: target };
}

