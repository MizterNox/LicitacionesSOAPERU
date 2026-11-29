// Fila de KPIs — métricas dinámicas e interactivas sobre state.convocatorias.

import { useApp } from '../../store/AppState.jsx'
import { Icon } from '../ui/Icon.jsx'
import {fmtPEN} from '../../utils/format.js'

export default function KpiRow() {
  const { state, dispatch } = useApp()
  const f = state.filters

  const summary=state.metrics
  const SUGERIDAS=summary?.clasificacion_ti?.TI??0
  const ALTA_RELEVANCIA=summary?.soaperu?.alta_relevancia??0
  const CIERRES_48H=summary?.cierres_48h??0
  const MOUNT=summary?.monto_total==null?'N/D':fmtPEN(summary.monto_total,2)

  const KPIS = [
    {
      label: 'Procesos en alcance',
      value: String(summary?.total_convocatorias??0),
      delta: `${summary?.vigentes??0} vigentes confirmados`,
      deltaCls: 'text-emerald-600',
      deltaIcon: 'trending-up',
      icon: 'inbox',
      iconCls: 'bg-emerald-50 text-emerald-600',
      dark: false,
    },
    {
      label: 'Procesos identificados como TI',
      value: String(SUGERIDAS),
      delta: f.soloRelevantesTI
        ? 'Filtro TI activo · clic para ver todas'
        : `${ALTA_RELEVANCIA} de alta afinidad (≥75 pts)`,
      deltaCls: 'text-emerald-300',
      deltaIcon: 'sparkles',
      icon: 'sparkles',
      iconCls: 'bg-brand-500/20 text-brand-300',
      dark: true,
      active: f.soloRelevantesTI,
      activeRing: 'ring-2 ring-brand-400',
      onClick: () => dispatch({ type: 'SET_FILTER', key: 'soloRelevantesTI', value: !f.soloRelevantesTI }),
      title: 'Filtrar procesos con evidencia tecnológica, de cualquier objeto contractual',
    },
    {
      label: 'Próximos cierres (48 h)',
      value: String(CIERRES_48H),
      delta: f.plazo === '48h'
        ? 'Filtro 48h activo · clic para quitar'
        : 'en todo el alcance · clic para filtrar',
      deltaCls: 'text-amber-600',
      deltaIcon: 'alert-triangle',
      icon: 'hourglass',
      iconCls: 'bg-amber-50 text-amber-600',
      dark: false,
      active: f.plazo === '48h',
      activeRing: 'ring-2 ring-amber-500 border-amber-300 bg-amber-50/30',
      onClick: () => dispatch({ type: 'SET_FILTER', key: 'plazo', value: f.plazo === '48h' ? 'todas' : '48h' }),
      title: 'Filtrar convocatorias que cierran en menos de 48 horas',
    },
    {
      label: 'Suma de montos conocidos',
      value: MOUNT,
      delta: `${summary?.montos_conocidos??0} de ${summary?.total_convocatorias??0} con monto PEN`,
      deltaCls: 'text-emerald-600',
      deltaIcon: 'trending-up',
      icon: 'banknote',
      iconCls: 'bg-slate-100 text-slate-500',
      dark: false,
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {KPIS.map((k) => {
        const baseCls = k.dark
          ? 'relative overflow-hidden rounded-xl border border-ink-800 bg-ink-950 p-4 shadow-card sm:p-5'
          : 'card p-4 sm:p-5'
        const interactiveCls = k.onClick
          ? `cursor-pointer text-left w-full transition-all hover:-translate-y-0.5 ${k.active ? k.activeRing : ''}`
          : ''

        const content = (
          <>
            {k.dark && <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-brand-500/25 blur-2xl"></div>}
            <div className="flex items-start justify-between gap-2">
              <p className={`text-[13px] font-medium ${k.dark ? 'text-ink-300' : 'text-slate-500'}`}>{k.label}</p>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${k.iconCls}`}>
                <Icon name={k.icon} className="h-4 w-4" />
              </span>
            </div>
            <p className={`mt-2.5 text-[26px] font-extrabold leading-none tracking-tight tabular-nums ${k.dark ? 'text-white' : 'text-slate-900'}`}>
              {state.isLoading?'…':k.value}
            </p>
            <p className={`mt-2.5 flex items-center gap-1 text-[11px] font-semibold ${k.deltaCls}`}>
              <Icon name={k.deltaIcon} className="h-3.5 w-3.5" />
              {k.delta}
            </p>
          </>
        )

        if (k.onClick) {
          return (
            <button
              key={k.label}
              type="button"
              onClick={k.onClick}
              title={k.title}
              aria-pressed={Boolean(k.active)}
              className={`${baseCls} ${interactiveCls}`}
            >
              {content}
            </button>
          )
        }

        return (
          <article key={k.label} className={baseCls}>
            {content}
          </article>
        )
      })}
    </div>
  )
}

