/**
 * Motor de Clasificación y Scoring de Oportunidades para SOAPERU S.R.L.
 * (Chiclayo, Lambayeque, Perú - Proveedor de TI en el RNP)
 *
 * Portado desde backend/src/services/soaperu_scorer.py para ejecución nativa en Node.js.
 */

export const TOPE_MENOR_CUANTIA_PEN = 42800.0;

export const RUBROS_VALIDOS = [
  'Tecnología y Software',
  'Construcción e Infraestructura',
  'Salud y Farmacia',
  'Consultoría y Asesoría',
  'Mantenimiento y Limpieza',
  'Seguridad y Vigilancia',
  'Transporte y Logística',
  'Alimentos',
  'Educación y Capacitación',
  'Equipamiento y Mobiliario',
  'Servicios Generales',
  'Otros',
];

export const SOAPERU_TAXONOMY = {
  ERP_ODOO: {
    label: 'Odoo / ERP y Automatización',
    primary_keywords: [
      'odoo', 'sistema erp', 'sistema integrado de gestion', 'erp',
      'planificacion de recursos empresariales', 'implementacion de odoo',
    ],
    secondary_keywords: [
      'automatizacion de procesos', 'gestion de procesos', 'modulo de gestion',
      'software administrativo', 'gestion comercial', 'gestion logistica',
    ],
    brand_keywords: ['odoo'],
    weight: 1.0,
  },
  BI_ANALITICA: {
    label: 'Power BI & Analítica de Datos',
    primary_keywords: [
      'power bi', 'powerbi', 'inteligencia de negocios', 'business intelligence',
      'tableros de control', 'tablero de control', 'dashboard', 'analitica de datos',
    ],
    secondary_keywords: [
      'cuadro de mando', 'analisis de datos', 'reportes analiticos',
      'visualizacion de datos', 'kpi', 'kpis', 'mineria de datos', 'etl de datos',
    ],
    brand_keywords: ['power bi', 'powerbi'],
    weight: 1.0,
  },
  CIBERSEGURIDAD: {
    label: 'Kaspersky & Ciberseguridad',
    primary_keywords: [
      'kaspersky', 'endpoint security', 'antivirus', 'edr',
      'seguridad informatica', 'ciberseguridad',
    ],
    secondary_keywords: [
      'firewall', 'proteccion endpoint', 'seguridad de la informacion',
      'seguridad perimetral', 'deteccion de amenazas', 'soc', 'siem',
      'antispam', 'vulnerabilidades', 'pentesting', 'gestion de amenazas',
    ],
    brand_keywords: ['kaspersky'],
    weight: 1.0,
  },
  BACKUP_CONTINUIDAD: {
    label: 'Veeam Backup & Continuidad TI',
    primary_keywords: [
      'veeam', 'backup', 'respaldo de informacion', 'copias de seguridad',
      'contingencia informatica',
    ],
    secondary_keywords: [
      'recuperacion ante desastres', 'disaster recovery', 'politica de respaldo',
      'almacenamiento de respaldo', 'cinta de respaldo', 'datacenter backup',
      'respaldo y recuperacion',
    ],
    brand_keywords: ['veeam'],
    weight: 1.0,
  },
  MICROSOFT_CLOUD: {
    label: 'Microsoft 365 & Cloud',
    primary_keywords: [
      'microsoft 365', 'office 365', 'm365', 'sharepoint', 'exchange',
      'azure', 'correo institucional',
    ],
    secondary_keywords: [
      'licencias microsoft', 'ofimatica', 'teams', 'onedrive',
      'nube de microsoft', 'migracion de correo', 'directorio activo',
      'active directory', 'licenciamiento microsoft',
    ],
    brand_keywords: ['microsoft 365', 'office 365', 'm365', 'sharepoint', 'azure', 'exchange'],
    weight: 0.95,
  },
  FACTURACION_ELECTRONICA: {
    label: 'Facturación Electrónica SUNAT',
    primary_keywords: [
      'facturacion electronica', 'comprobantes electronicos', 'ose', 'pse',
      'integracion sunat',
    ],
    secondary_keywords: [
      'comprobante de pago electronico', 'facturador sunat', 'boleta electronica',
      'guia de remision electronica', 'factura electronica', 'xml sunat',
      'emision electronica',
    ],
    brand_keywords: ['facturacion electronica', 'facturador sunat'],
    weight: 0.95,
  },
  DESARROLLO_SOFTWARE: {
    label: 'Desarrollo de Software & Web',
    primary_keywords: [
      'desarrollo de software', 'aplicativo web', 'portal web', 'fabrica de software',
      'mantenimiento de software', 'sistema de informacion', 'sistema web',
      'software a medida', 'desarrollo de sistemas',
    ],
    secondary_keywords: [
      'aplicacion movil', 'desarrollo web', 'programacion de software',
      'arquitectura de software', 'desarrollo e implementacion de sistema',
      'servicio de desarrollo', 'sistema informatico', 'plataforma web',
      'modulo informatico', 'api rest', 'interoperabilidad',
    ],
    brand_keywords: ['fabrica de software', 'desarrollo de software'],
    weight: 1.0,
  },
};

