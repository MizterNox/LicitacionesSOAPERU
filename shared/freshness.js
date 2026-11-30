export function validInstant(value) {
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value))?value:null;
}
export function publicationDate(tender) {
  const raw=validInstant(tender.raw_payload?.tender?.datePublished);
  if(raw&&(!tender.fecha_publicacion||raw.slice(0,10)===tender.fecha_publicacion))return raw;
  return /^\d{4}-\d{2}-\d{2}$/.test(tender.fecha_publicacion||'')&&Number.isFinite(Date.parse(tender.fecha_publicacion))?tender.fecha_publicacion:null;
}
export function freshnessFor(tender) {
  return {published:publicationDate(tender),updated:validInstant(tender.source_updated_at),observed:validInstant(tender.imported_at)};
}
const time=value=>value?Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+'T00:00:00-05:00':value):-Infinity;
export function compareFreshness(a,b,mode='date') {
  const left=freshnessFor(a),right=freshnessFor(b);
  const key=mode==='updated'?'updated':'published';
  return time(right[key])-time(left[key])||time(right.published)-time(left.published)||String(a.ocid||a.id||'').localeCompare(String(b.ocid||b.id||''));
}
