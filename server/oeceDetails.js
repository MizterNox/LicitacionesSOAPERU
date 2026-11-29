import {fetchOeceJson} from './oeceHttp.js';
import {ImportError} from './oeceCore.js';

export function itemState(item) {
  const detail=String(item?.statusDetails||'').trim().toUpperCase();
  const labels={NULO:'Nulo',CANCELADO:'Cancelado',DESIERTO:'Desierto',ADJUDICADO:'Adjudicado',CONVOCADO:'Activo'};
  if (labels[detail]) return labels[detail];
  return {unsuccessful:'Desierto',cancelled:'Cancelado',withdrawn:'Retirado',awarded:'Adjudicado',active:'Activo'}[item?.status]||null;
}
export function recordState(tender,deadline,now=new Date()) {
  const labels={complete:'Finalizado',cancelled:'Cancelado',unsuccessful:'Desierto',withdrawn:'Retirado',planning:'Planificado',planned:'Planificado'};
  const items=Array.isArray(tender.items)?tender.items:[];
  const itemStates=[...new Set(items.map(itemState).filter(Boolean))];
  let status=labels[tender.status];
  if (tender.status==='active') status=deadline?(Date.parse(deadline)>now.getTime()?'Vigente':'Plazo vencido'):'Activo (plazo no confirmado)';
  if (status) return {status,origin:'tender.status',itemStates};
  if (itemStates.length>1) return {status:'Estados distintos por ítem',origin:'items',itemStates};
  if (items.length && itemStates.length===1 && items.every(item=>itemState(item))) {
    return {status:itemStates[0]+' (según ítems)',origin:'items',itemStates};
  }
  return {status:'Estado no confirmado',origin:'unknown',itemStates};
}

// A zero-length period and a consultation deadline are not a confirmed tender closing date.
export function confirmedDeadline(tender,published) {
  if(!/^\d{4}-\d{2}-\d{2}T/.test(tender?.tenderPeriod?.startDate||'')||!/^\d{4}-\d{2}-\d{2}T/.test(tender?.tenderPeriod?.endDate||''))return null;
  const start=Date.parse(tender.tenderPeriod.startDate), end=Date.parse(tender.tenderPeriod.endDate);
  return Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end>Date.parse(published)?tender.tenderPeriod.endDate:null;
}
export async function fetchOeceDetail(record,{fetchImpl=fetch}={}) {
  if (!/^ocds-dgv273-[A-Za-z0-9_-]+$/.test(record?.ocid||'')) throw new ImportError('Identificador oficial inválido.',422);
  const url='https://contratacionesabiertas.oece.gob.pe/api/v1/record/'+encodeURIComponent(record.ocid);
  const {data}=await fetchOeceJson(url,{fetchImpl});
  if (!Array.isArray(data.records)||data.records.length!==1||data.records[0]?.ocid!==record.ocid) throw new ImportError('El detalle oficial no coincide con el proceso.');
  const detail=data.records[0];
  const original=record.compiledRelease,release=detail.compiledRelease;
  if (!release?.tender||!original?.tender||!Number.isFinite(Date.parse(release.date))||Date.parse(release.date)<Date.parse(original.date)||
      release.tender.id!==original.tender.id||release.tender.mainProcurementCategory!==original.tender.mainProcurementCategory) throw new ImportError('El detalle oficial es anterior o no corresponde al proceso.');
  return detail;
}
