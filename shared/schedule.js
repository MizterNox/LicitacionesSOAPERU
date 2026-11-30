import {deadlineTime} from './metrics.js';
const valid=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)&&Number.isFinite(deadlineTime(value))?value:null;
const day=value=>new Date(value).toLocaleDateString('en-CA',{timeZone:'America/Lima'});
export function scheduleFor(tender) {
  const raw=tender.raw_payload?.tender||{};
  const start=valid(raw.tenderPeriod?.startDate),end=valid(raw.tenderPeriod?.endDate);
  const consultationStart=valid(raw.enquiryPeriod?.startDate);
  const rawConsultationEnd=valid(raw.enquiryPeriod?.endDate);
  const consultationEnd=valid(tender.fecha_consultas_fin)||(consultationStart&&rawConsultationEnd&&deadlineTime(rawConsultationEnd)>deadlineTime(consultationStart)?rawConsultationEnd:null);
  return {convocatoria:{start,end,same_day:Boolean(start&&end&&day(deadlineTime(start))===day(deadlineTime(end)))},
    consultas:{start:consultationStart,end:consultationEnd},ofertas:{start:valid(tender.fecha_limite)&&start&&deadlineTime(start)<deadlineTime(tender.fecha_limite)?start:null,end:valid(tender.fecha_limite)}};
}
export function closingTime(tender,type='ofertas') {
  if(!['ofertas','consultas'].includes(type))return NaN;
  return deadlineTime(scheduleFor(tender)[type].end);
}
export function canHaveUpcomingClose(tender) {
  return !/^(Nulo|Cancelado|Desierto|Retirado|Adjudicado|Finalizado|Plazo vencido)(\b|$)/i.test(tender.estado||'');
}
export function matchesClosing(tender,params={},now=new Date()) {
  const period=String(params.plazo||'todas').toLowerCase();
  if(['todas','todos','all',''].includes(period))return true;
  const end=closingTime(tender,params.cierre_tipo||'ofertas');
  if(period==='sin_confirmar')return !Number.isFinite(end);
  if(!['hoy','48h','7d','30d'].includes(period)||!Number.isFinite(end)||end<now.getTime()||!canHaveUpcomingClose(tender))return false;
  if(period==='hoy')return day(end)===day(now);
  return end-now.getTime()<=({'48h':2,'7d':7,'30d':30}[period])*86400000;
}
export function closingSummary(tenders,now=new Date()) {
  return Object.fromEntries(['ofertas','consultas'].map(type=>{
    const known=tenders.filter(t=>Number.isFinite(closingTime(t,type))).length;
    return [type,{con_fecha:known,sin_confirmar:tenders.length-known,proximos_48h:tenders.filter(t=>matchesClosing(t,{cierre_tipo:type,plazo:'48h'},now)).length}];
  }));
}
export function closingFilterLabel(params={}) {
  const labels={hoy:'cierran hoy','48h':'próximas 48 horas','7d':'próximos 7 días','30d':'próximos 30 días',sin_confirmar:'sin plazo confirmado'};
  return labels[params.plazo]?`${params.cierre_tipo==='consultas'?'Consultas':'Ofertas'}: ${labels[params.plazo]}`:null;
}
