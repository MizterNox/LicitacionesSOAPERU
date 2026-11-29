import {LIMITS,ImportError} from './oeceCore.js';

export async function fetchOeceJson(url,{fetchImpl=fetch}={}) {
  let response,reader;
  try {
    response=await fetchImpl(url,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(LIMITS.timeout)});
    if(!response.ok)throw new ImportError('OECE respondió HTTP '+response.status+'.');
    if(!response.headers.get('content-type')?.includes('json'))throw new ImportError('OECE no devolvió JSON.');
    if(Number(response.headers.get('content-length'))>LIMITS.bytes)throw new ImportError('La respuesta de OECE excede el límite de 2 MiB.');
    reader=response.body.getReader();let bytes=0;const chunks=[];
    while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;
      if(bytes>LIMITS.bytes)throw new ImportError('La respuesta de OECE excede el límite de 2 MiB.');chunks.push(value);}
    return {data:JSON.parse(Buffer.concat(chunks).toString('utf8')),bytes};
  } catch(error) {
    if(error instanceof ImportError)throw error;
    throw new ImportError('No se pudo consultar OECE dentro del límite de 12 segundos o la respuesta fue inválida.');
  } finally {await reader?.cancel().catch(()=>{});}
}
