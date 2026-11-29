// Valores por año verificados en SUNAT: https://www.sunat.gob.pe/indicestasas/uit.html
// No se extrapolan valores a años sin configuración.
export const UIT_BY_YEAR=Object.freeze({2024:5150,2025:5350,2026:5500});
export function uitInfo(year=new Date().getFullYear()) {
  const value=UIT_BY_YEAR[Number(year)]??null;
  return {year:Number(year),value,limit:value===null?null:value*8};
}
export function procurementFacts(amount,method,published) {
  const year=/^\d{4}-\d{2}-\d{2}/.test(published||'')?Number(published.slice(0,4)):null;
  const uit=year?uitInfo(year):{year:null,value:null,limit:null};
  const known=typeof amount==='number'&&Number.isFinite(amount)&&amount>0;
  const below=known&&uit.limit!==null?amount<=uit.limit:null;
  const mode=String(method||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
  const explicit=mode==='MC'||/^(CONTRATACION(?:ES)? MENOR(?:ES)?|CONTRATO(?:S)? MENOR(?:ES)?)(?:\s|$)/.test(mode);
  const inconsistent=explicit&&below===false;
  const confirmed=explicit&&!inconsistent;
  return {uit_year:uit.year,uit_value_pen:uit.value,uit_limit_pen:uit.limit,is_below_8_uit:below,
    minor_contract_status:inconsistent?'INCONSISTENTE':confirmed?'CONFIRMADO_FUENTE':below?'MONTO_COMPATIBLE':'NO_CONFIRMADO',
    is_minor_contract:confirmed,es_menor_cuantia:confirmed,
    minor_contract_basis:explicit?'tender.procurementMethodDetails':null};
}
