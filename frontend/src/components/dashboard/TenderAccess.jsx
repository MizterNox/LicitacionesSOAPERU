import {basesDocuments,documentFormat,deadlinePresentation} from '../../lib/tenderPresentation.js'

export function TenderDeadlines({bid}) {
  return <div className="space-y-1 text-[11px] leading-snug" aria-label="Plazos del proceso">
    {[['Consultas',bid.fecha_consultas_fin],['Ofertas',bid.fecha_limite]].map(([label,value])=>{
      const date=deadlinePresentation(value)
      return <p key={label} className={date.expired?'text-slate-500':'text-slate-700'}><span className="font-semibold">{label}:</span> {date.label}{date.expired?' · vencido':''}</p>
    })}
    {(bid.fecha_consultas_fin||bid.fecha_limite)&&<p className="text-[10px] text-slate-400">Hora de Perú</p>}
  </div>
}
export function BasesAccess({bid,all=false}) {
  const docs=basesDocuments(bid)
  if(!docs.length)return <span className="text-[11px] text-slate-500">Bases sin enlace confirmado</span>
  return <div className="flex flex-col items-start gap-1" aria-label="Acceso a bases oficiales">
    {(all?docs:docs.slice(0,1)).map((doc,index)=><a key={doc.id||index} href={doc.url} target="_blank" rel="noopener noreferrer" onClick={event=>event.stopPropagation()} className="rounded px-1 py-1 text-xs font-semibold text-brand-700 underline underline-offset-2 hover:bg-brand-50" title={`${doc.nombre} · ${documentFormat(doc)} · enlace oficial externo`}>{all?doc.nombre:'Ver bases'} · {documentFormat(doc)}</a>)}
    {!all&&docs.length>1&&<span className="text-[10px] text-slate-500">{docs.length} versiones en la ficha</span>}
  </div>
}
