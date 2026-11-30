import {ProcessFreshness,ParticipationGuide} from './ProcessContext.jsx'
import {TenderDeadlines,BasesAccess} from './TenderAccess.jsx'
import {AssessmentDetails} from './Assessment.jsx'
// Panel lateral de Vista Rápida — resumen ejecutivo que enlaza a la ficha completa (/licitaciones/:ocid).

import { Link } from 'react-router-dom'
import { useApp } from '../../store/AppState.jsx'
import { Icon } from '../ui/Icon.jsx'
import { ScoreRing, TypeBadge, StatusBadge, RubroBadge, SoaPeruTagBadge, scoreTier } from './badges.jsx'
import { fmtPEN } from '../../utils/format.js'

function Meta({ label, value, valueClass = 'text-slate-900' }) {
  return (
    <div className="bg-white p-3">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className={`mt-1 truncate text-[13px] font-semibold tabular-nums ${valueClass}`}>{value}</dd>
    </div>
  )
}

export default function DetailPanel({ bid }) {
  const { dispatch } = useApp()
  const close = () => dispatch({ type: 'CLOSE_DETAIL' })
  const effectiveScore = bid.relevance_score ?? bid.match_score ?? 0
  const tier = scoreTier(effectiveScore, bid.primary_tag)
  const isMinor = Boolean(bid.is_minor_contract || bid.es_menor_cuantia)
  const topMotivos = (bid.motivos_ia || []).slice(0, 3)

  return (
    <aside
      id="detail-panel"
      role="complementary"
      aria-label="Vista rápida de la licitación"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col bg-white shadow-2xl xl:static xl:z-auto xl:w-[400px] xl:max-w-none xl:shrink-0 xl:border-l xl:border-slate-200 xl:shadow-panel-l 2xl:w-[460px]"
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

            <p className="mt-1.5 font-mono text-[11px] font-semibold tracking-tight text-slate-400">
              {bid.codigo_seace}
            </p>
            <h2 className="mt-1 text-[15px] font-bold leading-snug text-slate-900">{bid.objeto}</h2>

            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
              <Icon name="building-2" className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{bid.entidad}</span>
              <span className="text-slate-300">·</span>
              <span className="shrink-0">{bid.region}</span>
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

      {/* Cuerpo compacto */}
      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin space-y-4 p-5">
        <ProcessFreshness bid={bid}/>
        <ParticipationGuide bid={bid} compact/>
        <AssessmentDetails bid={bid}/>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
          <Meta
            label="Valor estimado"
            value={bid.valor_estimado != null ? fmtPEN(bid.valor_estimado) : 'No disponible'}
          />
          <div className="bg-white p-3"><TenderDeadlines bid={bid} full/></div>
          <Meta
            label="Objeto contractual"
            value={`${bid.tipo_objeto || 'Servicios'} · ${bid.tipo_proceso || bid.modalidad || 'SEACE'}`}
          />
          <Meta
            label="Contenido oficial"
            value={`${bid.items?.length || 0} ítems · ${bid.documentos?.length || 0} docs`}
          />
        </dl>

        <section className="space-y-2 rounded-xl border border-slate-200 p-3" aria-label="Bases del proceso"><h3 className="text-xs font-bold text-slate-800">Bases oficiales</h3><BasesAccess bid={bid} all/></section>

        {bid.rubro && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-500">Rubro</span>
            <RubroBadge rubro={bid.rubro} />
          </div>
        )}

        {/* Top 3 puntos del Análisis IA */}
        {topMotivos.length > 0 && (
          <div className="relative overflow-hidden rounded-xl bg-ink-950 p-4">
            <div className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-brand-500/25 blur-2xl"></div>
            <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-300">
              <Icon name="sparkles" className="h-3.5 w-3.5" /> Clasificación por reglas
            </h3>
            <ul className="mt-2.5 space-y-2">
              {topMotivos.map((r, mIdx) => (
                <li key={mIdx} className="flex gap-2 text-xs leading-relaxed text-ink-200">
                  <span className="mt-0.5 shrink-0 text-emerald-400">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Para inspeccionar el desglose completo de ítems CUBSO, cronograma detallado, documentos descargables y payload OCDS, abre la ficha completa.
        </p>
      </div>

      {/* Footer sticky */}
      <div className="flex shrink-0 gap-2.5 border-t border-slate-200 bg-white px-5 py-3.5">
        <Link
          to={`/licitaciones/${bid.ocid}`}
          className="btn-primary flex-1 justify-center"
        >
          <Icon name="external-link" className="h-4 w-4" /> Abrir ficha completa
        </Link>
        <a
          href="https://prodapp2.seace.gob.pe/seacebus-uiwd-pub/buscadorConvocatorias/buscadorConvocatorias.xhtml"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary justify-center px-3"
          title="Abrir buscador público general del SEACE; no es la ficha individual"
        >
          <Icon name="gavel" className="h-4 w-4" /> SEACE
        </a>
      </div>
    </aside>
  )
}

