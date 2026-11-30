export function filterChips(f={}) {
  const list=[];const add=(key,label)=>list.push({key,label})
  if(f.tipoObjeto&&f.tipoObjeto!=='todos')add('tipoObjeto',f.tipoObjeto)
  if(f.especialidad&&f.especialidad!=='todos')add('especialidad',{'TI':'TI','NO_TI':'No TI','POR_REVISAR':'Por revisar'}[f.especialidad]||f.especialidad)
  if(f.cierreTipo==='consultas')add('cierreTipo','Cierre: consultas')
  if(f.plazo&&f.plazo!=='todas')add('plazo',({hoy:'Cierra hoy','48h':'Próximas 48 h','7d':'Próximos 7 días','30d':'Próximos 30 días',sin_confirmar:'Sin plazo confirmado'})[f.plazo]||f.plazo)
  if(f.soloMenores)add('soloMenores','Menores confirmados')
  for(const [key,empty,prefix] of [['estado','todos','Estado'],['tipo','Todos','Proceso'],['entidad','todas','Entidad'],['region','todas','Región'],['rubro','todos','Rubro'],['fecha','todos','Publicación'],['primaryTag','todas','Línea']])if(f[key]&&f[key]!==empty)add(key,`${prefix}: ${f[key]}`)
  if(f.valorMin!==''&&f.valorMin!=null)add('valorMin',`Desde S/ ${f.valorMin}`)
  if(f.valorMax!==''&&f.valorMax!=null)add('valorMax',`Hasta S/ ${f.valorMax}`)
  return list
}
