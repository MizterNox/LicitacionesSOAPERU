import {freshnessFor} from '../../../../shared/freshness.js'
import {participationFor} from '../../../../shared/participation.js'
import {deadlinePresentation} from '../../lib/tenderPresentation.js'

export function ProcessFreshness({bid,compact=false}) {
  const dates=freshnessFor(bid)
  return <section aria-label="Actualidad del proceso" className={`space-y-1 text-[11px] leading-snug text-slate-600 ${compact?'mt-2':'rounded-xl border border-slate-200 bg-slate-50 p-3'}`}>
    <p><span className="font-semibold">Publicado:</span> {deadlinePresentation(dates.published).label}</p>
    <p><span className="font-semibold">Actualizado en OECE:</span> {deadlinePresentation(dates.updated).label}</p>
    {!compact&&<><p><span className="font-semibold">Consulta registrada en LicitLens:</span> {deadlinePresentation(dates.observed).label}</p><p className="text-[10px] text-slate-500">Hora de Perú. La consulta corresponde a la carga que incorporó esta versión; no es una comprobación en vivo. Una actualización reciente no significa que la convocatoria sea nueva o siga abierta.</p></>}
  </section>
}

export function ParticipationLink({bid,className='btn-primary text-xs'}) {
  const guide=participationFor(bid)
  return <a href={guide.url} target="_blank" rel="noopener noreferrer" className={className} title={guide.access_note}>Ir al canal oficial de participación</a>
}

export function ParticipationGuide({bid,compact=false}) {
  const guide=participationFor(bid)
  return <section aria-label="Cómo participar" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
    <h2 className="text-sm font-bold text-slate-900">Cómo participar</h2>
    <p className="font-semibold text-brand-800">{guide.label}</p><p className="text-slate-600">Modalidad informada: {guide.method}</p>
    <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{guide.next}</p>
    {!guide.offer_deadline_confirmed&&<p className="text-slate-600">Cierre de ofertas sin confirmar en los datos guardados. El cierre de consultas no sustituye ese plazo.</p>}
    {!compact&&<><ol className="list-decimal space-y-2 pl-4 text-slate-700">{guide.steps.map(step=><li key={step}>{step}</li>)}</ol><p className="text-slate-600">{guide.requirements}</p>
      {guide.kind==='minor'&&<p className="text-slate-600">El uso del módulo puede depender de la entidad. Confirma el canal indicado en el requerimiento y la guía oficial.</p>}
      <div className="space-y-2 border-t border-slate-100 pt-3"><h3 className="font-bold text-slate-800">Antes de presentar tu propuesta</h3><ul className="list-disc space-y-1 pl-4 text-slate-700"><li>Revisa requisitos técnicos, experiencia del postor y personal exigido.</li><li>Prepara los anexos, acreditaciones y documentos que correspondan.</li><li>Verifica plazo, canal, versiones de las bases y posibles modificaciones.</li></ul><p className="text-slate-500">Lista de preparación; no acredita que cumples los requisitos. Planificación, convocatoria, adjudicación y contrato describen etapas del proceso.</p></div></>}
    <ParticipationLink bid={bid}/><p className="text-[10px] text-slate-500">{guide.access_note} Busca por <strong>{bid.codigo_seace||bid.ocid}</strong> y entidad.</p>
    <p className="text-[10px] text-slate-500">La participación y el envío se realizan en el canal oficial. LicitLens no registra tu participación ni presenta ofertas. No ingreses aquí tu clave RNP o SOL.</p>
  </section>
}
