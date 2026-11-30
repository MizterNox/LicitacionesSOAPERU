// Sidebar de navegación simplificada (4 vistas principales, sin widgets ni login duplicado).

import {useEffect,useRef,useState} from 'react'
import { NavLink } from 'react-router-dom'
import { useApp } from '../../store/AppState.jsx'
import { useAuth } from '../../store/AuthContext.jsx'
import { Icon, LogoMark } from '../ui/Icon.jsx'

const NAV = [
  {
    section: 'Plataforma',
    items: [
      { path: '/dashboard', label: 'Oportunidades', icon: 'layout-dashboard' },
      { path: '/analitica', label: 'Analítica', icon: 'chart' },
    ],
  },
  {
    section: 'Mi Cuenta',
    items: [
      { path: '/alertas', label: 'Alertas', icon: 'bell' },
      { path: '/config', label: 'Preferencias', icon: 'sliders' },
    ],
  },
]

function NavItem({ it, collapsed }) {
  const { dispatch } = useApp()
  return (
    <NavLink
      to={it.path}
      title={it.label}
      aria-label={it.label}
      onClick={() => dispatch({ type: 'CLOSE_MOBILE_NAV' })}
      className={({ isActive }) =>
        `group relative flex min-h-11 items-center gap-3 lg:min-h-9 rounded-lg text-[13px] font-semibold transition-colors ${
          collapsed ? 'px-3 lg:justify-center lg:px-0' : 'px-3'
        } ${
          isActive
            ? 'bg-brand-500/20 text-white font-bold'
            : 'text-ink-300 hover:bg-white/[0.06] hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-400"></span>}
          <span className={isActive ? 'text-brand-300' : 'text-ink-400 transition-colors group-hover:text-ink-100'}>
            <Icon name={it.icon} className="h-[18px] w-[18px] shrink-0" />
          </span>
          <span className={`min-w-0 flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>{it.label}</span>
        </>
      )}
    </NavLink>
  )
}

export default function Sidebar() {
  const { state, dispatch } = useApp()
  const { isAdmin } = useAuth()
  const c = state.sidebarCollapsed
  const aside=useRef(null)
  const [mobile,setMobile]=useState(()=>window.matchMedia('(max-width:1023px)').matches)
  useEffect(()=>{const media=window.matchMedia('(max-width:1023px)');const update=()=>setMobile(media.matches);media.addEventListener('change',update);return()=>media.removeEventListener('change',update)},[])
  useEffect(()=>{
    if(!mobile||!state.mobileNavOpen)return
    const previous=document.activeElement
    aside.current.querySelector('[aria-label="Cerrar menú"]')?.focus()
    const trap=e=>{if(e.key!=='Tab')return;const nodes=[...aside.current.querySelectorAll('button,a[href]')].filter(x=>x.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}
    document.addEventListener('keydown',trap)
    return()=>{document.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus({preventScroll:true})}
  },[mobile,state.mobileNavOpen])

  const sections = isAdmin
    ? [
        ...NAV,
        {
          section: 'Administración',
          items: [{ path: '/admin', label: 'Panel Admin', icon: 'shield' }],
        },
      ]
    : NAV

  return (
    <aside
      ref={aside}
      inert={mobile&&!state.mobileNavOpen?'':undefined}
      className={`relative z-50 flex h-full w-[264px] shrink-0 flex-col border-r border-ink-800 bg-ink-950 text-ink-100 transition-all duration-200 max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:shadow-2xl ${
        state.mobileNavOpen ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full'
      } max-lg:transition-transform ${c ? 'lg:w-[78px]' : 'lg:w-[244px]'}`}
      aria-label="Navegación principal"
    >
      {/* Logo */}
      <div className={`flex h-14 shrink-0 items-center gap-2.5 border-b border-white/5 px-3 sm:px-4 ${c ? 'lg:h-auto lg:flex-col lg:justify-center lg:gap-2 lg:px-0 lg:py-3' : ''}`}>
        <LogoMark className="h-8 w-8 shrink-0" />
        <div className={`min-w-0 leading-tight ${c ? 'lg:hidden' : ''}`}>
          <p className="truncate text-[15px] font-extrabold tracking-tight text-white">LicitLens</p>
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">SEACE · Perú</p>
        </div>
        <button
          onClick={() => dispatch({ type: 'TOGGLE_SIDEBAR' })}
          className={`icon-btn-dark ml-auto hidden shrink-0 lg:inline-flex ${c ? 'lg:ml-0' : ''}`}
          title={c ? 'Expandir menú' : 'Colapsar menú'}
          aria-label={c ? 'Expandir menú' : 'Colapsar menú'}
          aria-expanded={!c}
          aria-controls="primary-navigation"
        >
          <Icon name="chevrons-left" className={`h-4 w-4 transition-transform duration-200 ${c ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" onClick={()=>dispatch({type:'CLOSE_MOBILE_NAV'})} className="icon-btn-dark ml-auto lg:hidden" aria-label="Cerrar menú"><Icon name="x" className="h-4 w-4"/></button>
      </div>

      {/* Navegación principal (Panel Admin visible solo para administradores) */}
      <nav id="primary-navigation" className="sidebar-scroll flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {sections.map((sec) => (
          <div key={sec.section}>
            <p className={`mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-500 ${c ? 'lg:hidden' : ''}`}>
              {sec.section}
            </p>
            <div className="space-y-0.5">
              {sec.items.map((it) => (
                <NavItem key={it.path} it={it} collapsed={c} />
              ))}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}