export const EXCLUSION_WORDS = [
  'agua potable', 'alcantarillado', 'aire acondicionado', 'vehiculo', 'vehiculos',
  'camioneta', 'camionetas', 'vigilancia privada', 'seguridad fisica', 'toner', 'tóner',
  'fotocopiadora', 'fotocopiadoras', 'sistema electrico', 'sistema eléctrico',
  'licencia de funcionamiento', 'pintado', 'drywall', 'limpieza', 'combustible',
  'gasohol', 'diesel', 'alimentos', 'raciones', 'obra civil', 'mantenimiento de vias',
  'asfalto', 'parque automotor', 'descolmatacion', 'limpieza publica', 'recolector',
  'camion recolector', 'uniformes', 'vigilancia', 'guardiania', 'guardianía',
  'mantenimiento mecanico', 'llantas', 'repuestos de vehiculo', 'refrigerio',
  'residuos solidos', 'maleza', 'fumigacion',
];

export const TECH_IMMUNITY_TERMS = [
  'odoo', 'kaspersky', 'veeam', 'power bi', 'powerbi', 'microsoft 365', 'office 365',
  'm365', 'software', 'sistema de informacion', 'aplicativo web', 'ciberseguridad',
  'antivirus', 'base de datos', 'desarrollo de sistemas',
];

export const REGIONES_PRIORITARIAS = new Set([
  'LAMBAYEQUE', 'CHICLAYO', 'LA LIBERTAD', 'TRUJILLO', 'PIURA',
  'SAN MARTIN', 'CAJAMARCA', 'TUMBES', 'AMAZONAS', 'ANCASH',
]);

export function cleanTextForMatching(text) {
  if (!text) return '';
  const nfkd = String(text).normalize('NFKD');
  const sinTildes = nfkd.replace(/[\u0300-\u036f]/g, '');
  const clean = sinTildes.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  return clean.trim().replace(/\s+/g, ' ');
}

export function extractCubsoCodes(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object') return [];
  const items = rawPayload?.tender?.items;
  if (!Array.isArray(items)) return [];

  const cubsoList = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const cls = item.classification;
    if (cls && typeof cls === 'object') {
      const code = String(cls.id || '').trim();
      const desc = String(cls.description || '').trim();
      const scheme = String(cls.scheme || '').toUpperCase();
      if (code) cubsoList.push({ code, desc, scheme });
    }
    if (Array.isArray(item.additionalClassifications)) {
      for (const ac of item.additionalClassifications) {
        if (ac && typeof ac === 'object') {
          const code = String(ac.id || '').trim();
          const desc = String(ac.description || '').trim();
          if (code) cubsoList.push({ code, desc, scheme: 'ADDITIONAL' });
        }
      }
    }
  }
  return cubsoList;
}

export function isMinorProcurement(monto, tipoProceso = null) {
  if (tipoProceso && String(tipoProceso).trim().toUpperCase() === 'MC') {
    return true;
  }
  if (monto !== null && monto !== undefined && Number(monto) > 0 && Number(monto) <= TOPE_MENOR_CUANTIA_PEN) {
    return true;
  }
  return false;
}

