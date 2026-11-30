import {useEffect,useMemo,useRef,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {useApp,DEFAULT_FILTERS,getTodayDateString} from '../../store/AppState.jsx'
import {useAuth} from '../../store/AuthContext.jsx'
import {Icon} from '../ui/Icon.jsx'
import {SaveFilterModal} from './SaveFilterModal.jsx'
import {filterChips} from '../../lib/filterSummary.js'

const SPECIALTIES=[['todos','Todas'],['TI','TI'],['NO_TI','No TI'],['POR_REVISAR','Por revisar']]
const PERIODS=[['todas','Cualquier plazo'],['hoy','Cierra hoy'],['48h','Próximas 48 horas'],['7d','Próximos 7 días'],['sin_confirmar','Sin confirmar']]
const LINES=[['todas','Todas las líneas'],['ERP_ODOO','Odoo ERP'],['BI_ANALITICA','Power BI'],['CIBERSEGURIDAD','Kaspersky'],['BACKUP_CONTINUIDAD','Veeam Backup'],['MICROSOFT_CLOUD','Microsoft 365'],['FACTURACION_ELECTRONICA','Facturación SUNAT'],['DESARROLLO_SOFTWARE','Desarrollo Software']]
function Select({label,value,onChange,options}) {
  return <label className="block min-w-0 space-y-1.5"><span className="text-xs font-semibold text-slate-600">{label}</span><select aria-label={label} value={value} onChange={event=>onChange(event.target.value)} className="field">{options.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label>
}
function Controls({filters,set,state,mobile}) {
  const categories=['Servicios','Bienes','Obras'].filter(value=>state.tiposConfig.includes(value))
  const entities=[...new Set([filters.entidad,...state.convocatorias.map(x=>x.entidad)].filter(x=>x&&x!=='todas'))].sort()
  const regions=[...new Set([filters.region,...state.convocatorias.map(x=>x.region)].filter(x=>x&&x!=='todas'))].sort()
  return <>
    <div className="filter-primary-grid">
      <fieldset className="min-w-0"><legend className="mb-1.5 text-xs font-semibold text-slate-600">Objeto contractual</legend><div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">{['todos',...categories].map(value=><button type="button" key={value} aria-pressed={filters.tipoObjeto===value} onClick={()=>set('tipoObjeto',value)} className={`min-h-9 flex-1 rounded-md px-2 text-xs font-semibold ${filters.tipoObjeto===value?'bg-white text-brand-700 shadow-sm ring-1 ring-slate-200':'text-slate-600 hover:bg-white/70'}`}>{value==='todos'?'Todos':value}</button>)}</div></fieldset>
      <Select label="Especialidad" value={filters.especialidad||'todos'} onChange={value=>set('especialidad',value)} options={SPECIALTIES}/>
      <Select label="Qué cierre buscar" value={filters.cierreTipo||'ofertas'} onChange={value=>set('cierreTipo',value)} options={[['ofertas','Ofertas'],['consultas','Consultas']]}/>
      <Select label="Cuándo cierra" value={filters.plazo} onChange={value=>set('plazo',value)} options={PERIODS}/>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-3"><label className="flex min-h-9 items-center gap-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={filters.soloMenores} onChange={event=>set('soloMenores',event.target.checked)} className="h-4 w-4 accent-brand-600"/>Solo menores confirmados</label><span className="text-xs text-slate-500">Objeto y especialidad se combinan.</span></div>
    <details className="mt-2 border-t border-slate-100 pt-3" open={mobile?true:undefined}>
      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Más filtros</summary>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Select label="Línea SOAPERU" value={filters.primaryTag||'todas'} onChange={value=>set('primaryTag',value)} options={LINES}/>
        <Select label="Rubro" value={filters.rubro} onChange={value=>set('rubro',value)} options={[['todos','Todos los rubros'],...state.rubrosList.map(x=>[x.id,x.label])]}/>
        <Select label="Estado" value={filters.estado} onChange={value=>set('estado',value)} options={[['todos','Todos los estados'],['Vigente','Vigentes confirmados'],['Finalizado','Finalizados']]}/>
        <Select label="Tipo de proceso" value={filters.tipo} onChange={value=>set('tipo',value)} options={['Todos','LP','CP','MS','AS','MC'].map(x=>[x,x])}/>
        <Select label="Entidad" value={filters.entidad} onChange={value=>set('entidad',value)} options={[['todas','Todas las entidades'],...entities.map(x=>[x,x])]}/>
        <Select label="Región" value={filters.region} onChange={value=>set('region',value)} options={[['todas','Todas las regiones'],...regions.map(x=>[x,x])]}/>
        <label className="space-y-1.5 text-xs font-semibold text-slate-600">Publicación<input aria-label="Fecha de publicación" type="date" value={filters.fecha==='todos'?'':filters.fecha} onChange={event=>set('fecha',event.target.value||'todos')} className="field"/><button type="button" className="text-brand-700 underline" onClick={()=>set('fecha',getTodayDateString())}>Hoy</button></label>
        <fieldset><legend className="mb-1.5 text-xs font-semibold text-slate-600">Monto estimado (S/)</legend><div className="flex min-w-0 gap-2"><input aria-label="Monto mínimo" type="number" min="0" placeholder="Mínimo" value={filters.valorMin} onChange={event=>set('valorMin',event.target.value)} className="field min-w-0"/><input aria-label="Monto máximo" type="number" min="0" placeholder="Máximo" value={filters.valorMax} onChange={event=>set('valorMax',event.target.value)} className="field min-w-0"/></div></fieldset>
      </div>
    </details>
    <p className="mt-3 text-xs leading-relaxed text-slate-500">Las consultas y las ofertas son etapas distintas. Los próximos cierres excluyen fechas vencidas y estados terminales. Hora de Perú.</p>
  </>
}
export default function FilterBar() {
  const {state,dispatch}=useApp();const {user,openAuthModal}=useAuth();const navigate=useNavigate()
  const [mobile,setMobile]=useState(()=>window.matchMedia('(max-width: 1023px)').matches)
  const [draft,setDraft]=useState(null);const [saveOpen,setSaveOpen]=useState(false)
  const dialog=useRef(null);const trigger=useRef(null)
  const chips=useMemo(()=>filterChips(state.filters),[state.filters])
  useEffect(()=>{const media=window.matchMedia('(max-width: 1023px)');const update=()=>{setMobile(media.matches);setDraft(null)};media.addEventListener('change',update);return()=>media.removeEventListener('change',update)},[])
  useEffect(()=>{if(draft&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[draft!==null])
  const close=()=>{dialog.current?.close();setDraft(null);trigger.current?.focus()}
  const set=(key,value)=>dispatch({type:'SET_FILTER',key,value})
  const save=()=>user?setSaveOpen(true):openAuthModal('login')
  return <section className="card p-3 sm:p-4" aria-label="Filtros de búsqueda">
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto text-sm font-bold text-slate-800">Afina tu búsqueda</h2>
      {mobile&&<button ref={trigger} type="button" onClick={()=>setDraft({...state.filters})} className="btn-primary"><Icon name="sliders" className="h-4 w-4"/>Filtrar{chips.length?` (${chips.length})`:''}</button>}
      <button type="button" onClick={save} className="btn-secondary" aria-label="Guardar búsqueda" title="Guardar los criterios aplicados"><Icon name="bell" className="h-4 w-4"/><span className="hidden sm:inline">Guardar búsqueda</span></button>
      {chips.length>0&&<button type="button" onClick={()=>dispatch({type:'CLEAR_FILTERS'})} className="btn-ghost text-xs">Restablecer</button>}
      {!mobile&&<button type="button" onClick={()=>navigate('/config')} className="icon-btn" aria-label="Configurar categorías habilitadas"><Icon name="settings" className="h-4 w-4"/></button>}
    </div>
    {!mobile&&<div className="desktop-controls mt-3"><Controls filters={state.filters} set={set} state={state}/></div>}
    {chips.length>0&&<div className="mt-3 flex flex-wrap gap-2" aria-label="Filtros activos">{chips.map(chip=><button type="button" key={chip.key} onClick={()=>set(chip.key,DEFAULT_FILTERS[chip.key])} className="filter-chip" aria-label={`Quitar filtro: ${chip.label}`}><span>{chip.label}</span><Icon name="x" className="h-3.5 w-3.5 shrink-0"/></button>)}</div>}
    {state.filters.cierreTipo!=='consultas'&&state.filters.plazo!=='todas'&&state.filters.plazo!=='sin_confirmar'&&state.metrics?.diagnostics?.plazos?.ofertas?.con_fecha===0&&<p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">No hay cierres de ofertas confirmados. Puedes buscar cierres de consultas.</p>}
    {mobile&&draft&&<dialog ref={dialog} className="filters-dialog" aria-labelledby="filters-title" onCancel={event=>{event.preventDefault();close()}} onClick={event=>{if(event.target===event.currentTarget)close()}}>
      <div className="flex max-h-[100dvh] flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 p-4"><div><h2 id="filters-title" className="font-bold text-slate-900">Filtros de búsqueda</h2><p className="mt-1 text-xs text-slate-500">Se aplicarán al confirmar.</p></div><button type="button" onClick={close} className="icon-btn" aria-label="Cerrar filtros"><Icon name="x" className="h-5 w-5"/></button></header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"><Controls filters={draft} set={(key,value)=>setDraft(previous=>({...previous,[key]:value}))} state={state} mobile/></div>
        <footer className="flex shrink-0 gap-3 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><button type="button" onClick={()=>setDraft({...DEFAULT_FILTERS})} className="btn-secondary">Limpiar</button><button type="button" onClick={()=>{dispatch({type:'APPLY_FILTERS',filters:draft});close()}} className="btn-primary min-w-0 flex-1">Aplicar filtros</button></footer>
      </div>
    </dialog>}
    <SaveFilterModal isOpen={saveOpen} onClose={()=>setSaveOpen(false)} currentFilters={state.filters} query={state.query}/>
  </section>
}
