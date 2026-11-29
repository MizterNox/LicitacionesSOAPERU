import {deviceId,windowsSchedule,sendHeartbeat} from './heartbeat.mjs';
import {runIncrementalCollector} from './collector-client.mjs';
// Communication is best effort; losing a pulse must not turn a confirmed ETL upload into failure.
export async function runObservedCollector({directory,mode,getToken,run=runIncrementalCollector,pulse=sendHeartbeat,readSchedule=windowsSchedule}={}) {
  const token=await getToken();let id,scheduleInfo,warnings=0;
  try{id=await deviceId(directory);scheduleInfo=readSchedule(mode);}catch{warnings++;}
  const communicate=async()=>{if(id&&scheduleInfo)try{await pulse({id,mode,token,scheduleInfo,timeoutMs:5000});}catch{warnings++;}};
  await communicate();
  let result;
  try {result=await run({getToken:async()=>token,...(id?{deviceId:id,deviceMode:mode}:{})});}
  finally {await communicate();}
  return {...result,...(warnings?{communication_warning:'No se confirmó algún pulso. Revisa el estado de comunicación en el panel.'}:{})};
}
