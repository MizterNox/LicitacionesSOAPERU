# Recolector: extracción y comunicación

El recolector Node.js se ejecuta en Windows y consulta la API oficial OECE. Render recibe los lotes y conserva datos, configuración, avance y auditoría en PostgreSQL. No se cambia la programación Windows de las 09:00 y 15:00 ni la cuenta administradora interna `1`.

## Configurar y ejecutar

1. Abre **Panel Admin → Sincronización SEACE → Configuración central del recolector Windows**.
2. Selecciona Servicios, Bienes, Obras o una combinación; un rango de 0 a 30 días y hasta 20, 40, 60, 80 o 100 procesos por ejecución. Guarda.
3. Ejecuta **Actualizar ahora.cmd** en el equipo activado o espera la tarea Windows. Guardar en la web no inicia el equipo.
4. Pulsa **Actualizar estado del recorrido** y **Actualizar historial** para consultar el resultado.

El valor inicial conserva Todos, siete días y veinte procesos. El recolector lee la configuración antes de consultar OECE. Los filtros de importación JSON manual solo afectan al archivo que se carga; las categorías globales de la plataforma tampoco programan la extracción.

## Paginación y continuidad

Cada página admite hasta veinte procesos y 2 MiB. El límite de veinte a cien procesos corresponde también a un presupuesto de una a cinco páginas, compartido por las categorías seleccionadas. Las páginas cortas o vacías consumen una página. Con las tres categorías se consulta Todos; las combinaciones de dos se recorren por categoría.

OECE emite un enlace `links.next` con un cursor opaco de `/api/v1/recordsAfter`. Se comprueba su dominio HTTPS, ruta, fechas, categoría y tamaño. No se construyen desplazamientos ni se aceptan destinos alternativos. La API observada no informa un total pendiente: se muestra **cantidad exacta no informada** y si existe continuación. Cero pendientes significa que se terminó ese recorrido, no que se conoce todo lo publicado en OECE.

La ventana de fechas queda fija hasta agotar todas las páginas y categorías del recorrido. La próxima ejecución continúa desde el cursor confirmado; una vez terminado, la siguiente abre otra ventana con las fechas actuales. Cambiar días o categorías inicia un recorrido nuevo. Cambiar solo el límite mantiene el cursor. Cualquier cambio efectivo invalida la ejecución activa para evitar cargas con filtros anteriores; las páginas ya confirmadas siguen guardadas.

Cada página confirma en una sola transacción los procesos, el cursor y el historial. Si falla, el avance de esa página no se confirma. No hay reintentos automáticos de carga: ante una respuesta perdida revisa el historial. La siguiente ejecución consulta el avance del servidor y evita volver a enviar páginas ya confirmadas. El OCID evita duplicados y se rechazan versiones oficiales anteriores a la almacenada. Al volver a consultar un proceso se actualiza también su estado dependiente de un plazo vencido.

## Límites y auditoría

- Hasta cinco páginas y cinco consultas de detalle por ejecución, según el límite guardado.
- Hasta 2 MiB por respuesta oficial y por carga; cada solicitud OECE tiene doce segundos de espera y no sigue redirecciones.
- Presupuesto de dos minutos de trabajo tras despertar Render: se comprueba antes de iniciar otra página. Las solicitudes ya iniciadas terminan con sus propios tiempos de espera. El despertar admite noventa segundos y cada operación del backend treinta segundos.
- Una reserva de ejecución en el servidor impide el solapamiento entre equipos durante cuatro minutos. Una reserva caducada se registra como interrumpida y conserva el avance confirmado. La tarea Windows mantiene su máximo de cinco minutos.
- Historial acotado a cien ejecuciones, con configuración aplicada, páginas, extraídos, nuevos, actualizados, ignorados, detalles y fallos. `PARTIAL` indica recorrido por continuar; `COMPLETED`, recorrido agotado; `FAILED` o `INTERRUPTED` conservan las páginas previas.

El panel informa lo recibido por el servidor; no comprueba si Windows está encendido. Una ejecución cerrada por un fallo después de confirmar páginas puede tener cambios guardados: revisa sus contadores.

## Estados y cronogramas

Se prioriza el estado general `tender.status` cuando existe. Sin él se revisan los estados de los ítems, dando prioridad a `statusDetails` (por ejemplo, `NULO`). Un estado uniforme se etiqueta **según ítems**; estados diferentes se muestran como **Estados distintos por ítem**. Si faltan estados, se conserva **Estado no confirmado**. Un ítem no convierte todo el procedimiento en adjudicado o vigente.

Si no hay plazo de ofertas confirmado, se consulta el detalle oficial `/api/v1/record/{ocid}` hasta cinco veces por ejecución. Se exige que corresponda al mismo proceso y categoría y que no sea una versión anterior. Un fallo conserva el registro original y queda contado como advertencia. No se descargan documentos ni se interpretan PDFs en esta fase.

Un cierre de ofertas requiere un `tender.tenderPeriod` válido, con fin posterior al inicio y a la publicación. Un periodo de duración cero no lo confirma. `enquiryPeriod` se muestra como **Cierre de consultas**, separado de **Cierre de ofertas**. Si el detalle tampoco ofrece un plazo válido, se informa que no está confirmado; no se inventan fechas ni montos. La línea de tiempo de registros OECE muestra los hitos recibidos sin deducir fases completadas.

## Actualizar un equipo ya activado

