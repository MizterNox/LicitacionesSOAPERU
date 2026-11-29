# Despliegue vigente de LicitLens

## Servicios y responsabilidades

| Componente | Servicio | Función |
| --- | --- | --- |
| Interfaz | https://licitacionessoaperu.pages.dev | Cloudflare Pages sirve React y las páginas públicas |
| API | https://licitacionessoaperu.onrender.com | Express valida sesiones, permisos y operaciones |
| Identidad y base de datos | Supabase, proyecto licitlens-prod | Google/Supabase Auth y PostgreSQL privado |
| Recolección | Node.js en Windows | Consulta OECE y carga lotes al backend |

Node.js 22 o superior y npm son suficientes para ejecutar la aplicación. Las tareas Windows del recolector utilizan PowerShell. No se utiliza Python, FastAPI ni Alembic en esta implementación.

## Dependencias y compilación

El repositorio utiliza npm workspaces. El único lockfile es `package-lock.json`, en la raíz; instalar con `npm ci` desde allí. Cloudflare debe resolver las dependencias del workspace con ese lockfile.

En Cloudflare Pages: rama `main`, directorio `frontend`, comando `npm run build`, salida `dist`, variable pública `VITE_API_URL=https://licitacionessoaperu.onrender.com`. Los archivos públicos existentes se sirven directamente; las rutas SPA utilizan el fallback nativo de Pages, sin un `404.html` en la raíz.

Las páginas públicas son `/acerca`, `/privacidad` y `/condiciones`. Express también las resuelve sin extensión en el modo local. `metadata.json` se conserva como metadatos del proyecto; el arranque de Express y Vite no lo importa.

## Render: configuración del backend

El servicio actual se administra mediante su configuración de Render. `render.yaml` es una plantilla para una instalación mediante Blueprint; editarla no equivale a sincronizar la infraestructura existente.

El backend se inicia con `npm start` y expone `/api/v1/health`. Su instalación reproducible de dependencias puede hacerse con `npm ci --omit=dev`; el frontend se compila por separado en Cloudflare. El servicio existente utilizaba `npm install` como comando de construcción durante la comprobación del despliegue. Esta limpieza no modifica su configuración remota.

Variables de configuración, sin publicar valores privados:

- `NODE_ENV=production`, `SEED_DEMO_USERS=false`.
- `DATABASE_URL`: conexión del rol restringido mediante el pooler de Supabase.
- `DATABASE_CA_FILE=db/certs/prod-supabase.cer`: certificado CA público versionado; se verifica TLS.
- `JWT_SECRET_KEY`: secreto estable para el acceso anterior durante la transición.
- `FRONTEND_ORIGINS=https://licitacionessoaperu.pages.dev`.
- `COOKIE_SAME_SITE=none`; `COOKIE_DOMAIN` vacío con las direcciones gratuitas actuales.
- `AUTH_MODE`, `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`: véase [autenticación](auth-migration.md).
- `COLLECTOR_TOKEN_SHA256` y `COLLECTOR_USER_ID`: huella de la credencial dedicada y propietario del recolector. Nunca se configura aquí su token en claro.

Las entradas `sync: false` de la plantilla solicitan valores durante la creación inicial de un Blueprint. No actualizan esos valores en servicios existentes; deben gestionarse por el mecanismo elegido para ese servicio. No sincronizar una plantilla sobre producción sin revisar sus diferencias.

## Autenticación actual

Google está habilitado y la aplicación OAuth está publicada para usuarios externos. El 29 de noviembre de 2026 se comprobó en la base que el usuario interno `1` está vinculado a una identidad de Supabase, activo y con rol `admin`. Se conserva su identificador y sus relaciones.

El backend permanece en modo `hybrid` durante la transición. Esta limpieza no activa el modo exclusivo `supabase` ni elimina las dependencias del login anterior. El procedimiento de cierre está en [auth-migration.md](auth-migration.md).

## PostgreSQL

Los datos de aplicación residen en el esquema privado `licitlens`, tabla `records`, con RLS y permisos restringidos. El navegador no consulta esa tabla directamente. Para una instalación nueva, seguir [la guía de base de datos](../db/README.md). La revisión local del README utiliza memoria y no requiere una base de datos.

## Recolector y límites

Se conserva la fuente oficial OECE. Las consultas probadas desde Render, Cloudflare y GitHub recibieron HTTP 403; no se conoce la regla exacta del rechazo. El recolector consulta desde una conexión permitida y envía un lote a `POST /api/v1/etl/collector`.

El recolector actualizado obtiene un plan del backend con categorías, rango de 0 a 30 días y límite de 20 a 100 procesos (una a cinco páginas de veinte y 2 MiB cada una). El cursor, datos e historial se confirman juntos por página. No reintenta cargas. La tarea instalada en Windows ejecuta a las 09:00 y 15:00, hora Perú/Bogotá; requiere equipo encendido, Internet y sesión iniciada. La instalación portátil es manual. Consulta [el funcionamiento y los límites de la fase 1](collector.md), incluida la actualización de equipos ya activados. El esquema SQL no cambia: la configuración y avance usan el documento existente `settings/app`.

Las rutas de `scripts/` y `collector-portable/` se mantienen para conservar la instalación y los lanzadores existentes. La web solo consulta el historial; no inicia tareas en Windows. Ante una carga sin respuesta confirmada, revisar el historial antes de repetir.

## Verificación y CI

Desde la raíz:

```sh
npm ci
npm run lint
npm test
npm run build:local
```

GitHub Actions ejecuta instalación, sintaxis, pruebas y compilación del frontend en cada push a `main` y en pull requests. No consulta OECE ni utiliza credenciales de producción. La integración PostgreSQL permanece omitida si no se configura expresamente un entorno de prueba independiente.

Después de un despliegue, comprobar la versión publicada, `/api/v1/health`, la configuración pública `/api/v1/auth/config` y el acceso apropiado para cada rol. La salud de la API no sustituye una prueba de login.

El [historial de despliegue](history.md) conserva los experimentos anteriores. Sus números de fase y configuraciones describen ese período, no las instrucciones vigentes.
