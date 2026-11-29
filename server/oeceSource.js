export const SOURCE_ENDPOINT='https://contratacionesabiertas.oece.gob.pe/api/v1/recordsAfter';

// Continuations are source-issued, opaque cursors. Only the observed official endpoint and filters are allowed.
export function officialPageUrl(options,cursor=null) {
  const base={sourceId:'seace_v3',startDate:options.startDate,endDate:options.endDate,size:'20',format:'json'};
  const category={Servicios:'services',Bienes:'goods',Obras:'works'}[options.target];
  if (category) base.mainProcurementCategory=category;
  if (!cursor) {const url=new URL(SOURCE_ENDPOINT);url.search=new URLSearchParams(base);return url.href;}
  if (typeof cursor!=='string'||cursor.length>4096) throw Error('Cursor de OECE inválido.');
  let url;
  try {url=new URL(cursor);} catch {throw Error('Cursor de OECE inválido.');}
  const endpoint=new URL(SOURCE_ENDPOINT);
  if (url.origin!==endpoint.origin||url.pathname!==endpoint.pathname||url.hash||url.username||url.password) throw Error('La continuación debe pertenecer al endpoint oficial de OECE.');
  const allowed=new Set([...Object.keys(base),'searchAfter','first']);
  for (const key of url.searchParams.keys()) if (!allowed.has(key)||url.searchParams.getAll(key).length!==1) throw Error('El cursor contiene parámetros no permitidos.');
  for (const [key,value] of Object.entries(base)) if (url.searchParams.get(key)!==value) throw Error('El cursor cambió las fechas, categoría o tamaño de página.');
  if (!url.searchParams.get('searchAfter')||url.searchParams.get('searchAfter').length>2048||(url.searchParams.get('first')||'').length>256) throw Error('La continuación no contiene un cursor válido.');
  url.searchParams.sort();
  return url.href;
}
