// Estado global de la app: Context + useReducer (patrón store).
// Conectado reactivamente con la base de datos PostgreSQL mediante la API Express.

import { createContext, useContext, useMemo, useReducer } from 'react'

export const getTodayDateString = () => new Date().toLocaleDateString('en-CA',{timeZone:'America/Lima'})

export const DEFAULT_FILTERS = {
  tipo: 'Todos', // 'Todos' | 'LP' | 'CP' | 'MS' | 'AS' | 'MC'
  entidad: 'todas',
  region: 'todas',
  estado: 'todos', // 'todos' | 'Vigente' | 'Finalizado'
  tipoObjeto: 'todos', // 'Servicios' por defecto para foco TI
  rubro: 'todos',
  valorMin: '',
  valorMax: '',
  cierreTipo:'ofertas',
  plazo: 'todas', // todas | hoy | 48h | 7d | sin_confirmar; legacy 30d supported
  fecha: 'todos',
  soloMenores: false, // Solo modalidad menor confirmada por la fuente.
  primaryTag: 'todas',
  soloRelevantesTI: false,
  especialidad: 'todos',
}

const initialState = {
  view: 'dashboard',
  convocatorias: [],
  metrics: null,
  isLoading: true,
  error: null,
  selectedId: null,
  sidebarCollapsed: false,
  mobileNavOpen: false,
  filtersOpen: false, // Filtros avanzados colapsados por defecto para mostrar la tabla arriba
  query: '',
  sort: 'date',
  filters: { ...DEFAULT_FILTERS },
  cronStatus: null,
  tiposConfig: ['Servicios', 'Bienes', 'Obras'],
  rubrosList: [],
  retryTick: 0,
}

function reducer(state, action) {
  switch (action.type) {
    case 'SET_DATASET':
      return {...state,convocatorias:action.payload.convocatorias,metrics:action.payload.summary,isLoading:false,error:null};
    case 'SET_CONVOCATORIAS':
      return {
        ...state,
        convocatorias: action.payload,
        selectedId: state.selectedId && action.payload.some((c) => c.id === state.selectedId) ? state.selectedId : null,
        isLoading: false,
        error: null,
      }
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload }
    case 'SET_ERROR':
      return { ...state, error: action.payload, isLoading: false }
    case 'SET_CRON_STATUS':
      return { ...state, cronStatus: action.payload }
    case 'SET_TIPOS_CONFIG': {
      const nextTipos = Array.isArray(action.payload) && action.payload.length > 0 ? action.payload : ['Servicios']
      const curObj = state.filters.tipoObjeto
      const nextObj = curObj !== 'todos' && !nextTipos.includes(curObj) ? nextTipos[0] : curObj
      return {
        ...state,
        tiposConfig: nextTipos,
        filters: nextObj !== curObj ? { ...state.filters, tipoObjeto: nextObj } : state.filters,
      }
    }
    case 'SET_RUBROS_LIST':
      return { ...state, rubrosList: action.payload }
    case 'SET_VIEW':
      return { ...state, view: action.view, mobileNavOpen: false, selectedId: null }
    case 'SELECT_BID':
      return { ...state, selectedId: action.id }
    case 'CLOSE_DETAIL':
      return { ...state, selectedId: null }
    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed }
    case 'TOGGLE_MOBILE_NAV':
      return { ...state, mobileNavOpen: !state.mobileNavOpen }
    case 'CLOSE_MOBILE_NAV':
      return { ...state, mobileNavOpen: false }
    case 'TOGGLE_FILTERS':
      return { ...state, filtersOpen: !state.filtersOpen }
    case 'SET_QUERY':
      return { ...state, query: action.query }
    case 'SET_SORT':
      return { ...state, sort: action.sort }
    case 'SET_FILTER': {
      const next={...state.filters,[action.key]:action.value}
      if(action.key==='especialidad')next.soloRelevantesTI=action.value==='TI'
      if(action.key==='soloRelevantesTI')next.especialidad=action.value?'TI':'todos'
      return {...state,filters:next}
    }
    case 'APPLY_FILTERS':
      return {...state,filters:{...DEFAULT_FILTERS,...action.filters,soloRelevantesTI:action.filters.especialidad==='TI'}}
    case 'TOGGLE_SOLO_MENORES':
      return { ...state, filters: { ...state.filters, soloMenores: !state.filters.soloMenores } }
    case 'CLEAR_FILTERS':
      return { ...state, query: '', filters: { ...DEFAULT_FILTERS } }
    case 'VER_URGENTES':
      return { ...state, view: 'buscador', filters: { ...state.filters, cierreTipo:'ofertas', plazo: '48h' } }
    case 'RETRY_FETCH':
      return { ...state, error: null, isLoading: true, retryTick: state.retryTick + 1 }
    default:
      return state
  }
}

const Ctx = createContext(null)

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const value = useMemo(() => ({ state, dispatch }), [state])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp debe usarse dentro de <AppProvider>')
  return ctx
}
