/**
 * Datos semilla realistas de convocatorias SEACE / OECE (Perú) para ejecución autónoma.
 * Las fechas se calculan relativas al día actual para que los plazos (48h, 7d, 30d)
 * y las series temporales mensuales de analítica funcionen de forma determinista.
 */

import { scoreTender } from './scorer.js';

function dateOffset(daysFromToday) {
  const d = new Date();
  d.setHours(9, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildSeedRecord(spec) {
  const fechaPub = dateOffset(spec.pubOffsetDays);
  const fechaLimite = dateOffset(spec.deadlineOffsetDays);
  const rawPayload = {
    ocid: spec.ocid,
    id: `${spec.ocid}-release-1`,
    date: `${fechaPub}T09:00:00Z`,
    tag: ['tender'],
    buyer: {
      id: `PE-RUC-${spec.entidad_ruc}`,
      name: spec.entidad,
    },
    parties: [
      {
        id: `PE-RUC-${spec.entidad_ruc}`,
        name: spec.entidad,
        roles: ['buyer', 'procuringEntity'],
        address: {
          region: spec.region,
          countryName: 'Perú',
        },
      },
    ],
    tender: {
      id: spec.id_proceso,
      title: spec.codigo_seace,
      description: spec.descripcion_original || spec.objeto,
      status: spec.estado === 'Vigente' ? 'active' : 'complete',
      procurementMethodDetails: spec.tipo_proceso,
      mainProcurementCategory:
        spec.tipo_objeto === 'Bienes' ? 'goods' : spec.tipo_objeto === 'Obras' ? 'works' : 'services',
      value: {
        amount: spec.valor_estimado,
        currency: 'PEN',
      },
      tenderPeriod: {
        startDate: `${fechaPub}T08:00:00Z`,
        endDate: `${fechaLimite}T17:00:00Z`,
      },
      items: spec.items.map((it, idx) => ({
        id: String(idx + 1),
        description: it.descripcion,
        quantity: it.cantidad,
        unit: { name: it.unidad },
        classification: {
          scheme: 'CUBSO',
          id: it.codigo_cubso,
          description: it.descripcion,
        },
      })),
      documents: spec.documentos.map((doc, idx) => ({
        id: `doc-${idx + 1}`,
        title: doc.nombre,
        format: doc.formato || 'application/pdf',
        url: doc.url,
        datePublished: fechaPub,
      })),
    },
  };

  const scored = scoreTender({
    titulo: spec.codigo_seace,
    descripcion: spec.objeto,
    objeto_contratacion: spec.tipo_objeto,
    monto_estimado: spec.valor_estimado,
    region: spec.region,
    entidad_nombre: spec.entidad,
    tipo_proceso: spec.tipo_proceso,
    raw_payload: rawPayload,
  });

  const motivosIa = [
    `Proceso de ${spec.tipo_objeto} registrado en SEACE`,
    `Entidad compradora: ${spec.entidad}`,
    `Monto estimado de S/ ${spec.valor_estimado.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  ];
  if (scored.primary_tag && !['OTROS', 'EXCLUIDO'].includes(scored.primary_tag)) {
    motivosIa.unshift(`Oportunidad SOAPERU: ${scored.primary_tag} (${scored.relevance_score} pts)`);
  }
  if (scored.matched_keywords.length > 0) {
    motivosIa.push(`Keywords SOAPERU: ${scored.matched_keywords.slice(0, 3).join(', ')}`);
  }
  if (scored.is_minor_contract) {
    motivosIa.splice(scored.primary_tag !== 'OTROS' ? 1 : 0, 0, 'Contratación Menor (≤ 8 UIT / Menor Cuantía)');
  }
  if (spec.rubro) {
    motivosIa.push(`Rubro identificado por IA: ${spec.rubro}`);
  }

  const matchScore =
    scored.relevance_score > 0
      ? scored.relevance_score
      : Math.min(100, Math.max(40, 70 + Math.round((spec.rubro_confianza || 0.85) * 15) + 10));

  return {
    id: spec.ocid,
    ocid: spec.ocid,
    id_proceso: spec.id_proceso,
    codigo_seace: spec.codigo_seace,
    entidad: spec.entidad,
    entidad_ruc: spec.entidad_ruc,
    objeto: spec.objeto,
    descripcion_limpia: spec.objeto,
    descripcion_original: spec.descripcion_original || spec.objeto.toUpperCase(),
    rubro: spec.rubro,
    rubro_confianza: spec.rubro_confianza ?? 0.92,
    palabras_clave: spec.palabras_clave || scored.matched_keywords.slice(0, 5),
    ia_estado: 'COMPLETADO',
    tipo_objeto: spec.tipo_objeto,
    estado: spec.estado,
    fecha_publicacion: fechaPub,
    fecha_limite: fechaLimite,
    valor_estimado: spec.valor_estimado,
    moneda: 'PEN',
    region: spec.region,
    modalidad: spec.tipo_proceso,
    tipo_proceso: spec.tipo_proceso,
    es_menor_cuantia: scored.is_minor_contract,
    cui: spec.cui || spec.id_proceso,
    match_score: matchScore,
    relevance_score: scored.relevance_score,
    primary_tag: scored.primary_tag,
    matched_tags: scored.matched_tags,
    matched_keywords: scored.matched_keywords,
    is_minor_contract: scored.is_minor_contract,
    fase_actual: spec.estado === 'Vigente' ? 2 : 4,
    hitos: [
      { nombre: 'Convocatoria publicada', fecha: fechaPub },
      { nombre: 'Formulación de consultas', fecha: fechaPub },
      { nombre: 'Presentación de ofertas', fecha: fechaLimite },
      { nombre: 'Apertura de ofertas', fecha: fechaLimite },
    ],
    documentos: spec.documentos.map((d, i) => ({
      id: `doc-${i + 1}`,
      nombre: d.nombre,
      formato: d.formato || 'PDF',
      actualizado: fechaPub,
      url: d.url,
    })),
    items: spec.items.map((it, i) => ({
      id: String(i + 1),
      codigo_cubso: it.codigo_cubso,
      descripcion: it.descripcion,
      cantidad: it.cantidad,
      unidad: it.unidad,
      estado: 'Activo',
    })),
    motivos_ia: motivosIa,
    raw_payload: rawPayload,
  };
}

const SEACE_PORTAL = 'https://prodapp2.seace.gob.pe/seacebus-uiwd-pub/buscadorConvocatorias/buscadorConvocatorias.xhtml';

export function createSeedTenders() {
  const specs = [
    {
      ocid: 'ocds-dgv273-seacev3-2026-88101',
      id_proceso: 'MC-SM-104-2026-MPCH-1',
      codigo_seace: 'MC-SM-104-2026-MPCH-1',
      entidad: 'MUNICIPALIDAD PROVINCIAL DE CHICLAYO',
      entidad_ruc: '20141784901',
      objeto: 'Servicio de implementación de Odoo ERP y módulos de gestión logística y administrativa con automatización de procesos',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.98,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 38500.0,
      region: 'Lambayeque',
      cui: '2548901',
      pubOffsetDays: -2,
      deadlineOffsetDays: 1,
      palabras_clave: ['odoo', 'erp', 'automatizacion', 'logistica', 'lambayeque'],
      items: [
        { codigo_cubso: '8111150800341012', descripcion: 'Implementación y personalización de sistema ERP Odoo', cantidad: 1, unidad: 'SERVICIO' },
        { codigo_cubso: '8111220100120411', descripcion: 'Capacitación funcional y soporte post-implementación', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Términos de Referencia - Implementación Odoo ERP.pdf', formato: 'PDF', url: SEACE_PORTAL },
        { nombre: 'Formato de Cotización Electrónica.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88102',
      id_proceso: 'MC-SM-219-2026-GRLAMB-1',
      codigo_seace: 'MC-SM-219-2026-GRLAMB-1',
      entidad: 'GOBIERNO REGIONAL DE LAMBAYEQUE',
      entidad_ruc: '20479569780',
      objeto: 'Adquisición de licencias Kaspersky Endpoint Security y servicio de ciberseguridad perimetral para sedes regionales',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.97,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 34200.0,
      region: 'Lambayeque',
      cui: '2549112',
      pubOffsetDays: -1,
      deadlineOffsetDays: 2,
      palabras_clave: ['kaspersky', 'endpoint security', 'ciberseguridad', 'antivirus'],
      items: [
        { codigo_cubso: '4323320500390110', descripcion: 'Suscripción anual Kaspersky Endpoint Security for Business (250 nodos)', cantidad: 250, unidad: 'LICENCIA' },
        { codigo_cubso: '8111180500112203', descripcion: 'Servicio de despliegue, hardening y consola EDR', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Especificaciones Técnicas Kaspersky EDR.pdf', formato: 'PDF', url: SEACE_PORTAL },
        { nombre: 'Bases Administrativas Menor Cuantía.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88103',
      id_proceso: 'MC-SM-078-2026-UNPRG-1',
      codigo_seace: 'MC-SM-078-2026-UNPRG-1',
      entidad: 'UNIVERSIDAD NACIONAL PEDRO RUIZ GALLO',
      entidad_ruc: '20172357828',
      objeto: 'Servicio de consultoría en Power BI y analítica de datos para tableros de control de ejecución presupuestal y KPIs académicos',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.96,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 29800.0,
      region: 'Lambayeque',
      cui: '2549304',
      pubOffsetDays: -3,
      deadlineOffsetDays: 4,
      palabras_clave: ['power bi', 'analitica de datos', 'dashboard', 'kpis'],
      items: [
        { codigo_cubso: '8111151100231044', descripcion: 'Diseño de modelo tabular y tableros de control en Microsoft Power BI', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'TDR Tableros Power BI UNPRG.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88104',
      id_proceso: 'AS-SM-015-2026-EPSEL-1',
      codigo_seace: 'AS-SM-015-2026-EPSEL-1',
      entidad: 'ENTIDAD PRESTADORA DE SERVICIOS DE SANEAMIENTO DE LAMBAYEQUE - EPSEL S.A.',
      entidad_ruc: '20103448591',
      objeto: 'Servicio de implementación de Veeam Backup y recuperación ante desastres para servidores críticos y respaldo de información',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.95,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'AS',
      valor_estimado: 68400.0,
      region: 'Lambayeque',
      cui: '2549520',
      pubOffsetDays: -4,
      deadlineOffsetDays: 6,
      palabras_clave: ['veeam', 'backup', 'disaster recovery', 'respaldo'],
      items: [
        { codigo_cubso: '4323340500319001', descripcion: 'Licenciamiento Veeam Backup & Replication Enterprise Plus', cantidad: 8, unidad: 'SOCKET' },
        { codigo_cubso: '8111181200421009', descripcion: 'Implementación de políticas de respaldo y contingencia informática', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Bases Integradas AS-SM-015-2026-EPSEL.pdf', formato: 'PDF', url: SEACE_PORTAL },
        { nombre: 'Anexo Técnico Arquitectura Datacenter.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88105',
      id_proceso: 'MC-SM-312-2026-GRPIU-1',
      codigo_seace: 'MC-SM-312-2026-GRPIU-1',
      entidad: 'GOBIERNO REGIONAL DE PIURA',
      entidad_ruc: '20484004421',
      objeto: 'Renovación de licencias Microsoft 365 y migración de correo institucional a Exchange Online y SharePoint',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.96,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 41000.0,
      region: 'Piura',
      cui: '2549710',
      pubOffsetDays: -1,
      deadlineOffsetDays: 1,
      palabras_clave: ['microsoft 365', 'exchange', 'sharepoint', 'correo institucional'],
      items: [
        { codigo_cubso: '4323151300381220', descripcion: 'Suscripción Microsoft 365 Business Standard anual', cantidad: 120, unidad: 'LICENCIA' },
        { codigo_cubso: '8111210100192831', descripcion: 'Migración de buzones institucionales y capacitación Teams', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Términos de Referencia Microsoft 365 Piura.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88106',
      id_proceso: 'MC-SM-091-2026-SATT-1',
      codigo_seace: 'MC-SM-091-2026-SATT-1',
      entidad: 'SERVICIO DE ADMINISTRACION TRIBUTARIA DE TRUJILLO - SATT',
      entidad_ruc: '20440066840',
      objeto: 'Servicio de facturación electrónica e integración SUNAT con emisión de comprobantes electrónicos vía OSE/PSE',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.94,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 32600.0,
      region: 'La Libertad',
      cui: '2549880',
      pubOffsetDays: -5,
      deadlineOffsetDays: 5,
      palabras_clave: ['facturacion electronica', 'sunat', 'ose', 'comprobantes electronicos'],
      items: [
        { codigo_cubso: '8111150800289100', descripcion: 'Integración de facturación electrónica XML SUNAT y pasarela OSE', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'TDR Integración Facturación Electrónica SATT.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88107',
      id_proceso: 'CP-SM-008-2026-MINSA-1',
      codigo_seace: 'CP-SM-008-2026-MINSA-1',
      entidad: 'MINISTERIO DE SALUD - SEDE CENTRAL',
      entidad_ruc: '20131373237',
      objeto: 'Servicio de desarrollo de software y fábrica de software para plataforma web de interoperabilidad clínica y API REST',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.97,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'CP',
      valor_estimado: 485000.0,
      region: 'Lima',
      cui: '2550012',
      pubOffsetDays: -6,
      deadlineOffsetDays: 14,
      palabras_clave: ['desarrollo de software', 'fabrica de software', 'plataforma web', 'api rest'],
      items: [
        { codigo_cubso: '8111150800112000', descripcion: 'Célula ágil de desarrollo de software a medida (6 meses)', cantidad: 1, unidad: 'SERVICIO' },
        { codigo_cubso: '8111150300334100', descripcion: 'Arquitectura de interoperabilidad y pruebas automatizadas', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Bases Concurso Público CP-008-2026-MINSA.pdf', formato: 'PDF', url: SEACE_PORTAL },
        { nombre: 'Especificación de Arquitectura API REST.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88108',
      id_proceso: 'AS-SM-042-2026-MPC-1',
      codigo_seace: 'AS-SM-042-2026-MPC-1',
      entidad: 'MUNICIPALIDAD PROVINCIAL DE CAJAMARCA',
      entidad_ruc: '20143623042',
      objeto: 'Servicio de desarrollo de aplicativo web y portal web de trámites ciudadanos con módulo de gestión documental',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.93,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'AS',
      valor_estimado: 118500.0,
      region: 'Cajamarca',
      cui: '2550199',
      pubOffsetDays: -3,
      deadlineOffsetDays: 9,
      palabras_clave: ['aplicativo web', 'portal web', 'gestion documental'],
      items: [
        { codigo_cubso: '8111210300291005', descripcion: 'Desarrollo de portal web ciudadano y mesa de partes digital', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Bases Adjudicación Simplificada MPC.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88109',
      id_proceso: 'MC-SM-165-2026-SUNARP-1',
      codigo_seace: 'MC-SM-165-2026-SUNARP-1',
      entidad: 'SUPERINTENDENCIA NACIONAL DE LOS REGISTROS PUBLICOS - ZONA REGISTRAL II CHICLAYO',
      entidad_ruc: '20314210396',
      objeto: 'Servicio de auditoría de ciberseguridad, pentesting y evaluación de vulnerabilidades en sistemas de información registrales',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.95,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 39600.0,
      region: 'Lambayeque',
      cui: '2550311',
      pubOffsetDays: 0,
      deadlineOffsetDays: 2,
      palabras_clave: ['ciberseguridad', 'pentesting', 'vulnerabilidades', 'chiclayo'],
      items: [
        { codigo_cubso: '8111180500394012', descripcion: 'Pruebas de penetración (pentesting) y gestión de amenazas', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'TDR Auditoría de Ciberseguridad Zona II.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88110',
      id_proceso: 'AS-SM-089-2026-ESSALUD-1',
      codigo_seace: 'AS-SM-089-2026-ESSALUD-1',
      entidad: 'SEGURO SOCIAL DE SALUD - RED PRESTACIONAL LAMBAYEQUE',
      entidad_ruc: '20131257750',
      objeto: 'Servicio de soporte y mantenimiento de software administrativo y tableros Power BI para gestión hospitalaria',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.91,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'AS',
      valor_estimado: 92000.0,
      region: 'Lambayeque',
      cui: '2550445',
      pubOffsetDays: -18,
      deadlineOffsetDays: 11,
      palabras_clave: ['power bi', 'mantenimiento de software', 'tableros', 'essalud'],
      items: [
        { codigo_cubso: '8111220100334455', descripcion: 'Mantenimiento evolutivo de software y reportes analíticos Power BI', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Bases EsSalud Red Lambayeque.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88111',
      id_proceso: 'MC-SM-044-2026-UNT-1',
      codigo_seace: 'MC-SM-044-2026-UNT-1',
      entidad: 'UNIVERSIDAD NACIONAL DE TRUJILLO',
      entidad_ruc: '20172557628',
      objeto: 'Servicio de configuración de copias de seguridad automatizadas y política de respaldo en nube Azure para repositorios académicos',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.90,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 27400.0,
      region: 'La Libertad',
      cui: '2550518',
      pubOffsetDays: -25,
      deadlineOffsetDays: 3,
      palabras_clave: ['copias de seguridad', 'azure', 'respaldo', 'trujillo'],
      items: [
        { codigo_cubso: '8111181200102938', descripcion: 'Configuración de respaldo automatizado en Microsoft Azure', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'TDR Respaldo Cloud UNT.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88112',
      id_proceso: 'LP-SM-003-2026-MEF-1',
      codigo_seace: 'LP-SM-003-2026-MEF-1',
      entidad: 'MINISTERIO DE ECONOMIA Y FINANZAS',
      entidad_ruc: '20131370645',
      objeto: 'Adquisición de servidores hiperconvergentes y equipamiento de centro de datos para respaldo y continuidad operativa',
      rubro: 'Equipamiento y Mobiliario',
      rubro_confianza: 0.89,
      tipo_objeto: 'Bienes',
      estado: 'Vigente',
      tipo_proceso: 'LP',
      valor_estimado: 640000.0,
      region: 'Lima',
      cui: '2550680',
      pubOffsetDays: -34,
      deadlineOffsetDays: 18,
      palabras_clave: ['servidores', 'datacenter', 'respaldo', 'equipamiento'],
      items: [
        { codigo_cubso: '4321150100231100', descripcion: 'Servidor Rack 2U de alta disponibilidad', cantidad: 6, unidad: 'UNIDAD' },
      ],
      documentos: [
        { nombre: 'Bases Licitación Pública MEF.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88113',
      id_proceso: 'MC-SM-129-2026-DIRESA-1',
      codigo_seace: 'MC-SM-129-2026-DIRESA-1',
      entidad: 'DIRECCION REGIONAL DE SALUD TUMBES',
      entidad_ruc: '20195826101',
      objeto: 'Servicio de implementación de módulo de facturación electrónica y boleta electrónica integrada con SUNAT para hospitales',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.92,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 24900.0,
      region: 'Tumbes',
      cui: '2550790',
      pubOffsetDays: -45,
      deadlineOffsetDays: 5,
      palabras_clave: ['facturacion electronica', 'boleta electronica', 'sunat'],
      items: [
        { codigo_cubso: '8111150800541200', descripcion: 'Módulo de emisión electrónica de comprobantes de pago', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'TDR Facturador Electrónico DIRESA Tumbes.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88114',
      id_proceso: 'AS-SM-051-2026-GRA-1',
      codigo_seace: 'AS-SM-051-2026-GRA-1',
      entidad: 'GOBIERNO REGIONAL DE AREQUIPA',
      entidad_ruc: '20498390570',
      objeto: 'Consultoría especializada para transformación digital y diseño de arquitectura de datos institucional',
      rubro: 'Consultoría y Asesoría',
      rubro_confianza: 0.88,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'AS',
      valor_estimado: 156000.0,
      region: 'Arequipa',
      cui: '2550912',
      pubOffsetDays: -62,
      deadlineOffsetDays: 12,
      palabras_clave: ['consultoria', 'arquitectura de software', 'analisis de datos'],
      items: [
        { codigo_cubso: '8111151100450112', descripcion: 'Servicio de consultoría en arquitectura de software y gobierno de datos', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Bases Consultoría Transformación Digital GRA.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88115',
      id_proceso: 'LP-SM-019-2026-MTC-1',
      codigo_seace: 'LP-SM-019-2026-MTC-1',
      entidad: 'PROVIAS NACIONAL - MTC',
      entidad_ruc: '20503503639',
      objeto: 'Mejoramiento de vías departamentales y obra civil de pavimentación con asfalto tramo norte',
      rubro: 'Construcción e Infraestructura',
      rubro_confianza: 0.96,
      tipo_objeto: 'Obras',
      estado: 'Vigente',
      tipo_proceso: 'LP',
      valor_estimado: 1450000.0,
      region: 'Cajamarca',
      cui: '2551020',
      pubOffsetDays: -78,
      deadlineOffsetDays: 21,
      palabras_clave: ['obra civil', 'asfalto', 'infraestructura'],
      items: [
        { codigo_cubso: '7214100100110022', descripcion: 'Ejecución de obra civil vial con carpeta asfáltica', cantidad: 1, unidad: 'OBRA' },
      ],
      documentos: [
        { nombre: 'Expediente Técnico Obra Vial.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88116',
      id_proceso: 'MC-SM-201-2026-MDE-1',
      codigo_seace: 'MC-SM-201-2026-MDE-1',
      entidad: 'MUNICIPALIDAD DISTRITAL DE JOSE LEONARDO ORTIZ',
      entidad_ruc: '20141784570',
      objeto: 'Servicio de limpieza pública y mantenimiento de áreas verdes con fumigación en parques distritales',
      rubro: 'Mantenimiento y Limpieza',
      rubro_confianza: 0.95,
      tipo_objeto: 'Servicios',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 36000.0,
      region: 'Lambayeque',
      cui: '2551105',
      pubOffsetDays: -95,
      deadlineOffsetDays: 4,
      palabras_clave: ['limpieza', 'fumigacion'],
      items: [
        { codigo_cubso: '7612150100231100', descripcion: 'Servicio integral de limpieza pública y desinfección', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'TDR Servicio de Limpieza Distrital.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88117',
      id_proceso: 'AS-SM-011-2026-MINEDU-1',
      codigo_seace: 'AS-SM-011-2026-MINEDU-1',
      entidad: 'MINISTERIO DE EDUCACION - UE 026',
      entidad_ruc: '20131370998',
      objeto: 'Servicio de capacitación especializada en Microsoft 365, Power BI y ciberseguridad para especialistas regionales',
      rubro: 'Educación y Capacitación',
      rubro_confianza: 0.91,
      tipo_objeto: 'Servicios',
      estado: 'Finalizado',
      tipo_proceso: 'AS',
      valor_estimado: 74500.0,
      region: 'Lima',
      cui: '2551290',
      pubOffsetDays: -120,
      deadlineOffsetDays: -90,
      palabras_clave: ['microsoft 365', 'power bi', 'ciberseguridad', 'capacitacion'],
      items: [
        { codigo_cubso: '8610170500112200', descripcion: 'Programa de capacitación corporativa en herramientas Microsoft y BI', cantidad: 1, unidad: 'SERVICIO' },
      ],
      documentos: [
        { nombre: 'Acta de Buena Pro AS-011-2026.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
    {
      ocid: 'ocds-dgv273-seacev3-2026-88118',
      id_proceso: 'MC-SM-064-2026-HRL-1',
      codigo_seace: 'MC-SM-064-2026-HRL-1',
      entidad: 'HOSPITAL REGIONAL DE LAMBAYEQUE',
      entidad_ruc: '20487777901',
      objeto: 'Adquisición de licencias Microsoft Office 365 y suscripción de antivirus corporativo para estaciones médicas',
      rubro: 'Tecnología y Software',
      rubro_confianza: 0.94,
      tipo_objeto: 'Bienes',
      estado: 'Vigente',
      tipo_proceso: 'MC',
      valor_estimado: 39900.0,
      region: 'Lambayeque',
      cui: '2551340',
      pubOffsetDays: -15,
      deadlineOffsetDays: 2,
      palabras_clave: ['office 365', 'antivirus', 'licencias microsoft'],
      items: [
        { codigo_cubso: '4323151300410022', descripcion: 'Licencias Office 365 Gobierno / Empresa', cantidad: 90, unidad: 'LICENCIA' },
      ],
      documentos: [
        { nombre: 'Especificaciones Técnicas Hospital Regional Lambayeque.pdf', formato: 'PDF', url: SEACE_PORTAL },
      ],
    },
  ];

  return specs.map(buildSeedRecord);
}
