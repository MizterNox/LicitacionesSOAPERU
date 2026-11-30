export const SEACE_SEARCH='https://prodapp2.seace.gob.pe/seacebus-uiwd-pub/buscadorConvocatorias/buscadorConvocatorias.xhtml'
export function statusPresentation(estado) {
  if(estado==='Activo (según ítems)'||estado==='Convocado (según ítems)')return {label:'Convocado',description:'Estado informado por los ítems; plazo de ofertas no confirmado.'}
  if(estado==='Activo (plazo no confirmado)')return {label:'Convocado',description:'La fuente informa un proceso activo; plazo de ofertas no confirmado.'}
  return {label:estado||'Estado no confirmado',description:estado||'La fuente no confirmó el estado.'}
}
export function officialDocumentUrl(value) {
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&['seace.gob.pe','oece.gob.pe'].some(domain=>url.hostname===domain||url.hostname.endsWith('.'+domain))?url.href:null}catch{return null}
}
const clean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_-]/g,' ')
export function basesDocuments(bid) {
  return (bid?.documentos||[]).filter(doc=>officialDocumentUrl(doc.url)&&/\bbases?\b/.test(clean(doc.nombre)))
    .sort((a,b)=>Number(/integrad/.test(clean(b.nombre)))-Number(/integrad/.test(clean(a.nombre)))||(Date.parse(b.actualizado)||0)-(Date.parse(a.actualizado)||0))
}
export function documentFormat(doc) {
  const value=String(doc?.formato||'').trim()
  const formats={'application/pdf':'PDF','application/zip':'ZIP','application/x-7z-compressed':'7Z','application/x-rar-compressed':'RAR'}
  return formats[value.toLowerCase()]||value.toUpperCase()||'Formato no informado'
}
export function deadlinePresentation(value,now=Date.now()) {
  if(!value||!Number.isFinite(Date.parse(value)))return {label:'Sin confirmar',expired:false}
  if(/^\d{4}-\d{2}-\d{2}$/.test(value))return {label:value.split('-').reverse().join('/')+' · hora no informada',expired:Date.parse(value+'T23:59:59-05:00')<now}
  const date=new Date(value)
  return {label:new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(date),expired:date.getTime()<now}
}
