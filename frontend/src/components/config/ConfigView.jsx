import {uitInfo} from '../../../../shared/procurement.js'
// Vista de Preferencias del Usuario (/config)
// Permite personalizar categorías visibles (Servicios, Bienes, Obras) y filtros iniciales del tablero.
// La gestión técnica (SEACE, scoring, cron y usuarios) vive exclusivamente en /admin.

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../store/AppState.jsx'
import { useAuth } from '../../store/AuthContext.jsx'
import { Icon } from '../ui/Icon.jsx'

const TIPOS_INFO = {
  Servicios: {
    label: 'Servicios',
    sub: 'Consultorías, servicios TI, mantenimiento, asesorías y soporte técnico.',
    icon: 'briefcase',
    color: 'from-blue-500 to-indigo-600',
    borderActive: 'border-blue-500/50 bg-blue-50/40',
  },
  Bienes: {
    label: 'Bienes',
    sub: 'Adquisición de licencias, equipamiento informático, suministros y materiales.',
    icon: 'box',
    color: 'from-amber-500 to-orange-600',
    borderActive: 'border-amber-500/50 bg-amber-50/40',
  },
  Obras: {
    label: 'Obras',
    sub: 'Construcción civil, infraestructura vial, remodelación y edificaciones públicas.',
    icon: 'hammer',
    color: 'from-emerald-500 to-teal-600',
    borderActive: 'border-emerald-500/50 bg-emerald-50/40',
  },
}

