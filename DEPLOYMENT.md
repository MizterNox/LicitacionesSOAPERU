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

## Conector de Cloudflare — fase 4
La importación online consulta una ruta fija /api/oece de Pages Functions. Esa función comprueba el token de acceso con el endpoint /api/v1/auth/me de Render y exige una cuenta admin activa antes de consultar la URL oficial fija. No recibe claves de PostgreSQL ni firma sesiones.
Solo /api/oece activa Functions según _routes.json; los archivos estáticos conservan su entrega estática.
El límite continúa siendo 20 procesos, una página, 2 MiB y sin reintentos. La función no expone un proxy de URL arbitraria y nunca envía el token a OECE. El cliente local conserva el acceso directo para diagnóstico. La estabilidad del acceso a OECE requiere verificación desde la infraestructura desplegada.
