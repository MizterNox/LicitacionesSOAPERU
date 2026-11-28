import {OECE_LIMITS,ImportError,validateOeceRange,officialOeceUrl,readOeceResponse} from '../../src/lib/oece-http.js';

const AUTH_URL='https://licitacionessoaperu.onrender.com/api/v1/auth/me';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-LicitLens-Relay':'cloudflare'}});
// This is a fixed, authenticated data connector, not an arbitrary URL proxy.
// The session token is sent only to the application's existing auth API.
export function createRelay({fetchImpl=fetch}={}) {
 return async ({request})=>{
  if(request.method!=='GET')return json({detail:'Método no permitido.'},405);
  const auth=request.headers.get('Authorization')||'';
  if(!/^Bearer [A-Za-z0-9._-]+$/.test(auth)||auth.length>4096)return json({detail:'No autenticado.'},401);
  let stage="validacion";
  try {
   const params=new URL(request.url).searchParams;
   if([...params.keys()].some(k=>!['startDate','endDate','target'].includes(k)))throw new ImportError('Parámetro no permitido.',422);
   const options=validateOeceRange({startDate:params.get('startDate'),endDate:params.get('endDate'),target:params.get('target')});
   stage="sesion-render";
   const session=await fetchImpl(AUTH_URL,{headers:{Authorization:auth,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(5000)});
   if(!session.ok)return json({detail:'No se pudo validar la sesión.'},session.status===401?401:503);
   if(!session.headers.get("content-type")?.includes("json"))throw new ImportError("Render no devolvió JSON al validar la sesión.",503);
   const user=await session.json();
   if(user.activo!==true||user.rol!=='admin')return json({detail:'Se requiere una cuenta administradora activa.'},403);
   stage="consulta-oece";
   const response=await fetchImpl(officialOeceUrl(options),{headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(OECE_LIMITS.timeout)});
   const page=await readOeceResponse(response);
   return json({records:page.records,links:page.hasMore?{next:true}:{}});
  } catch(e){return json({detail:e instanceof ImportError?e.message:'Fallo desde Cloudflare en '+stage+' ('+String(e.name)+': '+String(e.message).slice(0,120)+').' },e instanceof ImportError?e.status:502);}
 };
}
export const onRequest=createRelay();
