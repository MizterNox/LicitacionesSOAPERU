import {fmtPEN} from '../../utils/format.js'
const LABELS={TI:'TI',NO_TI:'No TI',POR_REVISAR:'Por revisar'}
export function ClassificationBadge({value}) {
  return <span className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${value==='TI'?'bg-emerald-50 text-emerald-800':value==='NO_TI'?'bg-slate-100 text-slate-700':'bg-amber-50 text-amber-900'}`}>{LABELS[value]||'Por revisar'}</span>
}
export function AssessmentDetails({bid}) {
  return <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700" aria-label="Clasificación y referencia UIT">
    <div className="flex flex-wrap items-center gap-2"><span className="font-bold">Clasificación por reglas:</span><ClassificationBadge value={bid.classification_ti}/></div>
    {(bid.classification_reasons||['Sin clasificación actualizada.']).map(reason=><p key={reason}>{reason}</p>)}
    <p>Afinidad TI: {bid.relevance_score??0} de 100. Es un puntaje de reglas, no una probabilidad ni IA generativa.</p>
    <p>{bid.uit_limit_pen?`Referencia ${bid.uit_year}: UIT ${fmtPEN(bid.uit_value_pen)}; 8 UIT ${fmtPEN(bid.uit_limit_pen)}. Año de publicación usado como referencia del monto estimado.`:'No hay referencia UIT configurada para el año de publicación.'}</p>
    <p>{bid.minor_contract_status==='CONFIRMADO_FUENTE'?'Modalidad menor indicada en la fuente.':bid.minor_contract_status==='INCONSISTENTE'?'Revisar: la modalidad menor indicada contradice el monto conocido.':bid.is_below_8_uit===true?'Monto estimado dentro de 8 UIT; modalidad menor sin confirmar.':'Modalidad menor sin confirmar. Un monto bajo por sí solo no la acredita.'}</p>
    {bid.classification_evidence?.length>0&&<details><summary className="cursor-pointer font-semibold">Ver evidencia de clasificación</summary><ul className="mt-2 space-y-1">{bid.classification_evidence.map((e,i)=><li key={i}>{e.source}: {e.term} ({e.kind==='INDICIO_TI'?'indicio CUBSO; insuficiente por sí solo':e.kind==='TI'?'señal tecnológica':'señal no tecnológica'})</li>)}</ul></details>}
  </section>
}
