import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { hydrate,records,persist } from './database.js';
import { ImportError,LIMITS,importOptions,fetchOecePage,mergeBatch,uploadedOeceBatch } from './oece.js';

export function createManualImportHandler({pool,jwtSecret,fetchPage=fetchOecePage,clock=()=>new Date(),mode='online',collectorAuth={},verifyAccessToken}) {
 let busy=false,nextAllowed=0;
 return async (req,res) => {
  if(!pool)return res.status(503).json({detail:'La importación requiere PostgreSQL.'});
  let userId,options,preparedBatch;
  const authorize=async(db)=>{
   const {rows}=await db.query("select data->>'rol' as rol,data->>'activo' as activo from licitlens.records where collection='users' and id=$1",[userId]);
   if(!rows.length||rows[0].activo!=='true')throw new ImportError('Sesión no válida.',401);
   if(rows[0].rol!=='admin')throw new ImportError('Se requieren privilegios de administrador.',403);
  };
  try {
   const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
   if(mode==='collector') {
    if(!/^[a-f0-9]{64}$/.test(collectorAuth.tokenHash||'')||!/^\d+$/.test(String(collectorAuth.userId||'')))throw new ImportError('Recolector no configurado.',503);
    const digest=crypto.createHash('sha256').update(token).digest();
    if(!token||token.length>256||!crypto.timingSafeEqual(digest,Buffer.from(collectorAuth.tokenHash,'hex')))throw new ImportError('Credencial de recolector no válida.',401);
    userId=String(collectorAuth.userId);
   } else if (verifyAccessToken) {
    userId=String(await verifyAccessToken(token));
    if(!/^\d+$/.test(userId))throw new ImportError('Token no válido.',401);
   } else {
    let decoded;
    try{decoded=jwt.verify(token,jwtSecret);}catch{throw new ImportError('No autenticado.',401);}
    if(decoded.type!=='access'||!/^\d+$/.test(decoded.sub))throw new ImportError('Token no válido.',401);
    userId=decoded.sub;
   }
   await authorize(pool);
   options=importOptions(req.body,clock());
   if(mode==='json'||mode==='collector')preparedBatch=uploadedOeceBatch(req.body?.package,options,clock());
   if(mode==='collector')preparedBatch.method='windows_collector';
   const wait=Math.ceil((nextAllowed-clock().getTime())/1000);
   if(busy||wait>0){res.setHeader('Retry-After',String(Math.max(wait,1)));return res.status(429).json({detail:'Espera un minuto entre importaciones manuales.'});}
  }catch(e){const status=e instanceof ImportError?e.status:([401,403,409,503].includes(e.status)?e.status:503);return res.status(status).json({detail:e instanceof ImportError?e.message:(status===401?'No autenticado.':'No se pudo validar la cuenta.')});}
  busy=true;const started=clock();nextAllowed=started.getTime()+LIMITS.cooldown;
  let batch,failure;
  try{batch=preparedBatch||await fetchPage(options);}catch(e){failure=e instanceof ImportError?e:new ImportError('No se pudo consultar OECE.');}
  let client;
  try{
   // The HTTP call is finished. Only database work occurs inside this transaction.
   client=await pool.connect();await client.query('begin');
   await client.query("set local statement_timeout='5s'");
   await client.query('select pg_advisory_xact_lock(734021)');
   await authorize(client);
   const {rows}=await client.query('select collection,id,data from licitlens.records order by collection,id');
   const state=hydrate(rows),before=records(state);
   let result=null;
   if(!failure) {
    try{result=mergeBatch(state,batch,options,clock());}
    catch{throw new ImportError('El formato de los registros OECE no es compatible. No se guardaron cambios.');}
   }
   const ended=clock(),entry={id:state.nextCronId(),iniciado_en:started.toISOString(),finalizado_en:ended.toISOString(),
    tipo_ejecucion:mode==='collector'?'AUTOMATICO':mode==='json'?'MANUAL_JSON':'MANUAL_OECE',ejecutado_por:Number(userId),...(mode==='collector'?{origen:'WINDOWS_COLLECTOR',actor:'collector'}:{}),estado:failure?'FAILED':'COMPLETED',objetos_procesados:[options.target],
    total_extraidos:result?.total_extraidos||0,total_guardados:result?.total_guardados_db||0,
    total_ignorados:(result?.total_ignorados||0)+(result?.total_invalidos||0),duracion_segundos:(ended-started)/1000,
    fecha_desde:options.startDate,fecha_hasta:options.endDate,error:failure?.message||null};
   state.cronHistory.unshift(entry);state.cronHistory=state.cronHistory.slice(0,100);
   state.ultimoEstadoEtl={status:failure?'failed':'completed',ultima_ejecucion:ended.toISOString(),resultado:result,error:entry.error};
   await persist(client,before,state);await client.query('commit');
   if(failure)return res.status(failure.status).json({detail:failure.message});
   return res.json({status:'success',mode:mode==='collector'?'local_collector':mode==='json'?'manual_json':'manual_bounded',resultado:result});
  }catch(e){
   if(client)await client.query('rollback').catch(()=>{});
   return res.status(e instanceof ImportError?e.status:503).json({detail:e instanceof ImportError?e.message:'No se pudo guardar la importación. No se confirmaron cambios.'});
  }finally{client?.release();busy=false;}
 };
}
