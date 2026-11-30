import {useApp} from '../../store/AppState.jsx'
import {toApiFilters} from '../../lib/query.js'
import {Link} from 'react-router-dom'
import { useState, useEffect } from 'react'
import { tendersApi } from '../../lib/api.js'
import { fmtPEN } from '../../utils/format.js'
import { Icon } from '../ui/Icon.jsx'
import { MonthlyVolumeChart } from './MonthlyVolumeChart.jsx'
import { RubroDonutChart } from './RubroDonutChart.jsx'
import { AmountTrendChart } from './AmountTrendChart.jsx'
import { TopEntitiesTable } from './TopEntitiesTable.jsx'

function MetricKpiCard({ title, value, subtitle, icon, iconColor, bgIcon }) {
  return (
    <div className="analytics-metric card flex min-w-0 items-start justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
        <p className="break-words text-lg font-extrabold text-slate-900 mt-1 tabular-nums">{value}</p>
        {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      <span className={`hidden h-9 w-9 shrink-0 place-items-center 2xl:grid rounded-xl ${bgIcon} ${iconColor}`}>
        <Icon name={icon} className="h-5 w-5" />
      </span>
    </div>
  )
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      {/* KPIs Skeleton */}
      <div className="analytics-metrics">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card h-24 bg-slate-100/60 rounded-xl" />
        ))}
      </div>
      {/* Charts Skeleton */}
      <div className="analytics-chart-grid">
        <div className="card h-96 analytics-chart-main bg-slate-100/60 rounded-xl" />
        <div className="card h-96 bg-slate-100/60 rounded-xl" />
      </div>
      <div className="analytics-chart-grid">
        <div className="card h-80 analytics-chart-main bg-slate-100/60 rounded-xl" />
        <div className="card h-80 bg-slate-100/60 rounded-xl" />
      </div>
    </div>
  )
}

export function AnalyticsView() {
  const {state}=useApp()
  const filterKey=JSON.stringify(toApiFilters(state))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [summary, setSummary] = useState(null)
  const [monthlyData, setMonthlyData] = useState([])
  const [grupos, setGrupos] = useState([])
  const [groupBy, setGroupBy] = useState('tipo') // 'tipo' | 'rubro'
  const [meses, setMeses] = useState(12)

  const loadData = async (signal) => {
    setLoading(true)
    setError(null)
    try {
      const [sumRes, monthRes] = await Promise.all([
        tendersApi.getMetricsSummary(JSON.parse(filterKey),signal),
        tendersApi.getMonthlyMetrics(meses, groupBy,JSON.parse(filterKey),signal),
      ])
      if(signal?.aborted)return
      setSummary(sumRes)
      setMonthlyData(monthRes.data || [])
      setGrupos(monthRes.grupos || [])
    } catch (err) {
      if(signal?.aborted)return
      console.error('Error al cargar analítica:', err)
      setError(err.message || 'No se pudieron cargar las métricas')
    } finally {
      if(!signal?.aborted)setLoading(false)
    }
  }

  // Recargar al cambiar periodo o agrupación
  useEffect(() => {
    const controller=new AbortController()
    loadData(controller.signal)
    return ()=>controller.abort()
  }, [meses, groupBy,filterKey,state.retryTick])

  if (loading && !summary) {
    return (
      <div className="page-shell analytics-page">
        <AnalyticsSkeleton />
      </div>
    )
  }

  return (
    <div className="page-shell analytics-page">
      {/* Header de la vista */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Analítica de Contrataciones Públicas
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Mismos filtros y búsqueda de Oportunidades. Sumas y promedio solo sobre montos conocidos en PEN; incluyen estados sin vigencia confirmada.
          </p>
        </div>
        <button
          onClick={()=>loadData()}
          disabled={loading}
          className="btn-secondary self-start text-xs"
        >
          <Icon name="clock" className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar métricas
        </button>
      </div>

      <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">La suma de vigentes confirmados se informa por separado. Los gráficos aplican además su periodo mensual. <Link to="/dashboard" className="font-bold text-brand-700 underline">Editar filtros en Oportunidades</Link></p>
      {/* Alerta de error si ocurre */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Icon name="alert-triangle" className="h-4 w-4 flex-shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
          <button onClick={()=>loadData()} className="font-bold underline ml-4">
            Reintentar
          </button>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="analytics-metrics">
          <MetricKpiCard
            title="Convocatorias Analizadas"
            value={summary.total_convocatorias.toLocaleString()}
            subtitle={`${summary.vigentes} vigentes confirmados`}
            icon="file-text"
            iconColor="text-brand-600"
            bgIcon="bg-brand-50"
          />
          <MetricKpiCard
            title="Suma de montos conocidos"
            value={summary.monto_total==null?'N/D':fmtPEN(summary.monto_total,2)}
            subtitle={`${summary.montos_conocidos} de ${summary.total_convocatorias} con monto PEN`}
            icon="banknote"
            iconColor="text-emerald-600"
            bgIcon="bg-emerald-50"
          />
          <MetricKpiCard
            title="Promedio de montos conocidos"
            value={summary.ticket_promedio==null?'N/D':fmtPEN(summary.ticket_promedio,2)}
            subtitle={`${summary.montos_conocidos} con monto; ${summary.montos_desconocidos} desconocidos excluidos`}
            icon="trending-up"
            iconColor="text-sky-600"
            bgIcon="bg-sky-50"
          />
          <MetricKpiCard
            title="Cobertura del monto"
            value={`${summary.cobertura_montos}%`}
            subtitle={`${summary.montos_desconocidos} procesos con monto desconocido`}
            icon="sparkles"
            iconColor="text-indigo-600"
            bgIcon="bg-indigo-50"
          />
        </div>
      )}

      {summary&&<p className="text-xs text-slate-600">TI: {summary.clasificacion_ti?.TI??0} · No TI: {summary.clasificacion_ti?.NO_TI??0} · Por revisar: {summary.clasificacion_ti?.POR_REVISAR??0}. Vigentes confirmados: {summary.vigentes}; suma conocida: {summary.monto_vigentes_confirmados==null?'N/D':fmtPEN(summary.monto_vigentes_confirmados,2)} ({summary.montos_conocidos_vigentes} con monto).</p>}
      {/* Fila 1 de gráficos: Gráfico temporal apilado + Dona de Rubros */}
      <div className="analytics-chart-grid">
        <div className="analytics-chart-main">
          <MonthlyVolumeChart
            data={monthlyData}
            grupos={grupos}
            groupBy={groupBy}
            onGroupByChange={setGroupBy}
            meses={meses}
            onMesesChange={setMeses}
          />
        </div>
        <div>
          <RubroDonutChart data={summary?.top_rubros || []} />
        </div>
      </div>

      {/* Fila 2 de gráficos: Tendencia de montos + Ranking de Entidades */}
      <div className="analytics-chart-grid">
        <div className="analytics-chart-main">
          <AmountTrendChart data={monthlyData} />
        </div>
        <div>
          <TopEntitiesTable entidades={summary?.top_entidades || []} />
        </div>
      </div>
    </div>
  )
}
