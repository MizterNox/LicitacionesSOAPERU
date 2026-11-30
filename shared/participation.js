import {procurementFacts} from './procurement.js';
import {canHaveUpcomingClose,closingTime} from './schedule.js';
export const OFFICIAL_ACCESS='https://www.gob.pe/7506';
export const MINOR_ACCESS='https://www.gob.pe/70088';
export const SELECTION_ACCESS='https://www.gob.pe/8205';
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
export function participationFor(tender,now=new Date()) {
  const method=tender.raw_payload?.tender?.procurementMethodDetails||tender.tipo_proceso||tender.modalidad||'';
  const facts=procurementFacts(tender.valor_estimado,method,tender.fecha_publicacion);
  const selection=/^(?:LP(?:-ABR)?|CP(?:-ABR)?|AS|SIE|MS)$/.test(normalize(method))||/^(?:LICITACION PUBLICA|CONCURSO PUBLICO|ADJUDICACION SIMPLIFICADA|SUBASTA INVERSA ELECTRONICA|ADJUDICACION DE MENOR CUANTIA)(?:\b|$)/.test(normalize(method));
  const kind=facts.is_minor_contract?'minor':selection?'selection':'unconfirmed';
  const label=kind==='minor'?'Contrato menor confirmado por la modalidad':kind==='selection'?'Procedimiento de selección identificado':'Canal de participación por verificar';
  const url=kind==='minor'?MINOR_ACCESS:kind==='selection'?SELECTION_ACCESS:OFFICIAL_ACCESS;
  const offer=closingTime(tender,'ofertas'),consultation=closingTime(tender,'consultas');
  let next='Confirma el canal y el cronograma con la entidad antes de preparar tu propuesta.';
  if(!canHaveUpcomingClose(tender))next='El estado guardado informa que el proceso terminó o no continúa abierto. Revisa los resultados y el estado actualizado en el canal oficial.';
  else if(Number.isFinite(offer)&&offer<now.getTime())next='El cierre de ofertas registrado ya pasó. Comprueba si existe una modificación del cronograma antes de intentar participar.';
  else if(Number.isFinite(consultation)&&consultation>=now.getTime())next='Revisa los requisitos y el periodo de consultas; formula tus dudas en el canal oficial si esa etapa está habilitada.';
  else if(Number.isFinite(offer)&&offer>=now.getTime())next='Revisa el cronograma oficial y los requisitos antes de preparar tu oferta o cotización.';
  const steps=kind==='minor'?[
    'Identifica el requerimiento y confirma con la entidad el canal habilitado para recibir cotizaciones.',
    'Revisa el cronograma, los términos de referencia y los documentos exigidos.',
    'Si corresponde, formula consultas mediante el canal indicado.',
    'Prepara y registra la cotización y sus anexos dentro del plazo; conserva la constancia.',
    'Revisa las comunicaciones, subsanaciones y resultados publicados por la entidad.',
  ]:kind==='selection'?[
    'Busca el procedimiento por nomenclatura y entidad en el acceso oficial para proveedores.',
    'Revisa el cronograma y registra tu participación cuando corresponda. Inscribirte no equivale a presentar una oferta.',
    'Formula consultas u observaciones si corresponde; revisa las respuestas y las bases integradas.',
    'Prepara y presenta la oferta con sus anexos en el periodo habilitado; conserva la constancia.',
    'Revisa evaluación, subsanaciones, adjudicación y actuaciones posteriores.',
  ]:[
    'Identifica el régimen y las instrucciones de participación en los documentos oficiales.',
    'Confirma con la entidad el canal y el cronograma aplicables a este proceso.',
    'Revisa los requisitos y el acceso correspondiente antes de enviar una propuesta.',
  ];
  return {kind,label,method:method||'Modalidad no informada',url,next,steps,offer_deadline_confirmed:Number.isFinite(offer),
    access_note:'Abre la guía y los accesos oficiales; no la ficha individual del proceso.',
    requirements:kind==='minor'?'Consulta los requisitos de acceso del módulo y las excepciones indicadas en la guía oficial de contratos menores.':kind==='selection'?'Verifica tu inscripción vigente en el RNP y las credenciales requeridas por el acceso oficial para proveedores.':'Verifica los requisitos de acceso y participación correspondientes al régimen identificado.'};
}
