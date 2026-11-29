# Fase 2 — clasificación y cifras

## Clasificación y afinidad

Las reglas versionadas (`scoring_version=2`) clasifican cada proceso como **TI**, **No TI** o **Por revisar**, independientemente del objeto contractual, estado oficial y modalidad.

TI requiere contenido tecnológico explícito en el objeto, descripción o ítems. No TI requiere evidencia ajena a TI sin contexto tecnológico que la justifique. La falta de coincidencias, o contenido TI y no TI en partes distintas, queda Por revisar. El nombre de la entidad y la categoría Servicios no aportan evidencia TI. Un software para gestionar el riego conserva su contexto tecnológico; un lote de software y obra civil requiere revisión.

Se guardan razones y evidencia con su origen. Se aprovechan las descripciones CUBSO y el esquema de las clasificaciones adicionales. El prefijo amplio `8111` no convierte automáticamente un proceso en TI ni en desarrollo de software. `4323…` bajo esquema CUBSO/UNSPSC es un indicio: aporta una bonificación solo si también hay evidencia textual. El código solo deja el proceso Por revisar. Estas reglas no sustituyen validar el catálogo completo ni una revisión humana del objeto.

**Afinidad TI** es un puntaje de 0 a 100, no una probabilidad ni IA generativa. `match_score` y `relevance_score` coinciden, incluidos los ceros. Las etiquetas de negocio solo se asignan con evidencia TI; `TI_GENERAL` evita llamar desarrollo de software a toda tecnología. Un proceso TI puede tener afinidad baja con las líneas SOAPERU. El filtro TI usa la clasificación, no Servicios ni un puntaje mínimo.

Importación y recálculo usan las mismas reglas. El recálculo elimina puntajes y etiquetas heredados que ya no corresponden. No cambia OCID, huella ni versión oficial, estado, montos o cursor. Para registros anteriores: **Panel Admin → Sincronización SEACE → Recalcular clasificación y afinidad TI**. Las nuevas importaciones aplican las reglas del backend aunque el paquete local sea anterior.

## UIT y modalidad menor

Los valores por año están en `shared/procurement.js`. No se extrapolan a años sin configurar.

| Año | UIT | 8 UIT |
|---|---:|---:|
| 2024 | S/ 5.150 | S/ 41.200 |
| 2025 | S/ 5.350 | S/ 42.800 |
| 2026 | S/ 5.500 | S/ 44.000 |

Fuentes: [tabla oficial SUNAT](https://www.sunat.gob.pe/indicestasas/uit.html), [D.S. 301-2025-EF del MEF](https://www.gob.pe/institucion/mef/normas-legales/7540449-301-2025-ef).

El año de publicación sirve como **referencia del monto estimado**, sin probar el año en que se perfeccionó un contrato. La norma considera la UIT vigente al momento de contratar: [artículo 34, Ley 32069, copia oficial](https://www.sat.gob.pe/TransparenciaV3/Portals/0/Docs/NormasOtrasEntidades/Ley_32069_v4.pdf).

`is_below_8_uit` indica si el monto PEN conocido cabe en la referencia anual; es `null` si falta monto o referencia. No confirma modalidad. `is_minor_contract` y `es_menor_cuantia` requieren Contratación/Contrato menor explícito o el código `MC` reconocido por esta aplicación. Si el monto contradice el límite anual, se marca `INCONSISTENTE` y se retira la confirmación. Un monto bajo sin modalidad se marca `MONTO_COMPATIBLE`. El filtro **Menores confirmados** no selecciona una AS solo por su monto. Una modalidad indicada tampoco prueba un contrato celebrado.

## Cifras y alcance

Solo se conocen montos positivos, finitos y numéricos en PEN. Nulos, cero, inválidos o moneda extranjera sin conversión oficial permanecen desconocidos. No se estiman conversiones.

- La suma y el promedio incluyen únicamente los montos conocidos del conjunto filtrado, cualquiera sea su estado. El promedio divide por procesos con monto. S/ 814.140 entre 3 montos de 20 procesos da S/ 271.380, cobertura 15 %.
- Si no hay montos, suma y promedio son `null` y se muestran N/D. No se presenta desconocimiento como cero medido. Suma y promedio se redondean a céntimos.
- Vigentes confirmados exige estado Vigente y plazo válido aún abierto. Su suma conocida se informa aparte en Analítica.
- Las cifras describen procesos guardados que cumplen filtros; no presupuesto ejecutado, adjudicado ni todo el mercado nacional.

Tabla, dashboard, analítica y exportaciones comparten `frontend/src/lib/query.js` y el filtro del backend. El resumen no tiene paginación: puede superar las cien filas de una página; el pie indica el alcance. Tabla y resumen se obtienen juntos con `include_summary=true`. Las exportaciones conservan su límite de filas existente.

Los gráficos mensuales añaden su periodo, indicado en pantalla; las tarjetas conservan el alcance de Oportunidades. No se recuperan fechas antiguas si el periodo queda vacío. Los rankings muestran hasta diez rubros y ocho entidades. Sus montos también distinguen desconocimiento.

Sin resultados se explica si no hay TI identificado o modalidad menor confirmada en los datos guardados; también se distingue la falta de montos conocidos bajo el límite. No se afirma que no existan oportunidades en todo OECE.

## Persistencia y validación

Los campos usan el JSON existente de cada proceso: no hay cambios de esquema SQL ni permisos. El recálculo requiere administrador y usa la transacción existente. Las pruebas cubren clasificación, UIT por año, ceros heredados, promedios, cobertura, fechas, filtros, paginación y rutas HTTP locales, sin conectar las pruebas a producción.
