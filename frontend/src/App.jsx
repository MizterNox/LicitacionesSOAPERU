// App: Conexión reactiva global con la API Express y renderizado de rutas.

import { useEffect } from 'react'
import { useApp } from './store/AppState.jsx'
import AppRoutes from './routes/AppRoutes.jsx'
import {toApiFilters} from './lib/query.js'

const API_BASE_URL = import.meta.env.VITE_API_URL || ''

export default function App() {
  const { state, dispatch } = useApp()
  const filterKey=JSON.stringify(toApiFilters(state))

  // 1. Cargar estado inicial de sincronización de cron, tipos activos y lista de rubros
  useEffect(() => {
    const fetchCronAndConfig = async () => {
      try {
        const resStatus = await fetch(`${API_BASE_URL}/api/v1/cron/status`)
        if (resStatus.ok) {
          const dataStatus = await resStatus.json()
          dispatch({ type: 'SET_CRON_STATUS', payload: dataStatus })
        }
        const resTipos = await fetch(`${API_BASE_URL}/api/v1/settings/tipos`)
        if (resTipos.ok) {
          const dataTipos = await resTipos.json()
          if (dataTipos.tipos_activos) {
            dispatch({ type: 'SET_TIPOS_CONFIG', payload: dataTipos.tipos_activos })
          }
        }
        const resRubros = await fetch(`${API_BASE_URL}/api/v1/rubros`)
        if (resRubros.ok) {
          const dataRubros = await resRubros.json()
          dispatch({ type: 'SET_RUBROS_LIST', payload: dataRubros })
        }
      } catch (e) {
        console.warn('No se pudo precargar estado de cron/settings/rubros:', e)
      }
    }
    fetchCronAndConfig()
  }, [dispatch, state.retryTick])

  // 2. HOOK REACTIVO: Consume dinámicamente @app.get('/api/licitaciones') ante cambios de filtros
  useEffect(() => {
    const controller = new AbortController()
    const fetchLicitaciones = async () => {
      dispatch({ type: 'SET_LOADING', payload: true })
      try {
        const params = new URLSearchParams({...JSON.parse(filterKey),include_summary:'true'})

        const url = `${API_BASE_URL}/api/licitaciones?${params.toString()}`
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP Error ${res.status}`)
        const data = await res.json()

        if(!Array.isArray(data.convocatorias)||!data.summary)throw Error('Actualización del servidor en curso')
        if(!controller.signal.aborted)dispatch({type:'SET_DATASET',payload:data})
      } catch (err) {
        if (err.name === 'AbortError') return
        const friendlyMsg =
          err.message && err.message.startsWith('HTTP Error')
            ? `El servidor API respondió con error (${err.message}). Intenta nuevamente en unos segundos.`
            : 'No se pudo conectar con la API de LicitLens. Si el backend está iniciando o aún no configuraste VITE_API_URL, reintenta en unos segundos.'
        dispatch({ type: 'SET_ERROR', payload: friendlyMsg })
      }
    }

    fetchLicitaciones()
    return () => {
      controller.abort()
    }
  }, [filterKey,state.retryTick,dispatch])

  return <AppRoutes />
}