Actualiza el código del repositorio usado por la tarea Windows. Para el equipo de presentación usa un paquete nuevo generado con `node scripts/build-collector-package.mjs` y extraído en una carpeta nueva. Ejecuta **Actualizar ahora.cmd** con el mismo usuario Windows que hizo la activación. La credencial sigue en `%LOCALAPPDATA%\LicitLens\RecolectorPresentacion`; **no vuelvas a activar ni prepares otra transferencia**.

El backend admite temporalmente el recolector anterior de una página para facilitar el despliegue. Sus cargas no aplican la configuración central ni avanzan el cursor; el panel advierte si la última carga provino de esa versión. Los clientes de fase 1 y 2 también siguen funcionando, aunque no informan su instalación. Ambos equipos comparten la credencial actual y las reservas de ejecución.

`Comprobar OECE.cmd` sigue siendo una prueba de una página, sin carga, y no ejecuta un recorrido configurado. Las pruebas automáticas usan respuestas simuladas y una base transaccional simulada; no conectan con producción.

La configuración se guarda dentro del documento JSON existente `settings/app`; no se modifica el esquema SQL y no hace falta una migración DDL para esta fase.

## Comunicación del recolector: fase 3

El panel Admin muestra hasta cuatro instalaciones recientes, identificadas por un UUID aleatorio guardado en `device.json` junto al estado privado. No se envían el nombre del equipo ni el usuario Windows. El UUID distingue carpetas de estado; no es una identidad física ni una credencial independiente. El historial de las nuevas ejecuciones conserva ese identificador.

El pulso autenticado envía menos de 2 KiB a `POST /api/v1/etl/collector/heartbeat`: modo, versión del cliente, estado de sus tareas y próximo horario real leído del Programador de tareas. Solo actualiza la comunicación en `settings/app`, bajo la misma reserva transaccional que el recolector. No consulta OECE, carga procesos, avanza el cursor ni crea entradas de historial. No requiere migración SQL ni cambios de autenticación.

- **Última comunicación**: hora de recepción del servidor, no el reloj informado por el cliente. Se considera reciente durante doce minutos.
- **Última ejecución**: plan y resultado recibidos por el backend para esa instalación; recibir un pulso no demuestra una extracción.
- **Configuración aplicada**: se confirma únicamente cuando el backend guarda una página. El pulso no puede declarar una revisión aplicada.
- **Actualización pendiente**: la revisión aplicada difiere de la guardada o todavía no existe una página confirmada para esa instalación.
- **Próximo horario**: el que Windows reporta para la tarea de extracción. Un horario pasado se marca como pendiente de actualizar. El portátil indica extracción manual, sin horario.
- **Sin comunicación reciente**: puede deberse a suspensión, falta de red, cierre de sesión o una tarea detenida. No confirma que Windows esté apagado. Un fallo de lectura de tareas conserva el estado como no informado.

El panel consulta cada sesenta segundos mientras está visible y conserva los cambios del formulario que aún no se han guardado. La comunicación no ejecuta comandos remotos ni inicia Windows.

### Instalar el pulso en Windows

Con Node.js 22 o superior y el mismo usuario que puede abrir la credencial existente, desde el repositorio actualizado:

```sh
node scripts/install-heartbeat.mjs --state-dir RUTA_ABSOLUTA_DEL_ESTADO_PRIVADO --mode scheduled
```

Usa la carpeta que ya contiene `credential.dpapi`, no la del código. La instalación comprueba un pulso, registra **SOAPERU-OECE-Pulso** y verifica una ejecución inmediata de esa tarea. Se repite cada cinco minutos con la sesión Windows iniciada. No requiere elevación. La tarea de extracción **SOAPERU-OECE-Recolector**, sus horarios de 09:00 y 15:00 y la credencial permanecen iguales. Las instalaciones nuevas mediante `install-collector-task.ps1` incluyen este paso.

En el paquete portátil ya activado, ejecuta **Instalar pulso.cmd**. Registra **SOAPERU-OECE-Pulso-Presentacion** para la comunicación, mientras **Actualizar ahora.cmd** sigue siendo la extracción manual. No repitas transferencia ni activación. Al cambiar de carpeta, vuelve a instalar el pulso para actualizar su ruta.

La tarea usa `wscript.exe` de Windows para iniciar Node con la ventana oculta desde el arranque. Requiere Windows Script Host disponible; no cambia políticas de Windows. Si una instalación anterior abre una consola brevemente cada cinco minutos, actualiza los archivos y vuelve a instalar el pulso. El instalador comprueba que el lanzador oculto pueda completar una comunicación.

Para retirar solo la tarea de comunicación principal:

```sh
node scripts/install-heartbeat.mjs --state-dir RUTA_ABSOLUTA_DEL_ESTADO_PRIVADO --mode scheduled --remove
```

En presentación usa **Retirar pulso.cmd**, también antes de borrar el paquete al terminar. Ninguno de estos comandos elimina credenciales o datos, revoca el acceso compartido ni retira la tarea de extracción.

Las ejecuciones actualizadas intentan un pulso antes y después del ETL aunque no se haya instalado la tarea periódica. Estos intentos tienen cinco segundos de espera y su fallo no invalida una carga confirmada ni provoca reintentos. El pulso independiente admite noventa segundos para despertar Render; la lectura de tareas tiene cinco segundos. `heartbeat.json` conserva únicamente el resultado más reciente, sin credenciales.

Un pulso cada cinco minutos puede mantener despierto Render mientras Windows tenga sesión y conexión. Consume las horas de la instancia gratuita existente; no crea un servicio de pago. Consulta [los límites del plan gratuito de Render](https://render.com/docs/free).
