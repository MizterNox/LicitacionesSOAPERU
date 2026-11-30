import {advancedFilterCount} from '../../lib/query.js'
import {uitInfo} from '../../../../shared/procurement.js'
// Filtros colapsables — conectados reactivamente con PostgreSQL y la API Express.
// Cada control es "controlado": value ← state, onChange → dispatch(SET_FILTER).

import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp, getTodayDateString } from '../../store/AppState.jsx'
import { useAuth } from '../../store/AuthContext.jsx'
import { Icon } from '../ui/Icon.jsx'
import { SaveFilterModal } from './SaveFilterModal.jsx'

const TIPOS = ['Todos', 'LP', 'CP', 'MS', 'AS', 'MC']
const PLAZOS = [
  ['todas', 'Cualquier plazo'],
  ['hoy', 'Cierra hoy'],
  ['48h', 'Próximas 48 horas'],
  ['7d', 'Próximos 7 días'],
  ['sin_confirmar', 'Sin plazo confirmado'],
]

const SOAPERU_CHIPS = [
  { id: 'todas', label: 'Todas las Líneas' },
  { id: 'ERP_ODOO', label: 'Odoo ERP' },
  { id: 'BI_ANALITICA', label: 'Power BI' },
  { id: 'CIBERSEGURIDAD', label: 'Kaspersky' },
  { id: 'BACKUP_CONTINUIDAD', label: 'Veeam Backup' },
  { id: 'MICROSOFT_CLOUD', label: 'Microsoft 365' },
  { id: 'FACTURACION_ELECTRONICA', label: 'Facturación SUNAT' },
  { id: 'DESARROLLO_SOFTWARE', label: 'Desarrollo Software' },
]

function Chevron() {
  return <Icon name="chevron-down" className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
}

