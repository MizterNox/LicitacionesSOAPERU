import {useCallback,useEffect,useState,useRef} from 'react'
import {adminApi} from '../../lib/api.js'
import CollectorCommunication from './CollectorCommunication.jsx'

const OBJECTS=['Servicios','Bienes','Obras']
export default function CollectorPanel() {
  const [data,setData]=useState(null)
  const [draft,setDraft]=useState(null)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState(null)
  const [statusError,setStatusError]=useState(null)
  const sequence=useRef(0)
  const load=useCallback(async({quiet=false,preserveDraft=false}={})=>{
    const request=++sequence.current
    if(!quiet)setLoading(true)
    try {
      const result=await adminApi.getCollectorStatus()
      if(request!==sequence.current)return
      setStatusError(null);setData(result);setDraft(previous=>preserveDraft&&previous?previous:{...result.config,objects:[...result.config.objects]})
    }catch(error){if(request===sequence.current)setStatusError(error.message)}
    finally{if(request===sequence.current)setLoading(false)}
  },[])
  useEffect(()=>{
    load()
    const refresh=()=>{if(document.visibilityState==='visible')load({quiet:true,preserveDraft:true})}
    const timer=setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);sequence.current++}
  },[load])
  const save=async event=>{
    event.preventDefault();setSaving(true);setMessage(null)
    try {
      await adminApi.saveCollectorConfig(draft)
      setMessage({text:'Configuración guardada. Se aplicará cuando el recolector inicie su siguiente ejecución; guardar no inicia Windows.'})
      await load()
    }catch(error){setMessage({error:true,text:error.message})}
    finally{setSaving(false)}
  }
  const progress=data?.progress
  const last=data?.last_run
  const active=data?.active_run && new Date(data.active_run.expires_at)>new Date()
  const applied=last?.configuracion_aplicada
  return <section className="card p-5 space-y-4" aria-label="Configuración central del recolector">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-sm font-bold text-slate-900">Configuración central del recolector Windows</h2>
        <p className="mt-1 text-xs text-slate-600">Se lee antes de extraer. El avance se guarda en el backend después de cada página confirmada.</p></div>
      <button type="button" onClick={()=>load({preserveDraft:true})} disabled={loading||saving} className="btn-secondary text-xs">Actualizar estado del recorrido</button>
    </div>
    {message&&<p role="status" className={`rounded-lg p-3 text-xs ${message.error?'bg-red-50 text-red-800':'bg-emerald-50 text-emerald-800'}`}>{message.text}</p>}
    {statusError&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">No se pudo actualizar el estado: {statusError}. La información anterior puede haber cambiado.</p>}
    {data&&<CollectorCommunication communication={data.communication}/>}
    {!draft?<p className="text-xs text-slate-500">{loading?'Leyendo configuración…':'No se pudo cargar la configuración.'}</p>:<>
      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={saving||loading} className="space-y-2"><legend className="field-label mb-2">Objetos contractuales a extraer</legend>
          <div className="flex flex-wrap gap-4">{OBJECTS.map(object=><label key={object} className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={draft.objects.includes(object)} onChange={event=>setDraft(previous=>({...previous,objects:event.target.checked?[...previous.objects,object]:previous.objects.filter(item=>item!==object)}))}/>{object}
          </label>)}</div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">Rango de días (0 a 30)<input aria-label="Rango de días del recolector" type="number" min="0" max="30" required className="field mt-1 h-9 w-full" value={draft.days} disabled={saving||loading} onChange={event=>setDraft({...draft,days:event.target.value})}/></label>
          <label className="text-xs font-semibold">Límite por ejecución<select aria-label="Límite de extracción del recolector" className="field mt-1 h-9 w-full" value={draft.max_records} disabled={saving||loading} onChange={event=>setDraft({...draft,max_records:Number(event.target.value)})}>{[20,40,60,80,100].map(limit=><option key={limit} value={limit}>Hasta {limit} procesos · {limit/20} página(s)</option>)}</select></label>
        </div>
        <p className="text-[11px] text-slate-500">Cambiar días o categorías inicia un nuevo recorrido. Cambiar solo el límite conserva el cursor. Se congela el rango de fechas hasta terminar ese recorrido. Cada lote conserva el máximo de 2 MiB.</p>
        <button type="submit" disabled={saving||loading||!draft.objects.length} className="btn-primary text-xs">{saving?'Guardando…':'Guardar configuración del recolector'}</button>
      </form>
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
        <div><p className="font-semibold text-slate-500">Recorrido actual</p><p className="mt-1 font-bold text-slate-900">{!progress?'Aún no iniciado':progress.complete?'Finalizado':active?'Ejecución en curso':'Avance pendiente de continuar'}</p>
          {progress&&<p className="mt-1 text-slate-600">{progress.startDate} a {progress.endDate} · {progress.pages} páginas · {progress.records} procesos recibidos en el recorrido.</p>}</div>
        <div><p className="font-semibold text-slate-500">Procesos pendientes</p><p className="mt-1 text-slate-800">{data.pending_count===0?'0 en el recorrido finalizado':progress?'Cantidad exacta no informada por OECE.':'Se conocerá la continuidad al consultar OECE.'}</p>
          {data.continuation_available&&<p className="mt-1 text-amber-800">Existe un enlace oficial a otra página; su cantidad de procesos aún no está informada.</p>}
          {progress&&!progress.complete&&<p className="mt-1 text-slate-600">La extracción es parcial; el cursor permite continuar en la siguiente ejecución.</p>}</div>
        <div><p className="font-semibold text-slate-500">Configuración guardada</p><p className="mt-1">Revisión {data.config.revision} · {data.config.objects.join(', ')} · {data.config.days} días · hasta {data.config.max_records} procesos.</p></div>
        <div><p className="font-semibold text-slate-500">Última configuración aplicada</p><p className="mt-1">{applied?`Revisión ${applied.revision} · ${applied.objects.join(', ')} · ${applied.days} días · hasta ${applied.max_records} procesos.`:'Sin ejecución confirmada del recolector actualizado.'}</p>
          {applied&&applied.revision!==data.config.revision&&<p className="mt-1 text-amber-800">Actualización pendiente de aplicar.</p>}</div>
      </div>
      {data.last_client_version===1&&<p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">La última carga vino del recolector anterior. Sigue siendo compatible, pero no aplica esta configuración ni avanza el cursor. Actualiza los archivos del recolector para usar la fase 1; conserva su credencial existente.</p>}
      <p className="text-[11px] text-slate-500">Esta sección muestra configuración y avance recibido. No comprueba si Windows está encendido. Los filtros de la plataforma y las opciones de importación JSON manual tienen su propio alcance.</p>
    </>}
  </section>
}
