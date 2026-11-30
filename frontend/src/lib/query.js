// Un único mapa de filtros para tabla, métricas, analítica y exportaciones.
export function toApiFilters(state) {
  const f=state.filters||{},params={sort:state.sort||'date'};
  for(const [key,value,empty] of [['tipo',f.tipoObjeto,'todos'],['rubro',f.rubro,'todos'],['region',f.region,'todas'],['entidad',f.entidad,'todas'],['tipo_proceso',f.tipo,'Todos'],['plazo',f.plazo,'todas'],['fecha',f.fecha,'todos'],['primary_tag',f.primaryTag,'todas']]) {
    if(value&&value!==empty)params[key]=value;
  }
  if(f.cierreTipo==='consultas')params.cierre_tipo='consultas';
  if(f.estado==='Vigente')params.vigentes='true';
  else if(f.estado&&f.estado!=='todos')params.estado=f.estado;
  if(f.soloMenores)params.solo_menores='true';
  if(['TI','NO_TI','POR_REVISAR'].includes(f.especialidad))params.classification_ti=f.especialidad;
  else if(f.soloRelevantesTI)params.classification_ti='TI';
  if(f.valorMin!==''&&f.valorMin!=null)params.monto_min=f.valorMin;
  if(f.valorMax!==''&&f.valorMax!=null)params.monto_max=f.valorMax;
  if(state.query?.trim())params.q=state.query.trim();
  return params;
}
export function advancedFilterCount(f={}) {
  return Object.entries({tipo:'Todos',entidad:'todas',region:'todas',estado:'todos',rubro:'todos',valorMin:'',valorMax:'',fecha:'todos',primaryTag:'todas'})
    .filter(([key,empty])=>f[key]!=null&&f[key]!==empty).length;
}
