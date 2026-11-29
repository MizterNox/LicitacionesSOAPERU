const timestamp=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('es-PE',{timeZone:'America/Lima'}):'Sin informar'
export default function CollectorCommunication({communication}) {
  const items=communication?.installations||[]
  return <section className="space-y-3 rounded-xl border border-slate-200 p-4" aria-label="Comunicación del recolector">
    <div><h3 className="text-sm font-bold text-slate-900">Comunicación del recolector</h3><p className="mt-1 text-xs text-slate-500">El pulso se envía cada cinco minutos cuando la tarea está disponible. El panel consulta el estado cada minuto mientras está visible.</p></div>
    {!items.length?<p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Aún no se recibió comunicación de una instalación actualizada. Activa el pulso desde el equipo recolector. Esto no permite saber si Windows está apagado.</p>:items.map(item=><article key={item.id} className="space-y-3 rounded-lg bg-slate-50 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold text-slate-800">{item.mode==='portable'?'Recolector de presentación':'Recolector programado'} · {item.id.slice(0,8)}</p><span className={`rounded px-2 py-1 font-semibold ${item.recency==='recent'?'bg-emerald-50 text-emerald-800':'bg-amber-50 text-amber-900'}`}>{item.recency==='recent'?'Comunicación reciente':'Sin comunicación reciente'}</span></div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="font-semibold text-slate-500">Última comunicación recibida</dt><dd>{timestamp(item.last_seen_at)} (Perú)</dd></div>
        <div><dt className="font-semibold text-slate-500">Última ejecución recibida</dt><dd>{item.last_execution?`${timestamp(item.last_execution.finished_at||item.last_execution.started_at)} · ${item.last_execution.status}`:'Sin ejecución asociada a esta instalación.'}</dd></div>
        <div><dt className="font-semibold text-slate-500">Configuración aplicada</dt><dd>{item.last_applied_config?`Revisión ${item.last_applied_config.revision} · ${item.last_applied_config.objects.join(', ')} · ${item.last_applied_config.days} días · hasta ${item.last_applied_config.max_records} procesos`:'Aún sin una página confirmada con esta instalación.'}</dd>{item.update_pending&&<p className="mt-1 font-semibold text-amber-800">Actualización pendiente de aplicar en la siguiente extracción.</p>}</div>
        <div><dt className="font-semibold text-slate-500">Próximo horario informado por Windows</dt><dd>{item.mode==='portable'?'Extracción manual; sin horario programado.':item.schedule?.state==='disabled'?'La tarea de extracción informó que está deshabilitada.':item.schedule?.next_run?(item.next_run_expired?'El horario informado ya pasó; esperando un nuevo pulso.':`${timestamp(item.schedule.next_run)} (Perú)`):'Windows no informó un próximo horario.'}</dd></div>
      </dl>
      <p className="text-slate-500">{item.pulse_task==='enabled'?'Tarea periódica de pulso habilitada, según Windows.':item.pulse_task==='disabled'?'Tarea de pulso deshabilitada, según Windows.':'Pulso periódico aún sin confirmar; una ejecución manual también informa comunicación.'}</p>
      {item.recency==='stale'&&<p className="text-amber-900">No se recibió comunicación en los últimos {communication.recent_minutes} minutos. Puede deberse a suspensión, falta de Internet, cierre de sesión o una tarea detenida; no confirma que el equipo esté apagado.</p>}
    </article>)}
    <p className="text-[11px] text-slate-500">Verificado: {timestamp(communication?.server_time)} (Perú). Recibir un pulso no significa que se hayan extraído procesos. La configuración se marca aplicada al confirmar una página.</p>
  </section>
}