export function scoreTender({
  titulo = '',
  descripcion = '',
  objeto_contratacion = '',
  monto_estimado = 0,
  region = '',
  entidad_nombre = '',
  tipo_proceso = null,
  raw_payload = null,
}) {
  const rawText = `${titulo || ''} ${descripcion || ''} ${entidad_nombre || ''}`;
  const textNorm = cleanTextForMatching(rawText);
  const paddedText = ` ${textNorm} `;

  const isMinor = isMinorProcurement(monto_estimado, tipo_proceso);
  const cubsoCodes = extractCubsoCodes(raw_payload);

  // 1. Filtro de exclusión negativa
  let hasExclusion = false;
  let excludedTermFound = null;
  for (const exc of EXCLUSION_WORDS) {
    const excNorm = cleanTextForMatching(exc);
    if (excNorm && paddedText.includes(` ${excNorm} `)) {
      hasExclusion = true;
      excludedTermFound = exc;
      break;
    }
  }

  let hasTechImmunity = false;
  if (hasExclusion) {
    for (const imm of TECH_IMMUNITY_TERMS) {
      const immNorm = cleanTextForMatching(imm);
      if (immNorm && paddedText.includes(` ${immNorm} `)) {
        hasTechImmunity = true;
        break;
      }
    }
  }

  if (hasExclusion && !hasTechImmunity) {
    return {
      relevance_score: 0,
      primary_tag: 'EXCLUIDO',
      matched_tags: [],
      matched_keywords: [`excluido:${excludedTermFound}`],
      is_minor_contract: isMinor,
      breakdown: {
        motivo: `Descartado por término no TI: '${excludedTermFound}'`,
        cubso_bonus: 0,
        region_bonus: 0,
      },
    };
  }

  // 2. Evaluación por línea de negocio SOAPERU
  const tagScores = {};
  const matchedTags = [];
  const allMatchedKeywords = [];

  for (const [tag, cfg] of Object.entries(SOAPERU_TAXONOMY)) {
    let scoreLine = 0.0;
    const foundKeywordsInLine = [];

    for (const brand of cfg.brand_keywords || []) {
      const bNorm = cleanTextForMatching(brand);
      if (bNorm && paddedText.includes(` ${bNorm} `)) {
        scoreLine += 45.0;
        foundKeywordsInLine.push(brand);
      }
    }

    let primaryMatches = 0;
    for (const kw of cfg.primary_keywords) {
      const kNorm = cleanTextForMatching(kw);
      if (kNorm && paddedText.includes(` ${kNorm} `) && !foundKeywordsInLine.includes(kw)) {
        scoreLine += primaryMatches === 0 && scoreLine === 0.0 ? 30.0 : 10.0;
        primaryMatches += 1;
        foundKeywordsInLine.push(kw);
      }
    }

    for (const kw of cfg.secondary_keywords) {
      const kNorm = cleanTextForMatching(kw);
      if (kNorm && paddedText.includes(` ${kNorm} `) && !foundKeywordsInLine.includes(kw)) {
        scoreLine += scoreLine === 0.0 ? 15.0 : 5.0;
        foundKeywordsInLine.push(kw);
      }
    }

    if (scoreLine > 0) {
      tagScores[tag] = scoreLine * (cfg.weight ?? 1.0);
      matchedTags.push(tag);
      allMatchedKeywords.push(...foundKeywordsInLine);
    }
  }

  // 3. Bonificación CUBSO (8111 = Servicios TI, 4323 = Software)
  let cubsoBonus = 0;
  const cubsoMatches = [];
  for (const item of cubsoCodes) {
    if (item.code.startsWith('8111')) {
      cubsoBonus = Math.max(cubsoBonus, 20);
      cubsoMatches.push(`CUBSO:8111 (${item.code})`);
    } else if (item.code.startsWith('4323')) {
      cubsoBonus = Math.max(cubsoBonus, 20);
      cubsoMatches.push(`CUBSO:4323 (${item.code})`);
    }
  }
  if (cubsoMatches.length) {
    allMatchedKeywords.push(...cubsoMatches);
  }

  // 4. Bonificación regional (Lambayeque / Norte del Perú)
  let regionBonus = 0;
  const regCandidate = cleanTextForMatching(`${region || ''} ${entidad_nombre || ''}`).toUpperCase();
  for (const reg of REGIONES_PRIORITARIAS) {
    if (regCandidate.includes(reg)) {
      regionBonus = 5;
      break;
    }
  }

  // 5. Bonificación por Servicios y Menor Cuantía
  const serviciosBonus = String(objeto_contratacion || '').trim().toUpperCase() === 'SERVICIOS' ? 5 : 0;
  const menorBonus = isMinor ? 10 : 0;

  if (Object.keys(tagScores).length === 0 && cubsoBonus === 0) {
    return {
      relevance_score: 0,
      primary_tag: 'OTROS',
      matched_tags: [],
      matched_keywords: [],
      is_minor_contract: isMinor,
      breakdown: {
        motivo: 'Sin términos afines a las 7 líneas de negocio de SOAPERU ni CUBSO TI.',
        cubso_bonus: 0,
        region_bonus: regionBonus,
      },
    };
  }

  let bestTag = 'OTROS';
  let bestScore = 0.0;
  const entries = Object.entries(tagScores);
  if (entries.length > 0) {
    entries.sort((a, b) => b[1] - a[1]);
    bestTag = entries[0][0];
    bestScore = entries[0][1];
  } else if (cubsoBonus > 0) {
    bestTag = 'DESARROLLO_SOFTWARE';
    bestScore = 15.0;
  }

  const totalScore = bestScore + cubsoBonus + regionBonus + serviciosBonus + menorBonus;
  const relevanceScore = Math.min(100, Math.max(0, Math.round(totalScore)));
  const dedupKeywords = [...new Set(allMatchedKeywords)];

  return {
    relevance_score: relevanceScore,
    primary_tag: bestTag,
    matched_tags: matchedTags,
    matched_keywords: dedupKeywords,
    is_minor_contract: isMinor,
    breakdown: {
      base_tag_score: Math.round(bestScore * 10) / 10,
      cubso_bonus: cubsoBonus,
      region_bonus: regionBonus,
      servicios_bonus: serviciosBonus,
      menor_bonus: menorBonus,
      tag_breakdown: Object.fromEntries(
        Object.entries(tagScores).map(([k, v]) => [k, Math.round(v * 10) / 10]),
      ),
    },
  };
}
