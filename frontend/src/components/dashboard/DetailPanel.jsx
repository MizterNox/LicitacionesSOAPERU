import {ProcessFreshness} from './ProcessContext.jsx'
import {TenderDeadlines,BasesAccess} from './TenderAccess.jsx'
import {AssessmentDetails} from './Assessment.jsx'
// Panel lateral de Vista Rápida — resumen ejecutivo que enlaza a la ficha completa (/licitaciones/:ocid).

import {useEffect,useRef} from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../../store/AppState.jsx'
import { Icon } from '../ui/Icon.jsx'
import { ScoreRing, TypeBadge, StatusBadge, SoaPeruTagBadge, scoreTier } from './badges.jsx'
import { fmtPEN } from '../../utils/format.js'

function Meta({ label, value, valueClass = 'text-slate-900' }) {
  return (
    <div className="bg-white p-3">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className={`mt-1 break-words text-[13px] font-semibold tabular-nums ${valueClass}`}>{value}</dd>
    </div>
  )
}

export default function DetailPanel({ bid }) {
  const { dispatch } = useApp()
  const panel=useRef(null)
  useEffect(()=>{
    const previous=document.activeElement
    const modal=()=>window.matchMedia('(max-width: 1535px)').matches
    if(modal())panel.current?.querySelector('button')?.focus({preventScroll:true})
    const trap=event=>{
      if(event.key!=='Tab'||!modal()||document.querySelector('dialog[open]'))return
      const nodes=[...panel.current.querySelectorAll('a[href],button,input,select,[tabindex="0"]')].filter(x=>!x.disabled&&x.getClientRects().length)
      const first=nodes[0],last=nodes.at(-1)
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
    }
    document.addEventListener('keydown',trap)
    return()=>{document.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus({preventScroll:true})}
  },[])
  const close = () => dispatch({ type: 'CLOSE_DETAIL' })
  const effectiveScore = bid.relevance_score ?? bid.match_score ?? 0
  const tier = scoreTier(effectiveScore, bid.primary_tag)
  const isMinor = Boolean(bid.is_minor_contract || bid.es_menor_cuantia)

  return (
    <aside
      ref={panel}
      id="detail-panel"
      role="complementary"
      aria-label="Vista rápida de la licitación"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col bg-white shadow-2xl 2xl:sticky 2xl:top-0 2xl:h-[calc(100dvh-56px)] 2xl:self-start 2xl:z-auto 2xl:w-[400px] 2xl:max-w-none 2xl:shrink-0 2xl:border-l 2xl:border-slate-200 2xl:shadow-panel-l "
    >
      {/* Header */}
      <div className="shrink-0 border-b border-slate-200 bg-gradient-to-br from-slate-50 to-white px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <TypeBadge tipo={bid.tipo_proceso} />
              {bid.primary_tag && <SoaPeruTagBadge tag={bid.primary_tag} />}
              {isMinor && (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                  <Icon name="zap" className="h-3 w-3 text-emerald-600" /> ≤ 8 UIT
                </span>
              )}
              <StatusBadge estado={bid.estado} />
            </div>

            <p className="mt-1.5 break-words font-mono text-[11px] font-semibold tracking-tight text-slate-400">
              {bid.codigo_seace}
            </p>
            <h2 title={bid.objeto} className="mt-1 line-clamp-3 text-[15px] font-bold leading-snug text-slate-900">{bid.objeto}</h2>

            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
              <Icon name="building-2" className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{bid.entidad}</span>
              <span className="text-slate-300">·</span>
              <span className="max-w-[40%] truncate">{bid.region}</span>
            </p>
          </div>

          <button onClick={close} className="icon-btn h-8 w-8 shrink-0" title="Cerrar vista rápida (Esc)">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        {/* Afinidad TI */}
        <div className="mt-3.5 flex items-center gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-3">
          <ScoreRing p={effectiveScore} primaryTag={bid.primary_tag} className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
                <Icon name="sparkles" className="h-3.5 w-3.5 text-brand-500" /> Afinidad TI
              </p>
              <p className={`text-[11px] font-semibold ${tier.text}`}>{tier.label}</p>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-brand-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500"
                style={{ width: `${Math.min(100, effectiveScore)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
        <section className="rounded-xl border border-slate-200 p-3" aria-label="Cierres de consultas y ofertas"><h3 className="mb-3 text-xs font-bold text-slate-900">Plazos del proceso</h3><TenderDeadlines bid={bid}/><p className="mt-3 text-xs leading-relaxed text-slate-500">El cierre de consultas no confirma el plazo para ofertar. Hora de Perú.</p></section>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200"><Meta label="Monto estimado" value={bid.valor_estimado!=null?fmtPEN(bid.valor_estimado):'Sin informar'}/><Meta label="Objeto contractual" value={bid.tipo_objeto||'Sin informar'}/></dl>
        <section className="space-y-2 rounded-xl border border-slate-200 p-3" aria-label="Bases del proceso"><h3 className="text-xs font-bold text-slate-900">Bases oficiales</h3><BasesAccess bid={bid} all/></section>
        <Link to={`/licitaciones/${bid.ocid}#participacion`} className="btn-secondary w-full text-xs">Ver cómo participar</Link>
        <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-700">Fechas y procedencia de los datos</summary><div className="mt-3"><ProcessFreshness bid={bid}/></div></details>
        <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-700">Evidencia de clasificación TI</summary><div className="mt-3"><AssessmentDetails bid={bid}/></div></details>
      </div>

      {/* Footer sticky */}
      <div className="flex shrink-0 flex-wrap gap-2.5 border-t border-slate-200 bg-white px-5 py-3.5">
        <Link
          to={`/licitaciones/${bid.ocid}`}
          className="btn-primary min-w-0 flex-1 justify-center"
        >
          <Icon name="external-link" className="h-4 w-4" /> Abrir ficha completa
        </Link>

      </div>
    </aside>
  )
}

