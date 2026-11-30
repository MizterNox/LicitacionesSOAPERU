import {scheduleFor,canHaveUpcomingClose} from '../../../../shared/schedule.js'
import {deadlineTime} from '../../../../shared/metrics.js'
import {basesDocuments,documentFormat,deadlinePresentation} from '../../lib/tenderPresentation.js'

export function TenderDeadlines({bid,full=false}) {
  const schedule=scheduleFor(bid)
  const now=Date.now()
  const today=new Date(now).toLocaleDateString('en-CA',{timeZone:'America/Lima'})
  return <div className="space-y-2 text-[11px] leading-snug" aria-label="Plazos del proceso">
    {full&&<div className="rounded border border-slate-200 p-2"><p className="font-semibold text-slate-700">Convocatoria informada por OECE</p><p>Inicio: {deadlinePresentation(schedule.convocatoria.start).label}</p><p>Fin: {deadlinePresentation(schedule.convocatoria.end).label}</p>{schedule.convocatoria.same_day&&<p className="mt-1 text-amber-800">Inicio y fin informados en el mismo día. No confirma el cierre de ofertas.</p>}</div>}
    {[['Consultas',schedule.consultas],['Ofertas',schedule.ofertas]].map(([label,period])=>{
      const date=deadlinePresentation(period.end,now)
      const closesToday=period.end&&!date.expired&&canHaveUpcomingClose(bid)&&new Date(deadlineTime(period.end)).toLocaleDateString('en-CA',{timeZone:'America/Lima'})===today
      return <div key={label} className={date.expired?'text-slate-500':'text-slate-700'}><p className="font-semibold">{label}:</p>{full&&period.start&&<p>Inicio: {deadlinePresentation(period.start,now).label}</p>}<p>{full?'Cierre: ':''}{date.label}{date.expired?' · vencido':closesToday?' · Cierra hoy':''}</p></div>
    })}
    {full&&<p className="text-[10px] text-slate-500">Hora de Perú · consultas y ofertas son etapas distintas.</p>}
  </div>
}
export function BasesAccess({bid,all=false}) {
  const docs=basesDocuments(bid)
  if(!docs.length)return <span className="text-[11px] text-slate-500">Bases sin enlace confirmado</span>
  return <div className="flex flex-col items-start gap-1" aria-label="Acceso a bases oficiales">
    {(all?docs:docs.slice(0,1)).map((doc,index)=><a key={doc.id||index} href={doc.url} target="_blank" rel="noopener noreferrer" onClick={event=>event.stopPropagation()} className="max-w-full break-words rounded px-1 py-2 text-xs font-semibold text-brand-700 underline underline-offset-2 hover:bg-brand-50" title={`${doc.nombre} · ${documentFormat(doc)} · enlace oficial externo`}>{all?doc.nombre:'Ver bases'} · {documentFormat(doc)}</a>)}
    {!all&&docs.length>1&&<span className="text-[10px] text-slate-500">{docs.length} versiones en la ficha</span>}
  </div>
}
