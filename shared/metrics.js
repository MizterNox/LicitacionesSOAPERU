export function knownPenAmount(tender) {
  const amount=tender.valor_estimado;
  return typeof amount==='number'&&Number.isFinite(amount)&&amount>0&&(!tender.moneda||tender.moneda==='PEN')?amount:null;
}
export function deadlineTime(value) {
  if(typeof value!=='string')return NaN;
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+'T23:59:59-05:00':value);
}
export function confirmedActive(tender,now=new Date()) {
  return tender.estado==='Vigente'&&Number.isFinite(deadlineTime(tender.fecha_limite))&&deadlineTime(tender.fecha_limite)>now.getTime();
}
export function amountSummary(tenders) {
  const amounts=tenders.map(knownPenAmount).filter(value=>value!==null);
  const cents=amounts.reduce((a,b)=>a+Math.round(b*100),0),sum=cents/100;
  return {total:tenders.length,known:amounts.length,unknown:tenders.length-amounts.length,
    sum:amounts.length?sum:null,average:amounts.length?Math.round(cents/amounts.length)/100:null,
    coverage:tenders.length?Math.round(amounts.length/tenders.length*1000)/10:0};
}
