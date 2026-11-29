# Historial de despliegue y experimentos

Archivo histórico: sus fases y configuraciones no son instrucciones vigentes. Para operar el sistema consulta [deployment.md](deployment.md). Las rutas de código mencionadas se expresan desde la raíz del repositorio.

# Estado de autenticación — fase 5

La integración Supabase Auth/Google y los modos legacy, hybrid y supabase están documentados en [AUTH_MIGRATION.md](auth-migration.md). Las secciones históricas siguientes describen el despliegue anterior; que indiquen login Express no significa que Supabase Auth no pueda activarse. Consultar el modo vigente en /api/v1/auth/config.

# Despliegue de LicitLens
## Servicios
- Frontend: https://licitacionessoaperu.pages.dev (Cloudflare Pages)
- API: https://licitacionessoaperu.onrender.com (Render, Oregon, Free)
- PostgreSQL: proyecto Supabase licitlens-prod (us-west-2)

## Cloudflare Pages
Repositorio MizterNox/LicitacionesSOAPERU, rama main.
Directorio frontend, comando npm run build, salida dist.
VITE_API_URL=https://licitacionessoaperu.onrender.com
El lockfile raíz es obligatorio porque el repositorio utiliza npm workspaces.

## Render
Directorio raíz del repositorio, build npm ci, arranque npm start.
Health check /api/v1/health.
NODE_ENV=production, SEED_DEMO_USERS=false.
DATABASE_URL usa Session pooler y el usuario restringido licitlens_backend.PROJECT_REF.
DATABASE_CA_FILE=db/certs/prod-supabase.cer
JWT_SECRET_KEY: secreto aleatorio estable, mínimo 32 caracteres.
FRONTEND_ORIGINS=https://licitacionessoaperu.pages.dev
COOKIE_SAME_SITE=none; COOKIE_DOMAIN vacío.

## Supabase
Esquema privado licitlens, tabla records con RLS. Los roles anon/authenticated no tienen acceso.
El backend usa conexión Postgres TLS con validación de certificado y un rol limitado a esa tabla.
Se mantiene el login propio de Express; Supabase Auth no se utiliza.
db/schema.sql describe el almacenamiento. La contraseña del rol se configura fuera de Git.
Para restaurar otro proyecto: ejecutar el esquema, crear un rol LOGIN restringido, otorgar USAGE sobre licitlens y SELECT/INSERT/UPDATE/DELETE sobre records y crear su política RLS.

## Alcance y límites actuales
El adaptador carga los registros por petición y conserva los filtros y reglas existentes.
Las escrituras se serializan con un bloqueo transaccional; se guardan filas modificadas antes de responder.
Es adecuado como primera versión interna con pocos datos. Para grandes volúmenes hay que trasladar filtros, métricas y paginación a consultas SQL e índices específicos.
La base empieza vacía; no se cargan usuarios ni licitaciones de ejemplo.
La importación manual OECE está disponible en Panel Admin → Sincronización SEACE. Consulta una sola página (máximo 20 procesos) con un rango de 0 a 30 días, timeout de 12 segundos y máximo 2 MiB. No descarga documentos ni sigue paginación. Espera 60 segundos entre ejecuciones; el cooldown de esta fase es por instancia y se reinicia al desplegar.
El cron y el envío de correos siguen sin implementar.
Las fechas y el estado desconocidos no se inventan. El monto PEN se toma de la fuente o de su conversión oficial; cero se muestra como no disponible. Los filtros iniciales muestran todos los estados y montos, dado que esta fuente no garantiza cobertura de contrataciones menores.
Cada importación registra nuevos, actualizados, descartados y sin cambios. El OCID identifica procesos; no se sobrescriben versiones más recientes ni registros de otra fuente. Los errores de consulta se registran sin insertar procesos. La llamada HTTP ocurre fuera de la transacción de escritura.
En fase 3 se podrá incorporar cursor incremental, límites persistentes entre instancias y automatización solo si se solicita. El endpoint de ingesta devuelve 501 y cron declara inactivo.
Render Free se suspende después de 15 minutos sin tráfico y puede tardar cerca de un minuto en responder al reactivarse.
Registrar la cuenta de administrador y asignar su rol desde una conexión de mantenimiento; el registro público siempre crea usuarios normales.

