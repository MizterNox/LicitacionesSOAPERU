// Header superior simplificado: título + buscador global + perfil/acceso único.

import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../store/AppState.jsx'
import { useAuth } from '../../store/AuthContext.jsx'
import { Icon } from '../ui/Icon.jsx'
import SearchBar from '../search/SearchBar.jsx'

export default function Topbar() {
  const { state, dispatch } = useApp()
  const { user, isAdmin, openAuthModal, logout } = useAuth()
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const isDashboard = ['/','/dashboard','/buscador'].includes(location.pathname)

  const getPageTitle = () => {
    const p = location.pathname
    if (p.startsWith('/licitaciones/')) return 'Detalle de Licitación'
    if (p.startsWith('/analitica')) return 'Analítica de Mercado'
    if (p.startsWith('/alertas')) return 'Alertas y Búsquedas'
    if (p.startsWith('/admin')) return 'Panel de Administración'
    if (p.startsWith('/config')) return 'Preferencias'
    return 'Oportunidades SEACE'
  }

  const lastRun = state.cronStatus?.ultima_ejecucion
  const syncLabel = lastRun?.iniciado_en
    ? (() => {
        try {
          const d = new Date(lastRun.iniciado_en)
          const fStr = d.toLocaleDateString('es-PE', {timeZone:'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' })
          const hStr = d.toLocaleTimeString('es-PE', {timeZone:'America/Lima', hour: '2-digit', minute: '2-digit' })
          const g = lastRun.total_guardados != null ? ` · ${lastRun.total_guardados} reg.` : ''
          return `Última consulta: ${fStr} ${hStr}${g}`
        } catch {
          return 'Sin sincronización SEACE registrada'
        }
      })()
    : 'Sin sincronización SEACE registrada'

  return (
    <header className="relative flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 md:px-5">
      {mobileSearchOpen ? (
        <div className="absolute inset-0 z-30 flex items-center gap-2 bg-white px-3 md:hidden">
          <SearchBar className="flex-1" />
          <button
            onClick={() => setMobileSearchOpen(false)}
            className="icon-btn shrink-0"
            title="Cerrar búsqueda"
            aria-label="Cerrar búsqueda"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
      ) : null}

      <button onClick={() => dispatch({ type: 'TOGGLE_MOBILE_NAV' })} className="icon-btn lg:hidden" title="Abrir menú" aria-label="Abrir menú">
        <Icon name="menu" className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1 leading-tight">
        <h1 className="truncate text-[14px] font-bold text-slate-900">{getPageTitle()}</h1>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="mt-px hidden items-center gap-1.5 text-[11px] text-slate-500 hover:text-brand-600 transition-colors sm:flex text-left"
            title="Ver última consulta recibida y auditoría. No indica conexión actual del equipo."
          >
            <span className="relative flex h-1.5 w-1.5">
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-slate-400"></span>
            </span>
            <span className="truncate">{syncLabel}</span>
          </button>
        ) : (
          <p className="mt-px hidden items-center gap-1.5 text-[11px] text-slate-500 sm:flex">
            <span className="relative flex h-1.5 w-1.5">
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-slate-400"></span>
            </span>
            <span className="truncate">{syncLabel}</span>
          </p>
        )}
      </div>

      {/* Buscador global */}
      {!isDashboard&&<SearchBar className="mx-auto hidden min-w-0 flex-1 md:block" />}

      <div className="ml-auto flex shrink-0 items-center gap-1">
        {!isDashboard&&<button
          onClick={() => setMobileSearchOpen(true)}
          className="icon-btn md:hidden"
          title="Buscar"
          aria-label="Buscar"
        >
          <Icon name="search" className="h-5 w-5" />
        </button>}

        {user ? (
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-slate-100 xl:pr-2.5"
              title="Perfil de usuario"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 text-[11px] font-bold text-white shadow-sm">
                {user.nombre
                  ? user.nombre.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
                  : (user.email ? user.email.slice(0, 2).toUpperCase() : 'US')}
              </span>
              <span className="hidden text-left leading-tight xl:block">
                <span className="block max-w-[140px] truncate text-xs font-bold text-slate-800">
                  {user.nombre || user.email}
                </span>
                <span className="block max-w-[140px] truncate text-[10px] text-slate-400">
                  {isAdmin ? 'Administrador' : 'Usuario'}
                </span>
              </span>
              <Icon name="chevron-down" className="hidden h-3.5 w-3.5 text-slate-400 xl:block" />
            </button>

            {userMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setUserMenuOpen(false)}
                />
                <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-slate-900">{user.nombre || 'Usuario'}</p>
                    <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                  </div>
                  <div className="py-1">
                    {isAdmin && (
                      <button
                        onClick={() => {
                          setUserMenuOpen(false)
                          navigate('/admin')
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 transition-colors"
                      >
                        <Icon name="shield" className="h-4 w-4 text-brand-600" />
                        Panel Admin
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setUserMenuOpen(false)
                        navigate('/alertas')
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <Icon name="bell" className="h-4 w-4 text-slate-400" />
                      Mis Alertas Guardadas
                    </button>
                    <button
                      onClick={() => {
                        setUserMenuOpen(false)
                        navigate('/config')
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <Icon name="sliders" className="h-4 w-4 text-slate-400" />
                      Preferencias
                    </button>
                  </div>
                  <div className="border-t border-slate-100 pt-1">
                    <button
                      onClick={() => {
                        setUserMenuOpen(false)
                        logout()
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Icon name="log-out" className="h-4 w-4" />
                      Cerrar sesión
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <button
            onClick={() => openAuthModal('login')}
            className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-500 transition-colors"
          >
            <Icon name="user" className="h-3.5 w-3.5" />
            <span>Iniciar Sesión</span>
          </button>
        )}
      </div>
    </header>
  )
}
