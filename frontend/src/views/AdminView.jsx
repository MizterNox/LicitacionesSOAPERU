// Panel de Administración exclusivo (rol: admin) — /admin
// Centraliza resumen operativo, categorías globales, sincronización SEACE/scoring y gestión de usuarios.

import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../store/AppState.jsx'
import { useAuth } from '../store/AuthContext.jsx'
import { adminApi, API_BASE_URL } from '../lib/api.js'
import { Icon } from '../components/ui/Icon.jsx'
import CollectorPanel from '../components/admin/CollectorPanel.jsx'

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
    sub: 'Adquisición de licencias, equipamiento informático, materiales e insumos.',
    icon: 'box',
    color: 'from-amber-500 to-orange-600',
    borderActive: 'border-amber-500/50 bg-amber-50/40',
  },
  Obras: {
    label: 'Obras',
    sub: 'Construcción civil, infraestructura pública, remodelación y mantenimiento vial.',
    icon: 'hammer',
    color: 'from-emerald-500 to-teal-600',
    borderActive: 'border-emerald-500/50 bg-emerald-50/40',
  },
}

export default function AdminView() {
  const { dispatch } = useApp()
  const { user: currentUser } = useAuth()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState('resumen') // 'resumen' | 'seace' | 'usuarios'
  const [loading, setLoading] = useState(true)
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [tipos, setTipos] = useState(['Servicios', 'Bienes', 'Obras'])
  const [cronStatus, setCronStatus] = useState(null)
  const [cronHistory, setCronHistory] = useState([])

  // Feedbacks
  const [savingTipos, setSavingTipos] = useState(false)
  const [tiposMessage, setTiposMessage] = useState(null)
  const [userFeedback, setUserFeedback] = useState(null)
  const [updatingUserId, setUpdatingUserId] = useState(null)

  // ETL & Scoring
  const [syncDays, setSyncDays] = useState(7)
  const [syncTarget, setSyncTarget] = useState('todos')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncFeedback, setSyncFeedback] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const usesRemoteApi = Boolean(API_BASE_URL)
  const lastCollectorRun = cronHistory.find((item) => item.origen === 'WINDOWS_COLLECTOR')
  const [uploadedPackage, setUploadedPackage] = useState(null)
  const [uploadLabel, setUploadLabel] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [isRecalculating, setIsRecalculating] = useState(false)
  const [recalcFeedback, setRecalcFeedback] = useState(null)

  const loadAdminData = useCallback(async () => {
    try {
      const [ov, usr, cfg, status, hist] = await Promise.all([
        adminApi.getOverview().catch(() => null),
        adminApi.getUsers().catch(() => []),
        adminApi.getTiposConfig().catch(() => null),
        adminApi.getCronStatus().catch(() => null),
        adminApi.getCronHistory(15).catch(() => []),
      ])
      if (ov) setOverview(ov)
      if (Array.isArray(usr)) setUsers(usr)
      if (cfg?.tipos_activos) {
        setTipos(cfg.tipos_activos)
        dispatch({ type: 'SET_TIPOS_CONFIG', payload: cfg.tipos_activos })
      }
      if (status) {
        setCronStatus(status)
        dispatch({ type: 'SET_CRON_STATUS', payload: status })
      }
      if (Array.isArray(hist)) setCronHistory(hist)
    } finally {
      setLoading(false)
    }
  }, [dispatch])

  useEffect(() => {
    loadAdminData()
  }, [loadAdminData])

  const handleToggleTipo = (t) => {
    setTipos((prev) => {
      if (prev.includes(t)) {
        if (prev.length === 1) return prev
        return prev.filter((item) => item !== t)
      }
      return [...prev, t]
    })
    setTiposMessage(null)
  }

  const handleSaveTipos = async () => {
    setSavingTipos(true)
    setTiposMessage(null)
    try {
      const data = await adminApi.saveTiposConfig(tipos)
      dispatch({ type: 'SET_TIPOS_CONFIG', payload: data.tipos_activos })
      setTiposMessage({ type: 'success', text: 'Categorías globales actualizadas para toda la plataforma.' })
      await loadAdminData()
    } catch (err) {
      setTiposMessage({ type: 'error', text: err.message || 'No se pudieron guardar las categorías.' })
    } finally {
      setSavingTipos(false)
    }
  }

  const handleTriggerManualSync = async () => {
    if (usesRemoteApi) return
    setIsSyncing(true)
    setSyncFeedback(null)
    try {
      const data = await adminApi.triggerEtl({objeto: syncTarget === 'todos' ? 'Todos' : syncTarget, dias_atras: Number(syncDays), max_pages: 1})
      const r = data?.resultado || {}
      setSyncFeedback({type:'success',text:
        `Consulta completada: ${r.total_nuevos || 0} nuevos, ${r.total_actualizados || 0} actualizados, ${r.total_ignorados || 0} sin cambios y ${r.total_invalidos || 0} descartados.${r.hay_mas ? ' Hay más procesos; esta consulta solo revisó hasta 20.' : ''}`})
      dispatch({type:'RETRY_FETCH'})
      await loadAdminData()
    } catch (err) {
      setSyncFeedback({ type: 'error', text: err.message || 'Error durante la sincronización SEACE.' })
    } finally {
      setIsSyncing(false)
    }
  }

  const handleJsonFile = async (event) => {
    const file = event.target.files?.[0]
    setUploadedPackage(null)
    setUploadLabel('')
    setUploadError('')
    if (!file) return
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('El archivo supera 2 MiB.')
      const data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
      if (!Array.isArray(data.records) || data.records.length < 1 || data.records.length > 20) {
        throw new Error('Selecciona un JSON OCDS con entre 1 y 20 records. Los archivos masivos no son compatibles con esta fase.')
      }
      setUploadedPackage({records:data.records,links:data.links,has_more:data.has_more})
      setUploadLabel(`${file.name} · ${data.records.length} procesos`)
    } catch (error) { setUploadError(error.message || 'No se pudo leer el archivo JSON.') }
  }

  const handleImportJson = async () => {
    if (!uploadedPackage || isSyncing) return
    setIsSyncing(true)
    setSyncFeedback(null)
    setUploadError('')
    try {
      const data = await adminApi.importOeceJson({package:uploadedPackage,objeto:syncTarget === 'todos' ? 'Todos' : syncTarget,dias_atras:Number(syncDays),max_pages:1})
      const r = data.resultado || {}
      setSyncFeedback({type:'success',text:`Archivo procesado: ${r.total_nuevos || 0} nuevos, ${r.total_actualizados || 0} actualizados y ${r.total_ignorados || 0} sin cambios.`})
      setUploadedPackage(null)
      setUploadLabel('')
      dispatch({type:'RETRY_FETCH'})
      await loadAdminData()
    } catch (error) { setUploadError(error.message || 'No se pudo importar el archivo.') }
    finally { setIsSyncing(false) }
  }

  const sampleEnd = new Date().toLocaleDateString('en-CA',{timeZone:'America/Lima'})
  const sampleStart = new Date(sampleEnd+'T12:00:00Z')
  sampleStart.setUTCDate(sampleStart.getUTCDate()-Number(syncDays))
  const sampleParams = new URLSearchParams({sourceId:'seace_v3',startDate:sampleStart.toISOString().slice(0,10),endDate:sampleEnd,size:'20',format:'json'})
  const sourceCategory = {Servicios:'services',Bienes:'goods',Obras:'works'}[syncTarget]
  if (sourceCategory) sampleParams.set('mainProcurementCategory',sourceCategory)
  const sampleUrl = 'https://contratacionesabiertas.oece.gob.pe/api/v1/recordsAfter?'+sampleParams.toString()

  const handleRecalculateScoring = async () => {
    setIsRecalculating(true)
    setRecalcFeedback(null)
    try {
      const data = await adminApi.recalculateScoring(true)
      const res = data?.resultado || {}
      setRecalcFeedback({
        type: 'success',
        text: `Clasificación actualizada: ${res.total_procesados || 0} procesos · ${res.clasificacion_ti?.TI ?? res.con_relevancia_mayor_cero ?? 0} TI · ${res.clasificacion_ti?.NO_TI ?? res.excluidos ?? 0} No TI · ${res.clasificacion_ti?.POR_REVISAR ?? 'sin total'} Por revisar.`,
      })
      await loadAdminData()
      dispatch({type:'RETRY_FETCH'})
    } catch (err) {
      setRecalcFeedback({ type: 'error', text: err.message || 'Error al recalcular clasificación.' })
    } finally {
      setIsRecalculating(false)
    }
  }

  const handleUpdateUser = async (targetUser, payload) => {
    setUpdatingUserId(targetUser.id)
    setUserFeedback(null)
    try {
      const res = await adminApi.updateUser(targetUser.id, payload)
      if (res?.user) {
        setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.user : u)))
        setUserFeedback({
          type: 'success',
          text: `Cuenta ${res.user.email} actualizada (${res.user.rol === 'admin' ? 'Administrador' : 'Usuario'} · ${res.user.activo ? 'Activa' : 'Inactiva'}).`,
        })
        const ov = await adminApi.getOverview().catch(() => null)
        if (ov) setOverview(ov)
      }
    } catch (err) {
      setUserFeedback({ type: 'error', text: err.message || 'No se pudo actualizar el usuario.' })
    } finally {
      setUpdatingUserId(null)
    }
  }

  const lastExec = cronStatus?.ultima_ejecucion

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 md:p-6">
      {/* Encabezado Principal */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink-950 text-brand-300 shadow-sm">
              <Icon name="shield" className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">Panel de Administración</h1>
              <p className="text-xs text-slate-500">
                Control operativo del sistema, sincronización SEACE, scoring TI y administración de cuentas.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="btn-secondary self-start sm:self-auto text-xs"
        >
          <Icon name="layout-dashboard" className="h-3.5 w-3.5" /> Ver Plataforma de Oportunidades
        </button>
      </div>

      {/* Pestañas del Panel Admin */}
      <div className="flex border-b border-slate-200 overflow-x-auto scroll-thin">
        {[
          { id: 'resumen', label: 'Resumen y Categorías Globales', icon: 'sliders' },
          { id: 'seace', label: 'Sincronización SEACE y Scoring', icon: 'clock' },
          { id: 'usuarios', label: `Gestión de Usuarios (${users.length})`, icon: 'users' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
              activeTab === tab.id
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon name={tab.icon} className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card p-12 text-center text-slate-400">
          <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          <p className="mt-2 text-xs font-semibold text-slate-600">Cargando panel administrativo...</p>
        </div>
      ) : (
        <>
          {/* TAB 1: RESUMEN Y CATEGORÍAS GLOBALES */}
          {activeTab === 'resumen' && (
            <div className="space-y-5">
              {/* KPIs operativos */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <article className="card p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-[13px] font-medium text-slate-500">Usuarios registrados</p>
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Icon name="users" className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-[26px] font-extrabold leading-none tabular-nums text-slate-900">
                    {overview?.usuarios_totales ?? users.length}
                  </p>
                  <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
                    {overview?.usuarios_activos ?? 0} activos · {overview?.administradores ?? 0} administradores
                  </p>
                </article>

                <article className="card p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-[13px] font-medium text-slate-500">Convocatorias activas</p>
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                      <Icon name="inbox" className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-[26px] font-extrabold leading-none tabular-nums text-slate-900">
                    {overview?.convocatorias_vigentes ?? 0}
                  </p>
                  <p className="mt-2.5 text-[11px] font-semibold text-emerald-600">
                    {overview?.menores_cuantia ?? 0} de menor cuantía (≤ 8 UIT)
                  </p>
                </article>

                <article className="relative overflow-hidden rounded-xl border border-ink-800 bg-ink-950 p-4 shadow-card sm:p-5">
                  <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-brand-500/25 blur-2xl" />
                  <div className="flex items-start justify-between">
                    <p className="text-[13px] font-medium text-ink-300">Oportunidades SOAPERU TI</p>
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500/20 text-brand-300">
                      <Icon name="sparkles" className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-[26px] font-extrabold leading-none tabular-nums text-white">
                    {overview?.oportunidades_ti ?? 0}
                  </p>
                  <p className="mt-2.5 text-[11px] font-semibold text-emerald-300">
                    de {overview?.total_convocatorias ?? 0} procesos totales indexados
                  </p>
                </article>

                <article className="card p-4 sm:p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-[13px] font-medium text-slate-500">Alertas y búsquedas</p>
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-600">
                      <Icon name="bell" className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-[26px] font-extrabold leading-none tabular-nums text-slate-900">
                    {overview?.filtros_guardados ?? 0}
                  </p>
                  <p className="mt-2.5 text-[11px] font-semibold text-amber-600">
                    {overview?.alertas_enviadas ?? 0} alertas registradas
                  </p>
                </article>
              </div>

              {/* Categorías Globales Habilitadas */}
              <div className="card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Categorías Globales Habilitadas en la Plataforma
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Define las categorías visibles en los filtros de la plataforma. La extracción se configura en la pestaña Sincronización SEACE.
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
                        className={`flex flex-col justify-between rounded-xl border p-4 cursor-pointer transition-all duration-200 ${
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
                            {active ? 'Habilitado' : 'Oculto'}
                          </span>
                        </div>
                        <div className="mt-3">
                          <h3 className="text-sm font-bold text-slate-800">{info.label}</h3>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{info.sub}</p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100/80 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                          <span>Disponible en plataforma</span>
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

                <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[11px] text-slate-400">
                    Debe permanecer al menos una categoría activa (por defecto Servicios para el enfoque TI).
                  </span>
                  <div className="flex items-center gap-3">
                    {tiposMessage && (
                      <span
                        className={`text-xs font-semibold ${
                          tiposMessage.type === 'success' ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {tiposMessage.text}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveTipos}
                      disabled={savingTipos}
                      className="btn-primary text-xs"
                    >
                      <Icon name="check" className="h-3.5 w-3.5" />
                      {savingTipos ? 'Guardando...' : 'Guardar Categorías Globales'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SINCRONIZACIÓN SEACE, SCORING Y BITÁCORA */}
          {activeTab === 'seace' && (
            <div className="space-y-5">
              <CollectorPanel />
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="card p-5 lg:col-span-2 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Icon name="sparkles" className="h-4 w-4 text-brand-600" />
                        {usesRemoteApi ? 'Actualización de datos OECE' : 'Sincronización Manual con SEACE'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        El recolector usa la configuración central. La importación alternativa por JSON admite una página de hasta 20 procesos.
                      </p>
                    </div>
                    <span className="chip bg-brand-50 text-brand-700 font-semibold text-[11px]">
                      Fuente oficial OECE
                    </span>
                  </div>

                  {usesRemoteApi && (
                    <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2" aria-label="Recolector programado en Windows">
                      <h3 className="text-sm font-bold text-slate-900">Recolector en tu equipo · 09:00 y 15:00, hora de Perú</h3>
                      <p className="text-xs text-slate-700">Windows consulta la API oficial y envía los datos a esta web. El equipo debe estar encendido, con Internet y tu sesión iniciada. El recolector actualizado lee los objetos, días y límite guardados arriba; cada página confirmada conserva el avance.</p>
                      <p className="text-xs text-slate-700">Para actualizar ahora, ejecuta <strong>Actualizar ahora.cmd</strong> en tu equipo. Después pulsa <strong>Actualizar historial</strong>. Este panel no inicia la tarea de Windows.</p>
                      <p className="text-xs text-slate-600">{lastCollectorRun ? `Última ejecución del recolector: ${new Date(lastCollectorRun.finalizado_en || lastCollectorRun.iniciado_en).toLocaleString('es-PE', {timeZone:'America/Lima'})} · ${lastCollectorRun.estado} · ${lastCollectorRun.total_extraidos || 0} procesos recibidos · ${lastCollectorRun.total_guardados || 0} cambios guardados.` : 'No hay cargas del recolector en el historial reciente. Comprueba su instalación en Windows.'}</p>
                      <button type="button" className="btn-secondary text-xs" disabled={isRefreshing} onClick={async()=>{setIsRefreshing(true);try{await loadAdminData();dispatch({type:'RETRY_FETCH'})}finally{setIsRefreshing(false)}}}>{isRefreshing ? 'Consultando historial...' : 'Actualizar historial'}</button>
                    </section>
                  )}

                  {usesRemoteApi && <p className="text-xs font-semibold text-slate-600">Importación alternativa por archivo: los filtros siguientes solo se aplican al JSON que cargues aquí.</p>}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="field-label mb-1">Rango de Días</label>
                      <select
                        value={syncDays}
                        onChange={(e) => setSyncDays(Number(e.target.value))}
                        className="field h-9 text-xs font-medium"
                      >
                        <option value={7}>Últimos 7 días (Recomendado)</option>
                        <option value={0}>Solo hoy</option>
                        <option value={15}>Últimos 15 días</option>
                        <option value={30}>Últimos 30 días</option>
                      </select>
                    </div>

                    <div>
                      <p className="field-label mb-1">Límite por ejecución</p>
                      <p className="text-xs text-slate-600">Una página · hasta 20 procesos · espera de 1 minuto entre consultas.</p>
                    </div>

                    <div>
                      <label className="field-label mb-1">Objeto Contractual</label>
                      <select
                        value={syncTarget}
                        onChange={(e) => setSyncTarget(e.target.value)}
                        className="field h-9 text-xs font-medium"
                      >
                        <option value="todos">Todos los objetos contractuales</option>
                        <option value="Servicios">Solo Servicios</option>
                        <option value="Bienes">Solo Bienes</option>
                        <option value="Obras">Solo Obras</option>
                      </select>
                    </div>
                  </div>

                  {syncFeedback && (
                    <div
                      className={`rounded-lg p-2.5 text-xs font-semibold ${
                        syncFeedback.type === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {syncFeedback.text}
                    </div>
                  )}

                  {!usesRemoteApi && <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                    <span className="text-[11px] text-slate-400">
                      Actualiza versiones recientes y evita duplicados por proceso.
                    </span>
                    <button
                      type="button"
                      onClick={handleTriggerManualSync}
                      disabled={isSyncing}
                      className="btn-primary text-xs"
                    >
                      <Icon name="sparkles" className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      {isSyncing ? 'Sincronizando...' : 'Importar hasta 20 procesos'}
                    </button>
                  </div>}

                  <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3" aria-label="Importar archivo JSON de OECE">
                    <h3 className="text-sm font-bold text-slate-900">Importar archivo JSON (opcional)</h3>
                    <p className="text-xs text-slate-600">Como alternativa al recolector, puedes abrir la muestra oficial, guardarla como JSON y cargarla aquí. Se aplican el rango de días y el objeto contractual del JSON manual seleccionados arriba; la configuración del recolector se guarda por separado.</p>
                    <a className="text-xs font-bold text-blue-700 underline" href={sampleUrl} target="_blank" rel="noopener noreferrer">1. Abrir muestra oficial de hasta 20 procesos</a>
                    <div>
                      <label className="field-label mb-1" htmlFor="oece-json-file">2. Seleccionar archivo JSON (máximo 2 MiB)</label>
                      <input id="oece-json-file" type="file" accept=".json,application/json" onChange={handleJsonFile} disabled={isSyncing} className="block w-full text-xs text-slate-600" />
                    </div>
                    {uploadLabel && <p className="text-xs text-slate-700">{uploadLabel}</p>}
                    {uploadError && <p role="alert" className="text-xs font-semibold text-red-700">{uploadError}</p>}
                    <button type="button" onClick={handleImportJson} disabled={!uploadedPackage || isSyncing} className="btn-primary text-xs">{isSyncing ? 'Procesando...' : '3. Importar archivo JSON'}</button>
                    <p className="text-[11px] text-slate-500">Solo administradores. La carga queda registrada como manual y no programa consultas automáticas.</p>
                  </section>

                  {/* Recálculo de Scoring */}
                  <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-brand-50/40 p-3 rounded-xl border border-brand-100">
                    <div>
                      <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Icon name="sparkles" className="h-3.5 w-3.5 text-brand-600" />
                        Clasificación y afinidad TI por reglas
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Recalcula TI, No TI o Por revisar, afinidad de 0 a 100, etiquetas y referencia UIT. No cambia montos ni avance del recolector.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRecalculateScoring}
                      disabled={isRecalculating}
                      className="btn-secondary text-xs self-start sm:self-auto font-bold border-brand-200 text-brand-800 hover:bg-brand-100"
                    >
                      <Icon name="sparkles" className={`h-3.5 w-3.5 ${isRecalculating ? 'animate-spin' : ''}`} />
                      {isRecalculating ? 'Recalculando...' : 'Recalcular clasificación y afinidad TI'}
                    </button>
                  </div>

                  {recalcFeedback && (
                    <div
                      className={`rounded-lg p-2.5 text-xs font-semibold ${
                        recalcFeedback.type === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {recalcFeedback.text}
                    </div>
                  )}
                </div>

                {/* Planificador Automático */}
                <div className="card p-5 space-y-3 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Icon name="clock" className="h-4 w-4 text-emerald-600" />
                        {usesRemoteApi ? 'Programación en Windows' : 'Planificador del servidor'}
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {usesRemoteApi ? 'Externo' : 'Desactivado'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex justify-between py-1 border-b border-slate-50">
                        <span className="text-slate-500">Horarios diarios:</span>
                        <span className="font-semibold text-slate-800">{usesRemoteApi ? '09:00 y 15:00 · Perú' : 'Sin tareas en el servidor'}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-50">
                        <span className="text-slate-500">Protección de datos:</span>
                        <span className="font-semibold text-emerald-700">Evita duplicados</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-500">Última ejecución:</span>
                        <span className="font-bold text-slate-900">
                          {lastExec?.iniciado_en
                            ? new Date(lastExec.iniciado_en).toLocaleString('es-PE', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'En espera'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-500 leading-relaxed border border-slate-100">
                    {usesRemoteApi ? 'La programación depende de Windows. La sección Comunicación del recolector muestra el último estado y horario recibidos; no comprueba si el equipo está encendido en este momento.' : 'La consulta directa se ejecuta en este equipo al pulsar el botón de importación. La tarea de Windows funciona de forma independiente.'}
                  </div>
                </div>
              </div>

              {/* Bitácora de Auditoría */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Icon name="file-text" className="h-4 w-4 text-brand-600" />
                      Bitácora de Sincronizaciones del Sistema
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Trazabilidad de las ejecuciones automáticas y manuales con los servidores del SEACE.
                    </p>
                  </div>
                  <button type="button" onClick={loadAdminData} className="btn-ghost h-8 text-xs px-2.5">
                    Refrescar
                  </button>
                </div>

                {cronHistory.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No se han registrado ejecuciones previas de sincronización.
                  </div>
                ) : (
                  <div className="overflow-x-auto scroll-thin">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="py-2.5 px-3">Fecha y Hora</th>
                          <th className="py-2.5 px-3">Modalidad</th>
                          <th className="py-2.5 px-3">Estado</th>
                          <th className="py-2.5 px-3">Rubros</th>
                          <th className="py-2.5 px-3 text-right">Extraídas</th>
                          <th className="py-2.5 px-3 text-right">Nuevas</th>
                          <th className="py-2.5 px-3 text-right">Actualizadas</th>
                          <th className="py-2.5 px-3 text-right">Preservadas</th>
                          <th className="py-2.5 px-3 text-right">Duración</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                        {cronHistory.map((item) => {
                          const d = new Date(item.iniciado_en)
                          const fStr = d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })
                          const hStr = d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                          const isOk = item.estado === 'COMPLETED'
                          const isPartial = item.estado === 'PARTIAL'
                          const isRunning = item.estado === 'RUNNING'
                          return (
                            <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="font-bold text-slate-900">{fStr}</span>
                                <span className="text-slate-400 ml-1.5">{hStr}</span>
                                {item.collector_version === 2 && <p className="mt-1 text-[10px] text-slate-500">{item.paginas} página(s) · {item.detalles_consultados} detalle(s) · {item.pendientes === 0 ? '0 pendientes' : 'pendientes sin total oficial'}</p>}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    item.tipo_ejecucion === 'AUTOMATICO'
                                      ? 'bg-blue-50 text-blue-700'
                                      : 'bg-purple-50 text-purple-700'
                                  }`}
                                >
                                  {item.tipo_ejecucion === 'AUTOMATICO' ? 'Automática' : 'Manual'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isOk ? 'bg-emerald-50 text-emerald-700' : isPartial ? 'bg-amber-50 text-amber-800' : isRunning ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-red-700'
                                  }`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${isOk ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                  {isOk ? (item.collector_version === 2 ? 'Recorrido completo' : 'Completada') : isPartial ? 'Parcial' : isRunning ? 'En curso' : item.estado}
                                </span>
                                {item.error && <p className="mt-1 text-[10px] text-red-700">{item.error}</p>}
                                {item.advertencias_detalle > 0 && <p className="mt-1 text-[10px] text-amber-800">{item.advertencias_detalle} detalle(s) sin ampliar.</p>}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex flex-wrap gap-1">
                                  {(item.objetos_procesados || []).map((obj) => (
                                    <span key={obj} className="chip bg-slate-100 text-slate-600 text-[10px]">
                                      {obj}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-slate-800">{item.total_extraidos}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-700">+{item.total_nuevos ?? '—'}</td>
                              <td className="py-2.5 px-3 text-right">{item.total_actualizados ?? '—'}</td>
                              <td className="py-2.5 px-3 text-right text-slate-500">{item.total_ignorados}</td>
                              <td className="py-2.5 px-3 text-right text-slate-500">
                                {item.duracion_segundos != null ? `${item.duracion_segundos}s` : '—'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: GESTIÓN DE USUARIOS */}
          {activeTab === 'usuarios' && (
            <div className="card p-5 space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Icon name="users" className="h-4 w-4 text-brand-600" />
                    Cuentas y Permisos de Acceso
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Asigna roles de administrador o usuario estándar y controla el estado de cada cuenta.
                  </p>
                </div>
                <span className="chip bg-slate-100 text-slate-600 font-bold">
                  {users.length} cuentas registradas
                </span>
              </div>

              {userFeedback && (
                <div
                  className={`rounded-lg p-2.5 text-xs font-semibold ${
                    userFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-800 border border-red-200'
                  }`}
                >
                  {userFeedback.text}
                </div>
              )}

              <div className="overflow-x-auto scroll-thin">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 px-3">Usuario</th>
                      <th className="py-2.5 px-3">Rol</th>
                      <th className="py-2.5 px-3">Estado</th>
                      <th className="py-2.5 px-3 text-right">Búsquedas</th>
                      <th className="py-2.5 px-3">Registro</th>
                      <th className="py-2.5 px-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => {
                      const isSelf = u.id === currentUser?.id
                      const busy = updatingUserId === u.id
                      const initials = (u.nombre || u.email || 'US')
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()
                      const createdStr = u.creado_en
                        ? new Date(u.creado_en).toLocaleDateString('es-PE', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })
                        : '—'

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-700">
                                {initials}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 truncate">{u.nombre}</span>
                                  {isSelf && (
                                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">
                                      Tú
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <select
                              aria-label={`Rol de ${u.email}`}
                              value={u.rol}
                              disabled={isSelf || busy}
                              onChange={(e) => handleUpdateUser(u, { rol: e.target.value })}
                              className="field h-8 w-36 text-xs font-semibold disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                            >
                              <option value="user">Usuario</option>
                              <option value="admin">Administrador</option>
                            </select>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                u.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${u.activo ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                              {u.activo ? 'Activa' : 'Inactiva'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-slate-700">
                            {u.filtros_guardados ?? 0}
                          </td>
                          <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap">{createdStr}</td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              disabled={isSelf || busy}
                              onClick={() => handleUpdateUser(u, { activo: !u.activo })}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                u.activo
                                  ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                  : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                              title={isSelf ? 'No puedes desactivar tu propia cuenta' : undefined}
                            >
                              {u.activo ? 'Desactivar' : 'Reactivar'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