## Validación
npm ci
npm run lint
npm test
npm run build
Comprobar /api/v1/health (mode=postgresql), login, filtros y persistencia tras reiniciar.
No guardar credenciales en Git ni variables VITE_.

## Acceso alternativo manual — fase 3
La consulta directa desde Render recibió HTTP 403 de OECE. La misma consulta desde el equipo local recibió HTTP 200. La causa exacta del rechazo sigue pendiente; no se ha configurado ningún proxy ni automatización.
El script scripts/fetch-oece-batch.mjs exporta una página oficial validada de hasta 20 procesos, sin escribir en la base. Ejemplo: node scripts/fetch-oece-batch.mjs lote.json 7 Todos. El archivo de salida debe ser nuevo.
El lote se revisa antes de cargarlo mediante una transacción por OCID, respetando versiones más recientes y registrando la operación como MANUAL_LOCAL. El script no importa a Supabase por sí solo.
El 28/11/2026 se cargaron 20 procesos de prueba reales mediante este procedimiento; el API público devolvió 20 y el cron permaneció apagado. La importación en línea desde Render sigue pendiente.

## Resultado de prueba desde Cloudflare — fase 4
Se probó un conector autenticado en Pages Functions. Tras corregir una incompatibilidad de redirect del runtime, la API oficial respondió HTTP 403 también desde Cloudflare. No se confirmó la causa del rechazo. El conector experimental se retiró; la importación directa desde Render sigue pendiente por HTTP 403.
Los 20 procesos de la carga manual continúan disponibles. No se activaron tareas automáticas. Antes de migrar el backend por este motivo, hay que verificar que OECE permita el origen de red elegido u obtener indicaciones de acceso del proveedor.

## Importación asistida por JSON — fase 5
En Panel Admin → Sincronización SEACE, la sección Importar desde tu equipo permite abrir una muestra oficial de hasta 20 procesos, guardarla como JSON y subirla. No se realizan consultas externas desde Render al usar esta opción.
El archivo debe incluir records[].compiledRelease (paquete oficial OCDS), máximo 20 procesos y 2 MiB. Se comprueba el rango de 0 a 30 días y la categoría seleccionados. Requiere administrador y se registra como MANUAL_JSON con el identificador del operador. Los datos del archivo son aportados por el administrador; la carga no verifica de nuevo su contenido con OECE.
POST /api/v1/etl/import-json reutiliza la transacción, el control por OCID y la protección contra versiones antiguas. Los archivos inválidos se rechazan completos antes de abrir la transacción. El script scripts/fetch-oece-batch.mjs ahora incluye el campo records compatible con la carga web. Los archivos antiguos que solo contengan tenders normalizados no son compatibles.
La importación directa /etl/trigger sigue pendiente por HTTP 403. El cron continúa apagado.

## Sincronizar desde el equipo sin archivos intermedios — fase 6
La API oficial permite la consulta probada desde este equipo (HTTP 200), mientras que las pruebas desde Render y Cloudflare recibieron HTTP 403. No está confirmada la causa ni que otro proveedor gratuito lo resuelva.
Con Node.js 22 o superior y este repositorio actualizado, abrir una terminal en la raíz y ejecutar:

```sh
npm run sync:local -- 7 Todos --dry-run
npm run sync:local -- 7 Todos
```

El primer comando comprueba una página sin iniciar sesión ni enviar datos. El segundo consulta la misma fuente desde el equipo, pide el correo y la contraseña del administrador y envía directamente el paquete validado al backend HTTPS mediante /etl/import-json. La contraseña no se muestra ni se guarda en archivos; se utiliza únicamente para iniciar sesión en la aplicación. No utiliza credenciales de Supabase ni modifica su configuración. No requiere npm install para este comando: usa módulos nativos de Node y módulos locales.
Los argumentos son días (0–30, por defecto 7) y categoría (Todos, Servicios, Bienes u Obras). Se realiza una sola consulta OECE de hasta 20 procesos y 2 MiB; no hay paginación, reintentos ni tareas programadas. Si no hay procesos, termina sin pedir credenciales. Si falla OECE, termina antes de iniciar sesión.
La carga se registra como MANUAL_JSON y conserva la validación por OCID y versiones del servidor. Esperar 60 segundos entre cargas. Si se pierde la respuesta al enviar, revisar primero el historial: la base podría haber confirmado la operación. Render Free puede tardar al despertar; el inicio de sesión permite hasta 90 segundos.
Esta solución depende de que OECE permita consultas desde la conexión del operador y de que su equipo esté encendido. El botón de consulta desde Render continúa sujeto al rechazo externo; para ingesta desatendida en la nube se necesita aclarar el acceso con OECE o probar un origen permitido antes de migrar.