export default function FilterBar() {
  const { state, dispatch } = useApp()
  const { user, openAuthModal } = useAuth()
  const navigate = useNavigate()
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)
  const f = state.filters
  const convocatorias = state.convocatorias || []
  const set = (key, value) => dispatch({ type: 'SET_FILTER', key, value })

  const enabledTipos = useMemo(() => {
    const cfg = Array.isArray(state.tiposConfig) && state.tiposConfig.length > 0
      ? state.tiposConfig
      : ['Servicios', 'Bienes', 'Obras']
    const ordered = ['Servicios', 'Bienes', 'Obras'].filter((t) => cfg.includes(t))
    return ordered.length > 1 ? [...ordered, 'todos'] : ordered
  }, [state.tiposConfig])

  const entities = useMemo(() => {
    const s = new Set(convocatorias.map((c) => c.entidad).filter(Boolean))
    return Array.from(s).sort()
  }, [convocatorias])

  const regions = useMemo(() => {
    const s = new Set(convocatorias.map((c) => c.region).filter(Boolean))
    return Array.from(s).sort()
  }, [convocatorias])

  const advancedActive=advancedFilterCount(f)

  return (
    <section className="card overflow-hidden" aria-label="Filtros de búsqueda">
      <div className="flex flex-wrap items-end gap-5 border-b border-slate-100 bg-white p-4">
        <div role="group" aria-labelledby="object-filter-label" className="space-y-2">
          <p id="object-filter-label" className="field-label">Objeto contractual</p>
          <div className="flex flex-wrap gap-1">{enabledTipos.map(cat=><button key={cat} type="button" aria-pressed={f.tipoObjeto===cat} onClick={()=>set('tipoObjeto',cat)} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${f.tipoObjeto===cat?'border-brand-600 bg-brand-600 text-white':'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>{cat==='todos'?'Todos':cat}</button>)}</div>
        </div>
        <label htmlFor="f-especialidad" className="min-w-[180px] space-y-2"><span className="field-label">Especialidad</span>
          <select id="f-especialidad" className="field h-9 text-xs" value={f.especialidad||(f.soloRelevantesTI?'TI':'todos')} onChange={event=>set('especialidad',event.target.value)}>
            <option value="todos">Todas las especialidades</option><option value="TI">TI</option><option value="NO_TI">No TI</option><option value="POR_REVISAR">Por revisar</option>
          </select>
        </label>
        <button type="button" onClick={()=>navigate('/config')} className="icon-btn" title="Configurar categorías habilitadas" aria-label="Configurar categorías habilitadas"><Icon name="settings" className="h-4 w-4"/></button>
        <p className="w-full text-[11px] text-slate-500">Servicios, Bienes y Obras describen el objeto. TI, No TI y Por revisar describen su contenido tecnológico; ambos filtros se combinan.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2">
        <button type="button" aria-pressed={f.soloMenores} onClick={()=>dispatch({type:'TOGGLE_SOLO_MENORES'})} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${f.soloMenores?'border-emerald-600 bg-emerald-600 text-white':'border-slate-200 bg-white text-slate-700'}`} title="Solo modalidad menor indicada por la fuente; el monto bajo no la confirma">Menores confirmados</button>
        <label className="space-y-1"><span className="field-label">Qué cierre buscar</span><select aria-label="Qué cierre buscar" className="field h-9 text-xs" value={f.cierreTipo||'ofertas'} onChange={event=>set('cierreTipo',event.target.value)}><option value="ofertas">Ofertas</option><option value="consultas">Consultas</option></select></label>
        <label className="space-y-1"><span className="field-label">Cuándo cierra</span><select aria-label="Cuándo cierra" className="field h-9 text-xs" value={f.plazo} onChange={event=>set('plazo',event.target.value)}>{PLAZOS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <p className="w-full text-[11px] text-slate-500">Los próximos cierres excluyen fechas vencidas y procesos con estado terminal confirmado. Cualquier plazo incluye fechas desconocidas. Horarios de Perú.</p>
        {f.cierreTipo!=='consultas'&&state.metrics?.diagnostics?.plazos?.ofertas?.con_fecha===0&&<p className="w-full rounded bg-amber-50 p-2 text-xs text-amber-900">No hay cierres de ofertas confirmados en los datos guardados. Puedes seleccionar Consultas para revisar sus cierres; son etapas distintas.</p>}
        {f.soloMenores&&<span className="text-[11px] text-slate-500">Referencia {uitInfo().year}: 8 UIT {uitInfo().limit==null?'sin configurar':`S/ ${uitInfo().limit.toLocaleString('es-PE')}`}</span>}
      </div>

      <div className="flex items-center gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => dispatch({ type: 'TOGGLE_FILTERS' })}
          aria-expanded={state.filtersOpen}
          className="flex items-center gap-2 text-[13px] font-bold text-slate-700 hover:text-slate-900 transition-colors"
        >
          <Icon name="sliders" className="h-4 w-4 text-brand-600" /> Filtros Avanzados
          {advancedActive > 0 ? (
            <span className="chip bg-brand-50 text-brand-700">
              {advancedActive} activo{advancedActive > 1 ? 's' : ''}
            </span>
          ) : null}
          {state.isLoading && (
            <span className="text-xs text-brand-600 animate-pulse font-medium">· Actualizando convocatorias...</span>
          )}
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthModal('login')
              } else {
                setIsSaveModalOpen(true)
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors shadow-xs"
            title="Guardar los criterios de esta búsqueda"
            id="btn-guardar-busqueda"
          >
            <Icon name="bell" className="h-3.5 w-3.5 text-amber-600" />
            <span className="hidden sm:inline">Guardar búsqueda</span>
          </button>

          <button onClick={() => dispatch({ type: 'CLEAR_FILTERS' })} className="btn-ghost h-8 px-2 text-xs">
            Restablecer
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'TOGGLE_FILTERS' })}
            className="icon-btn h-8 w-8"
            title={state.filtersOpen ? 'Plegar filtros' : 'Expandir filtros'}
            aria-expanded={state.filtersOpen}
          >
            <Icon name="chevron-down" className={`h-4 w-4 transition-transform duration-200 ${state.filtersOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {state.filtersOpen && (
        <div className="border-t border-slate-100 bg-slate-50/70 p-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label htmlFor="f-linea" className="field-label">Línea SOAPERU (opcional)</label>
              <select id="f-linea" className="field h-9 text-xs" value={f.primaryTag||'todas'} onChange={event=>set('primaryTag',event.target.value)}>{SOAPERU_CHIPS.map(chip=><option key={chip.id} value={chip.id}>{chip.label}</option>)}</select>
            </div>
            {/* Rubro */}
            <div>
              <label htmlFor="f-rubro" className="field-label flex items-center gap-1.5">
                <Icon name="tag" className="h-3 w-3 text-brand-600" /> Rubro
              </label>
              <div className="relative">
                <select
                  id="f-rubro"
                  value={f.rubro || 'todos'}
                  onChange={(e) => set('rubro', e.target.value)}
                  className="field appearance-none pr-8 font-medium text-xs text-slate-800"
                >
                  <option value="todos">Todos los Rubros</option>
                  {(state.rubrosList || []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} ({r.total})
                    </option>
                  ))}
                </select>
                <Chevron />
              </div>
            </div>

            {/* Estado (Vigente / Finalizado / Todos) */}
            <div>
              <label htmlFor="f-estado" className="field-label">Estado de Convocatoria</label>
              <div className="relative">
                <select id="f-estado" value={f.estado} onChange={(e) => set('estado', e.target.value)} className="field appearance-none pr-8 font-medium">
                  <option value="Vigente">Solo Vigentes (Activas)</option>
                  <option value="todos">Todos los Estados</option>
                  <option value="Finalizado">Finalizados</option>
                </select>
                <Chevron />
              </div>
            </div>

            {/* Fecha de publicación (Calendario por defecto Hoy) */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="f-fecha" className="field-label mb-1">Fecha de Publicación</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => set('fecha', getTodayDateString())}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                      f.fecha === getTodayDateString()
                        ? 'bg-brand-100 text-brand-700'
                        : 'text-slate-400 hover:bg-slate-200/60 hover:text-slate-600'
                    }`}
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    onClick={() => set('fecha', 'todos')}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                      f.fecha === 'todos'
                        ? 'bg-brand-100 text-brand-700'
                        : 'text-slate-400 hover:bg-slate-200/60 hover:text-slate-600'
                    }`}
                  >
                    Todos
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  id="f-fecha"
                  type="date"
                  value={f.fecha === 'todos' ? '' : f.fecha}
                  onChange={(e) => set('fecha', e.target.value || 'todos')}
                  className="field h-9 text-xs font-semibold text-slate-700"
                />
              </div>
            </div>

            {/* Tipo de proceso (LP, CP, AS...) */}
            <div>
              <span className="field-label">Tipo de Proceso</span>
              <div className="flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                {TIPOS.map((t) => (
                  <button
                    key={t}
                    onClick={() => set('tipo', t)}
                    className={`h-7 flex-1 rounded-md text-xs font-bold transition-colors ${
                      f.tipo === t ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Entidad compradora */}
            <div>
              <label htmlFor="f-entidad" className="field-label">Entidad Compradora</label>
              <div className="relative">
                <select id="f-entidad" value={f.entidad} onChange={(e) => set('entidad', e.target.value)} className="field appearance-none pr-8">
                  <option value="todas">Todas las Entidades</option>
                  {entities.map((ent) => (
                    <option key={ent} value={ent}>{ent}</option>
                  ))}
                </select>
                <Chevron />
              </div>
            </div>

            {/* Región */}
            <div>
              <label htmlFor="f-region" className="field-label">Región</label>
              <div className="relative">
                <select id="f-region" value={f.region} onChange={(e) => set('region', e.target.value)} className="field appearance-none pr-8">
                  <option value="todas">Todas las Regiones</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <Chevron />
              </div>
            </div>

            {/* Rango de valor estimado */}
            <div>
              <span className="field-label">Valor Estimado (S/)</span>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">S/</span>
                  <input type="number" min="0" placeholder="Min" value={f.valorMin} onChange={(e) => set('valorMin', e.target.value)} className="field h-9 pl-7 text-xs" />
                </div>
                <span className="text-slate-300">–</span>
                <div className="relative flex-1">
                  <input type="number" min="0" placeholder="Máx" value={f.valorMax} onChange={(e) => set('valorMax', e.target.value)} className="field h-9 text-xs" />
                </div>
              </div>
            </div>



          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2 text-[11px] text-slate-400">
            <span>Base de datos oficial de contrataciones del Estado (SEACE / OECE)</span>
            <span>{convocatorias.length} procesos en vista</span>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-200 sm:hidden">
            <button
              type="button"
              onClick={() => dispatch({ type: 'TOGGLE_FILTERS' })}
              className="btn-primary w-full h-8.5 text-xs justify-center shadow-sm"
            >
              Ver {convocatorias.length} resultados
            </button>
          </div>
        </div>
      )}

      <SaveFilterModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        currentFilters={f}
        query={state.query}
      />
    </section>
  )
}
