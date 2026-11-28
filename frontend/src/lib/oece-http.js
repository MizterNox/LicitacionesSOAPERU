// Web-standard transport shared by Node and Cloudflare Pages Functions.
export const OECE_LIMITS=Object.freeze({records:20,bytes:2*1024*1024,timeout:12000,cooldown:60000});
export const OECE_CATEGORIES={Servicios:'services',Bienes:'goods',Obras:'works'};
export class ImportError extends Error {constructor(message,status=502){super(message);this.status=status;}}
export function validateOeceRange(options,now=new Date()) {
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 const days=(Date.parse(options.endDate)-Date.parse(options.startDate))/86400000;
 const today=now.toLocaleDateString('en-CA',{timeZone:'America/Lima'});
 if(!valid(options.startDate)||!valid(options.endDate)||days<0||days>30||options.endDate>today||!['Todos',...Object.keys(OECE_CATEGORIES)].includes(options.target))throw new ImportError('Rango u objeto contractual inválido.',422);
 return options;
}
export function officialOeceUrl(options) {
 const url=new URL('https://contratacionesabiertas.oece.gob.pe/api/v1/recordsAfter');
 url.search=new URLSearchParams({sourceId:'seace_v3',startDate:options.startDate,endDate:options.endDate,size:'20',format:'json',
 ...(OECE_CATEGORIES[options.target]?{mainProcurementCategory:OECE_CATEGORIES[options.target]}:{})}).toString();
 return url;
}
export async function readOeceResponse(response) {
 let reader;
 try {
  if(!response.ok)throw new ImportError('La consulta de OECE respondió HTTP '+response.status+'. No se importaron datos.',response.status===401?401:response.status===403?403:502);
  if(!response.headers.get('content-type')?.includes('json'))throw new ImportError('La fuente no devolvió JSON.');
  if(Number(response.headers.get('content-length'))>OECE_LIMITS.bytes)throw new ImportError('La respuesta supera el límite de 2 MiB.');
  reader=response.body.getReader();let bytes=0,text='';const decoder=new TextDecoder();
  while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>OECE_LIMITS.bytes)throw new ImportError('La respuesta supera el límite de 2 MiB.');text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();const data=JSON.parse(text);
  if(!Array.isArray(data.records)||data.records.length>20)throw new ImportError('Página OECE inválida o mayor de 20 procesos.');
  return {records:data.records,hasMore:Boolean(data.links?.next),bytes};
 }catch(e){if(e instanceof ImportError)throw e;throw new ImportError('La respuesta de OECE no pudo validarse.');}
 finally{await reader?.cancel().catch(()=>{});}
}
