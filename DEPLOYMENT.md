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
La ingesta SEACE real, envío de correos y cron no están implementados. El endpoint de ingesta devuelve 501 y cron declara inactivo.
Render Free se suspende después de 15 minutos sin tráfico y puede tardar cerca de un minuto en responder al reactivarse.
Registrar la cuenta de administrador y asignar su rol desde una conexión de mantenimiento; el registro público siempre crea usuarios normales.

## Validación
npm ci
npm run lint
npm test
npm run build
Comprobar /api/v1/health (mode=postgresql), login, filtros y persistencia tras reiniciar.
No guardar credenciales en Git ni variables VITE_.
