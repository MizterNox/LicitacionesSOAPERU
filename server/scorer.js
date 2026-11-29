/**
 * Motor de Clasificación y Scoring de Oportunidades para SOAPERU S.R.L.
 * (Chiclayo, Lambayeque, Perú - Proveedor de TI en el RNP)
 *
 * Portado desde backend/src/services/soaperu_scorer.py para ejecución nativa en Node.js.
 */

import {uitInfo,procurementFacts} from '../shared/procurement.js';
export const TOPE_MENOR_CUANTIA_PEN = uitInfo().limit;
export const SCORING_VERSION=2;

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
  'residuos solidos', 'maleza', 'fumigacion', 'riego', 'irrigacion', 'supervision de obra', 'supervision de la obra', 'obras civiles', 'canal de regadio',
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
          if (code) cubsoList.push({ code, desc, scheme: String(ac.scheme||'').toUpperCase() });
        }
      }
    }
  }
  return cubsoList;
}

export function isMinorProcurement(monto, tipoProceso = null, year = new Date().getFullYear()) {
  return procurementFacts(monto,tipoProceso,String(year)+'-01-01').is_minor_contract;
}

const STRONG_TECH=[...TECH_IMMUNITY_TERMS,'erp','business intelligence','inteligencia de negocios',
  'tableros de control','dashboard','analitica de datos','firewall','seguridad informatica','siem',
  'microsoft','sharepoint','azure','correo institucional','facturacion electronica','integracion sunat',
  'portal web','aplicacion movil','desarrollo web','programacion de software','sistema informatico',
  'plataforma web','api rest','computadora','computadoras','servidores informaticos','equipos informaticos',
  'laptop','laptops','hardware','centro de datos'];
const matches=(text,terms)=>[...new Set(terms.filter(term=>(' '+text+' ').includes(' '+cleanTextForMatching(term)+' ')))];
function unitsFor(input) {
  const units=[{source:'descripcion',text:cleanTextForMatching(`${input.titulo||''} ${input.descripcion||''}`)}];
  const items=Array.isArray(input.raw_payload?.tender?.items)?input.raw_payload.tender.items:(input.items||[]);
  for(const [index,item] of items.entries()) {
    const classifications=[item.classification,...(Array.isArray(item.additionalClassifications)?item.additionalClassifications:[])].filter(Boolean);
    units.push({source:'item:'+String(item.id??index),text:cleanTextForMatching([item.description||item.descripcion||'',...classifications.map(c=>c.description||'')].join(' '))});
  }
  return units;
}
export function scoreTender(input={}) {
  const {objeto_contratacion='',monto_estimado=null,region='',tipo_proceso=null,fecha_publicacion=null}=input;
  const facts=procurementFacts(monto_estimado,tipo_proceso,fecha_publicacion);
  const units=unitsFor(input).map(unit=>({...unit,tech:matches(unit.text,STRONG_TECH),negative:matches(unit.text,EXCLUSION_WORDS)}));
  const hasTech=units.some(unit=>unit.tech.length);
  const negativeOnly=units.some(unit=>unit.negative.length&&!unit.tech.length);
  const hasNegative=units.some(unit=>unit.negative.length);
  const classification=hasTech?(negativeOnly?'POR_REVISAR':'TI'):(hasNegative?'NO_TI':'POR_REVISAR');
  const evidence=units.flatMap(unit=>[...unit.tech.map(term=>({source:unit.source,kind:'TI',term})),...unit.negative.map(term=>({source:unit.source,kind:'NO_TI',term}))]).slice(0,40);
  const cubsoCodes=extractCubsoCodes(input.raw_payload);
  const cubsoEvidence=cubsoCodes.filter(c=>['CUBSO','UNSPSC'].includes(c.scheme)&&/^4323\d{4,}$/.test(c.code));
  for(const item of cubsoEvidence.slice(0,10))evidence.push({source:'clasificacion:'+item.scheme,kind:'INDICIO_TI',term:item.code});
  const reason=classification==='TI'?'Evidencia tecnológica en el objeto o en los ítems.':classification==='NO_TI'?'Evidencia de un objeto ajeno a TI, sin contexto tecnológico explícito.':hasTech?'Hay evidencia tecnológica y no tecnológica en partes distintas; requiere revisión.':'La evidencia disponible no permite confirmar TI ni No TI.';
  const common={...facts,classification_ti:classification,classification_reasons:[reason],classification_evidence:evidence,scoring_version:SCORING_VERSION};
  if(classification!=='TI')return {...common,relevance_score:0,match_score:0,primary_tag:classification==='NO_TI'?'EXCLUIDO':'OTROS',matched_tags:[],matched_keywords:[],breakdown:{motivo:reason}};
  const text=units.map(unit=>unit.text).join(' '),tagScores={},keywords=[];
  for(const [tag,cfg] of Object.entries(SOAPERU_TAXONOMY)) {
    let score=0;const found=new Set();
    for(const brand of matches(text,cfg.brand_keywords||[])){score+=45;found.add(brand);}
    let primary=0;
    for(const term of matches(text,cfg.primary_keywords))if(!found.has(term)){score+=primary===0&&score===0?30:10;primary++;found.add(term);}
    for(const term of matches(text,cfg.secondary_keywords))if(!found.has(term)){score+=score===0?15:5;found.add(term);}
    if(score){tagScores[tag]=score*(cfg.weight??1);keywords.push(...found);}
  }
  const best=Object.entries(tagScores).sort((a,b)=>b[1]-a[1])[0]||['TI_GENERAL',30];
  const cubsoBonus=cubsoEvidence.length?20:0;
  const regionNorm=cleanTextForMatching(region).toUpperCase();
  const regionBonus=[...REGIONES_PRIORITARIAS].some(r=>regionNorm===r)?5:0;
  const serviciosBonus=objeto_contratacion==='Servicios'?5:0,menorBonus=facts.is_minor_contract?10:0;
  const score=Math.min(100,Math.max(0,Math.round(Math.max(30,best[1])+cubsoBonus+regionBonus+serviciosBonus+menorBonus)));
  return {...common,relevance_score:score,match_score:score,primary_tag:best[0],matched_tags:Object.keys(tagScores),
    matched_keywords:[...new Set([...keywords,...units.flatMap(unit=>unit.tech),...cubsoEvidence.map(c=>'CUBSO:'+c.code)])],
    breakdown:{base_tag_score:best[1],cubso_bonus:cubsoBonus,region_bonus:regionBonus,servicios_bonus:serviciosBonus,menor_bonus:menorBonus,tag_breakdown:tagScores}};
}
export function assessTender(tender) {
  const scored=scoreTender({titulo:tender.raw_payload?.tender?.title||tender.codigo_seace,
    descripcion:tender.objeto||tender.descripcion_limpia,objeto_contratacion:tender.tipo_objeto,
    monto_estimado:tender.valor_estimado,region:tender.region,tipo_proceso:tender.tipo_proceso,
    fecha_publicacion:tender.fecha_publicacion,raw_payload:tender.raw_payload,items:tender.items});
  Object.assign(tender,scored,{rubro:scored.classification_ti==='TI'?'Tecnología y Software':'Otros',rubro_confianza:null,ia_estado:'SCORING_REGLAS',
    palabras_clave:scored.matched_keywords,motivos_ia:[...scored.classification_reasons,'Afinidad TI calculada por reglas de 0 a 100; no es una probabilidad ni IA generativa.']});
  return tender;
}