export default function ConfigView() {
  const { state, dispatch } = useApp()
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()

  const [tipos, setTipos] = useState(
    Array.isArray(state.tiposConfig) && state.tiposConfig.length > 0
      ? state.tiposConfig
      : ['Servicios', 'Bienes', 'Obras']
  )
  const [defaultSoloMenores, setDefaultSoloMenores] = useState(Boolean(state.filters.soloMenores))
  const [defaultSoloTI, setDefaultSoloTI] = useState(Boolean(state.filters.soloRelevantesTI))
  const [defaultObjeto, setDefaultObjeto] = useState(state.filters.tipoObjeto || 'Servicios')
  const [saveMessage, setSaveMessage] = useState(null)

  useEffect(() => {
    if (Array.isArray(state.tiposConfig) && state.tiposConfig.length > 0) {
      setTipos(state.tiposConfig)
    }
  }, [state.tiposConfig])

  const handleToggleTipo = (t) => {
    setTipos((prev) => {
      if (prev.includes(t)) {
        if (prev.length === 1) return prev
        const next = prev.filter((item) => item !== t)
        if (defaultObjeto === t) {
          setDefaultObjeto(next[0])
        }
        return next
      }
      return [...prev, t]
    })
    setSaveMessage(null)
  }

  const handleSavePreferences = () => {
    const validObjeto =
      defaultObjeto === 'todos'
        ? tipos.length > 1
          ? 'todos'
          : tipos[0]
        : tipos.includes(defaultObjeto)
        ? defaultObjeto
        : tipos[0]

    dispatch({ type: 'SET_TIPOS_CONFIG', payload: tipos })
    dispatch({ type: 'SET_FILTER', key: 'tipoObjeto', value: validObjeto })
    dispatch({ type: 'SET_FILTER', key: 'soloMenores', value: defaultSoloMenores })
    dispatch({ type: 'SET_FILTER', key: 'soloRelevantesTI', value: defaultSoloTI })
    setSaveMessage({
      type: 'success',
      text: 'Preferencias aplicadas correctamente a tu tablero de oportunidades.',
    })
  }

  return (
    <div className="mx-auto max-w-[1160px] space-y-5 p-4 md:p-6">
      {/* Encabezado Principal */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-600">
              <Icon name="sliders" className="h-4 w-4" />
            </span>
            Preferencias de Búsqueda
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Personaliza las categorías visibles y los filtros iniciales para <strong className="text-slate-700">{user?.email}</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="btn-secondary self-start sm:self-auto text-xs"
        >
          <Icon name="layout-dashboard" className="h-3.5 w-3.5" /> Volver a Oportunidades
        </button>
      </div>

      {/* Categorías de Interés */}
      <section className="card p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Categorías de Contratación de Interés
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Elige los objetos contractuales que quieres mostrar en tu selector rápido del tablero.
            </p>
          </div>
          <span className="chip bg-brand-50 text-brand-700 font-bold">
            {tipos.length} de 3 activas
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Object.entries(TIPOS_INFO).map(([key, info]) => {
            const active = tipos.includes(key)
            return (
              <div
                key={key}
                onClick={() => handleToggleTipo(key)}
                className={`group relative flex flex-col justify-between rounded-xl border p-4 cursor-pointer transition-all duration-200 ${
                  active
                    ? `${info.borderActive} shadow-sm ring-1 ring-brand-500/20`
                    : 'border-slate-200 bg-white hover:border-slate-300 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className={`grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br ${info.color} text-white shadow-sm`}>
                    <Icon name={info.icon} className="h-4 w-4" />
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {active ? 'Visible' : 'Oculto'}
                  </span>
                </div>

                <div className="mt-3">
                  <h3 className="text-sm font-bold text-slate-800">{info.label}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{info.sub}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100/80 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Incluir en mi vista</span>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => handleToggleTipo(key)}
                    onClick={(e) => e.stopPropagation()}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Enfoque inicial del tablero */}
      <section className="card p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-sm font-bold text-slate-900">Enfoque Inicial del Tablero</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Define cómo quieres que se filtre la lista de oportunidades al trabajar.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 cursor-pointer hover:border-emerald-300 transition-colors">
            <div>
              <p className="text-xs font-bold text-slate-800">Solo modalidades menores confirmadas</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Exige modalidad menor indicada por la fuente. Referencia {uitInfo().year}: 8 UIT {uitInfo().limit==null?'sin configurar':`S/ ${uitInfo().limit.toLocaleString('es-PE')}`}; un monto bajo no confirma la modalidad.
              </p>
            </div>
            <input
              type="checkbox"
              checked={defaultSoloMenores}
              onChange={(e) => {
                setDefaultSoloMenores(e.target.checked)
                setSaveMessage(null)
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 cursor-pointer hover:border-indigo-300 transition-colors">
            <div>
              <p className="text-xs font-bold text-slate-800">Solo Oportunidades Relevantes TI</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Filtra directamente licitaciones con afinidad tecnológica.
              </p>
            </div>
            <input
              type="checkbox"
              checked={defaultSoloTI}
              onChange={(e) => {
                setDefaultSoloTI(e.target.checked)
                setSaveMessage(null)
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
          </label>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
            <label htmlFor="pref-default-objeto" className="text-xs font-bold text-slate-800 block">
              Categoría seleccionada al inicio
            </label>
            <select
              id="pref-default-objeto"
              value={defaultObjeto}
              onChange={(e) => {
                setDefaultObjeto(e.target.value)
                setSaveMessage(null)
              }}
              className="field mt-2 h-8 text-xs font-semibold"
            >
              {tipos.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              {tipos.length > 1 && <option value="todos">Todas las habilitadas</option>}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100">
          <span className="text-[11px] text-slate-400">
            Puedes cambiar estos filtros en cualquier momento desde la barra superior de Oportunidades.
          </span>
          <div className="flex items-center gap-3">
            {saveMessage && (
              <span className="text-xs font-semibold text-emerald-600">{saveMessage.text}</span>
            )}
            <button
              type="button"
              onClick={handleSavePreferences}
              className="btn-primary text-xs"
            >
              <Icon name="check" className="h-3.5 w-3.5" />
              Guardar Preferencias
            </button>
          </div>
        </div>
      </section>

      {/* Atajo discreto al Panel Admin solo para administradores */}
      {isAdmin && (
        <section className="flex flex-col gap-3 rounded-xl border border-brand-200/70 bg-brand-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink-950 text-brand-300">
              <Icon name="shield" className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">Herramientas de Administración</p>
              <p className="text-[11px] text-slate-600">
                La sincronización SEACE, el recálculo de scoring, las categorías globales y la gestión de usuarios se encuentran en el Panel Admin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="btn-secondary self-start sm:self-auto text-xs border-brand-200 text-brand-700 hover:bg-brand-100"
          >
            <Icon name="shield" className="h-3.5 w-3.5" /> Abrir Panel Admin
          </button>
        </section>
      )}
    </div>
  )
}