## Ejecución local completa — fase 8
La comparación desde GitHub del 28/11/2026 recibió HTTP 403 tanto en /api como en /api/v1/records. Una cabecera User-Agent identificativa breve tampoco resolvió el acceso desde la nube. No se confirmó la regla que rechaza esas consultas. Se conserva la fuente oficial OECE y los despliegues existentes.

La alternativa local sirve el frontend y el backend en http://127.0.0.1:3000, con HOST=127.0.0.1. El frontend local utiliza rutas del mismo origen; no envía sus solicitudes al backend de Render. La base sigue siendo Supabase: se conserva la cuenta administradora y los registros existentes. Requiere Internet para Supabase y OECE.

En este equipo, .env.local-run contiene la configuración privada de ejecución y está ignorado por Git. No lo publicar ni copiar a variables VITE_. El comando npm run build:local compila el frontend local usando directamente la configuración Vite existente y fuerza VITE_API_URL vacío. Después, npm run start:local inicia el servidor con ese archivo de entorno. Node.js 22 o superior. Para una instalación nueva se requiere npm ci y configurar su propio archivo privado.

Prueba real: /api/v1/health devolvió healthy, database_connected=true, mode=postgresql y demo_users_enabled=false. La importación directa POST /api/v1/etl/trigger devolvió HTTP 200: 20 extraídos, 0 nuevos, 0 actualizados, 20 sin cambios y 0 inválidos. No se usó la carga JSON para esta prueba. El cron continúa apagado.

## Recolector local programado — fase 9
Arquitectura: OECE oficial desde el equipo → POST /api/v1/etl/collector en Render → Supabase. Cloudflare consulta el backend habitual. La tarea no inicia el servidor local ni requiere la contraseña del administrador, JWT_SECRET_KEY o credenciales de Supabase.

El endpoint acepta una credencial dedicada aleatoria; Render conserva únicamente su huella COLLECTOR_TOKEN_SHA256 y COLLECTOR_USER_ID identifica al administrador propietario, que debe seguir activo y conservar el rol. La credencial del recolector no sirve para endpoints administrativos. La carga reutiliza las validaciones de fecha, categoría, 20 registros, 2 MiB, OCID y versión, y confirma la transacción antes de responder. El historial registra AUTOMATICO, actor collector y origen WINDOWS_COLLECTOR.

El instalador scripts/install-collector-task.ps1 debe ejecutarse desde la sesión normal del usuario Windows. Activa la credencial DPAPI CurrentUser, elimina la copia cifrada provisional de instalación y registra SOAPERU-OECE-Recolector con dos disparadores diarios: 09:00 y 15:00, UTC-05:00. No pide ni almacena la contraseña de Windows. La tarea usa la sesión interactiva existente, por lo que el equipo debe estar encendido, con Internet y con el usuario conectado. Si se pierde un horario, StartWhenAvailable permite recuperarlo al estar disponible. No se despierta el equipo.

La ejecución es oculta, no se solapan instancias y su límite es 5 minutos. Se consulta una única página de hasta 20 procesos de los últimos 7 días, categoría Todos; hay_mas no provoca paginación ni reintentos. Es un piloto acotado: no garantiza importar todas las convocatorias nuevas. Se despierta Render con una petición de salud de hasta 90 segundos antes de enviar el lote.

Estado privado fuera del repositorio: credential.dpapi (solo descifrable por el usuario Windows), registration.json (huella pública), installation.json (resultado de instalación) y runs.jsonl (últimos 100 resúmenes, sin datos crudos ni credenciales). El archivo bootstrap.dpapi de preparación está cifrado para este equipo; el instalador lo reemplaza por CurrentUser y lo elimina. No publicar estos archivos.

El instalador lanza una primera prueba y verifica LastTaskResult=0. Si falla o excede su espera, desactiva la tarea y requiere revisar el resumen antes de activarla. Puede administrarse desde el Programador de tareas de Windows con el nombre indicado. Para revocar el recolector, retirar o cambiar COLLECTOR_TOKEN_SHA256 en Render y desplegar la configuración. El cron del backend continúa apagado porque la programación está en Windows.
