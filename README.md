# LicitLens / LicitacionesSOAPERU

Aplicación de SOAPERU S.R.L. para consultar procesos de contratación pública de Perú, filtrarlos y calcular su afinidad con servicios de tecnología mediante reglas.

Este README describe la implementación actual: **Node.js + Express**, **React + Vite + Tailwind** y persistencia PostgreSQL en producción. La aplicación y el recolector no requieren Python, FastAPI ni Alembic. El código activo está en `server.js`, `server/`, `frontend/` y `scripts/`.

## Consultar la aplicación publicada

- Web: [licitacionessoaperu.pages.dev](https://licitacionessoaperu.pages.dev).
- API: [licitacionessoaperu.onrender.com](https://licitacionessoaperu.onrender.com).
- Comprobación de la API: [GET /api/v1/health](https://licitacionessoaperu.onrender.com/api/v1/health).

La web se puede consultar desde otro equipo sin clonar el proyecto, abrir Codex o iniciar un servidor local. Render gratuito puede tardar cerca de un minuto en despertar. Los datos ya guardados siguen disponibles aunque el equipo recolector esté apagado.

La autenticación admite una transición del login anterior a Supabase Auth y Google; el modo activo depende de la configuración del backend. Consulta [la guía de migración](docs/auth-migration.md). En modo local legacy se utiliza correo y contraseña propios de la aplicación. Un correo de Gmail se puede utilizar para registrarse, pero escribir una dirección Gmail no equivale a entrar con Google. El botón Google solo aparece al habilitar el proveedor en Supabase. El registro crea usuarios normales; revisar el código no requiere compartir la cuenta administradora del propietario. El acceso a GitHub y el acceso a la aplicación son independientes.

## Clonar y revisar los archivos

Requisitos: Git y Node.js **22 o superior**, con npm incluido. Comprueba la instalación en una terminal nueva:

```sh
git --version
node --version
npm --version
```

Clona el repositorio y entra en su carpeta:

```sh
git clone https://github.com/MizterNox/LicitacionesSOAPERU.git
cd LicitacionesSOAPERU
```

Si GitHub solicita acceso porque el repositorio es privado, el propietario debe invitar al revisor y este debe autenticarse con su propia cuenta de GitHub. No se comparte la contraseña del propietario. Puedes abrir la carpeta en tu editor; por ejemplo, `code .` si tienes Visual Studio Code y su comando instalado.

## Ejecutar una copia local para revisión

Esta es la ruta recomendada para un monitor o revisor: el frontend y la API se sirven juntos en `http://127.0.0.1:3000`. Utiliza datos de demostración en memoria y no necesita acceso a la base de producción ni credenciales del recolector.

### 1. Instalar las dependencias

Desde la raíz del repositorio, donde están `package.json` y `package-lock.json`:

```sh
npm ci
```

El repositorio usa npm workspaces y un único `package-lock.json` en la raíz: este comando instala también las dependencias del frontend. No hace falta instalar Python, crear un entorno virtual, ejecutar Alembic ni instalar PostgreSQL para esta modalidad.

### 2. Crear la configuración privada local

En Windows CMD:

```bat
copy .env.example .env.local-run
```

En PowerShell:

```powershell
Copy-Item .env.example .env.local-run
```

En Linux o macOS:

```sh
cp .env.example .env.local-run
```

El ejemplo deja `DATABASE_URL` vacío, `NODE_ENV=development`, `HOST=127.0.0.1` y `SEED_DEMO_USERS=false`. Conserva esos valores para la revisión aislada. Asegúrate de que tu terminal no tenga una `DATABASE_URL` de producción heredada: las variables existentes tienen prioridad sobre `--env-file`.

No hay contraseñas compartidas para esta instalación. Tras arrancar, utiliza **Regístrate aquí** en la pantalla de acceso y elige tus propias credenciales. La cuenta tendrá rol `user`.

Si necesitas revisar el panel de administración, antes del arranque configura `ADMIN_EMAIL` y `ADMIN_PASSWORD` en tu archivo privado con un correo de prueba y una contraseña que elijas. Con `SEED_DEMO_USERS=false`, esto crea un administrador únicamente en el modo local en memoria. No cambia roles en producción. No publiques ese archivo.

### 3. Compilar e iniciar

```sh
npm run build:local
npm run start:local
```

Mantén esa terminal abierta y visita:

- Aplicación: [http://127.0.0.1:3000](http://127.0.0.1:3000).
- Salud: [http://127.0.0.1:3000/api/v1/health](http://127.0.0.1:3000/api/v1/health).

La comprobación de salud debe indicar `mode: "in-memory"` y `demo_users_enabled: false`. Es normal que `database_connected` sea `false` en esta modalidad. Hay procesos de demostración para revisar la interfaz: no corresponden a la base real ni demuestran una extracción de OECE.

Usuarios, filtros y cambios locales se pierden al reiniciar el servidor. Si configuraste un administrador local, se vuelve a crear al arrancar. Para detenerlo, presiona `Ctrl+C`.

`build:local` fuerza una URL de API del mismo origen y evita el empaquetado de la configuración de Vite que dio problemas en el entorno Windows anterior. Después de cambiar archivos del frontend, vuelve a ejecutar `npm run build:local` y recarga el navegador. Después de cambiar el backend, reinicia el servidor.

El comando `npm --prefix frontend run dev` inicia solo Vite, no la API Express. No sustituye los pasos anteriores. Los scripts del recolector consultan el backend publicado de Render, por lo que tampoco forman parte de esta prueba local aislada.

## Arquitectura de producción y recolección

```text
API oficial OECE -> recolector Node.js en Windows -> API Express en Render
                                                            |
                                                  PostgreSQL en Supabase
                                                            |
                                       API Express -> web en Cloudflare Pages
```

La fuente se conserva en [API oficial OECE](https://contratacionesabiertas.oece.gob.pe/api), principalmente `/api/v1/recordsAfter`. Las pruebas registradas recibieron HTTP 200 desde el equipo local y HTTP 403 desde Render, Cloudflare y GitHub Actions. No se ha confirmado la regla exacta del rechazo ni una solución de consulta directa desde la nube.

El recolector lee la **configuración central del panel Admin**: Servicios, Bienes, Obras o combinación, rango de **0 a 30 días** y límite de **20 a 100 procesos** por ejecución. Conserva como valores iniciales Todos, siete días y veinte procesos. Recorre de una a cinco páginas de hasta veinte procesos y **2 MiB**, con cursor persistido después de cada carga confirmada. Despierta Render, obtiene un plan y envía los lotes autenticados a `POST /api/v1/etl/collector`; el backend valida, evita duplicados por OCID y protege las versiones más recientes. No reintenta cargas.

El panel distingue recorrido parcial y finalizado. OECE no informa el número exacto de pendientes: se indica si existe continuación, sin inventar un total. Los estados de los ítems y los plazos de consultas y ofertas se muestran por separado. Consulta [configuración, límites y actualización de equipos](docs/collector.md).

La interfaz presenta el estado activo informado por los ítems como **Convocado**, con su procedencia en la explicación de la etiqueta. Esto no confirma vigencia para ofertar ni cambia las métricas o el filtro de vigentes. Tabla, vista rápida y ficha muestran **Consultas** y **Ofertas** por separado, con hora de Perú y “Sin confirmar” cuando falta el dato. Los accesos a bases seleccionan documentos oficiales cuyo nombre identifica las bases, priorizan las integradas y muestran el formato recibido; no sustituyen las bases por el primer documento del proceso ni prometen una vista PDF para archivos comprimidos. El acceso abre el enlace oficial, cuya disponibilidad depende de SEACE.

La tarea Windows de la instalación principal ejecuta a las 09:00 y 15:00, hora Perú/Bogotá. Necesita equipo encendido, conexión y sesión Windows iniciada. **Actualizar historial** en la web solo consulta resultados: no inicia una tarea Windows. La extracción portátil es manual. La fase 3 permite instalar una tarea separada que envía un pulso cada cinco minutos, sin consultar OECE ni cambiar los horarios de extracción; [instalación e interpretación del estado](docs/collector.md#comunicación-del-recolector-fase-3).

### Preparar un recolector portátil

Para revisar el código o consultar la web no es necesario instalarlo. Solo se requiere si el operador autorizado quiere demostrar una extracción desde su equipo.

En Windows, desde la raíz del repositorio:

```sh
node scripts/build-collector-package.mjs
```

Genera `outputs/collector-portable/Recolector-LicitLens/`, sin dependencias externas ni credenciales. Rechaza un destino existente para no sobrescribir un paquete que ya pueda contener una transferencia privada. Conserva o mueve la carpeta anterior antes de volver a generar.

Consulta [las instrucciones del paquete](collector-portable/LEEME.txt). El propietario ejecuta `Preparar transferencia.cmd` en su laptop con su usuario Windows e indica la ruta absoluta de la carpeta privada de su recolector actual. Transfiere el paquete y el archivo cifrado por un medio privado, y conserva la frase de cifrado separada. El segundo equipo ejecuta `Activar en este equipo.cmd` y `Actualizar ahora.cmd` con el mismo usuario Windows, sin **Ejecutar como administrador**. `Diagnosticar Windows.cmd` comprueba DPAPI con un dato ficticio y no lee credenciales.

La activación correcta elimina la transferencia de esa carpeta: no hace falta activarla otra vez. Si se vuelve a activar, puede avisar que falta un archivo. Comprueba entonces la ejecución del recolector. El estado privado se guarda fuera del repositorio, en `%LOCALAPPDATA%\LicitLens\RecolectorPresentacion`.

Para actualizar un equipo ya activado, extrae el paquete nuevo en una carpeta nueva y ejecuta `Actualizar ahora.cmd` con el mismo usuario Windows. Conserva la credencial existente; no repitas la transferencia ni la activación. El backend conserva compatibilidad con el recolector anterior, pero ese cliente no aplica la configuración central ni avanza el cursor.

Para habilitar el pulso en un equipo de presentación ya activado, ejecuta **Instalar pulso.cmd** desde la carpeta nueva y con el mismo usuario Windows. No repitas la activación. Si cambias la carpeta del paquete, vuelve a ejecutar ese instalador para actualizar la ruta. **Retirar pulso.cmd** elimina únicamente esa tarea de comunicación.

Ambos equipos comparten la autorización de carga actual: revocarla afecta a ambos. La fase 3 distingue las instalaciones actualizadas mediante un identificador aleatorio, asociado también a sus ejecuciones; no identifica físicamente una máquina ni permite revocarla por separado. Esa credencial no permite entrar en el panel administrativo. No incluyas credenciales, transferencias ni estados privados en un ZIP público o en Git.

## Mapa del código

| Ruta | Contenido |
| --- | --- |
| `server.js` | API Express, autenticación propia y servicio de archivos del frontend |
| `server/oece.js` | Consulta acotada, validación y normalización de OECE |
| `server/manualImport.js` | Importación autenticada y auditoría |
| `server/scorer.js` | Reglas de afinidad TI y exclusiones |
| `server/store.js` | Filtros, métricas y almacenamiento en memoria para desarrollo |
| `server/database.js` | Adaptador PostgreSQL de producción |
| `server/*.test.js` | Pruebas del backend y el recolector |
| `frontend/src/` | Interfaz React, rutas, vistas y cliente de API |
| `scripts/run-collector.mjs` | Consulta y carga del recolector |
| `scripts/portable.mjs`, `scripts/transfer.mjs` | Activación y transferencia cifrada |
| `scripts/windows-secret.mjs` | Protección DPAPI para el usuario Windows |
| `scripts/build-collector-package.mjs` | Generación del paquete portátil |
| `collector-portable/` | Lanzadores e instrucciones del paquete |
| `db/schema.sql` | Esquema PostgreSQL actual |
| `docs/deployment.md` | Configuración vigente del despliegue |
| `docs/auth-migration.md` | Autenticación y transición a Supabase |
| `docs/history.md` | Historial de experimentos y despliegues |
| `db/README.md` | Instalación inicial y límites del historial de migraciones |
| `.github/workflows/ci.yml` | Comprobaciones automáticas de instalación, sintaxis, pruebas y compilación |
| `metadata.json` | Metadatos conservados del proyecto |

## Comprobaciones y actualización de la copia

Desde la raíz:

```sh
npm run lint
npm test
npm run build:local
```

La prueba de integración PostgreSQL se omite si no se configura su entorno específico; las pruebas unitarias no necesitan la base de producción. `lint` comprueba sintaxis de los módulos principales; no es un análisis completo de seguridad.

Para actualizar una copia sin cambios propios pendientes:

```sh
git status
git pull --ff-only
npm ci
npm run build:local
```

Después reinicia `npm run start:local`. Si tienes cambios propios, guárdalos antes de actualizar y evita sobrescribirlos. Si aparece `EADDRINUSE`, cierra el otro proceso que usa el puerto 3000 o configura otro `PORT` en tu archivo local. Si falta el frontend compilado, ejecuta `npm run build:local`.

## Alcance real y pendientes

Las fases 3 y 4 de mejora documental añaden orden por publicación o actualización OECE, fechas diferenciadas y alcance de la búsqueda visible. La ficha incluye **Cómo participar**, modalidad, siguiente comprobación, lista de preparación y accesos oficiales generales. Consulta [criterios de actualidad y participación](docs/participation-freshness.md). No se registra una participación ni se envían ofertas desde LicitLens.

Cronogramas y filtros de cierres: la ficha y la vista rápida conservan inicio y fin de convocatoria informados en el JSON de OECE, aunque coincidan, y los separan del periodo de consultas y del cierre confirmado de ofertas. Coincidencia de fechas no significa “cierra hoy”. El aviso “Cierra hoy” se limita a consultas u ofertas cuyo cierre esté confirmado y aún no haya vencido, según hora de Perú. Una fecha sin hora se muestra como tal.

Los controles **Qué cierre buscar** (Ofertas/Consultas) y **Cuándo cierra** permiten cualquier plazo, hoy, próximas 48 horas, próximos siete días o sin plazo confirmado. Los intervalos futuros excluyen fechas vencidas y estados terminales; 48 horas significa una ventana móvil desde la hora de consulta. “Cualquier plazo” incluye fechas desconocidas. El orden “Cierre más próximo” usa el tipo elegido. Tabla, métricas, búsquedas guardadas y exportaciones comparten estas reglas. Los filtros antiguos sin tipo explícito siguen refiriéndose a ofertas; `plazo=30d` se conserva por compatibilidad. Los correos siguen sin implementar.

Estos cambios leen los datos ya conservados y no requieren migración SQL ni reinstalar el recolector. No recuperan por sí solos fechas que falten en la fuente ni validan automáticamente la posibilidad de participar. El análisis de documentos con IA corresponde a fases posteriores.

- La afinidad se calcula con reglas; no es IA generativa ni una probabilidad de adjudicación.
- Los montos, estados y plazos desconocidos deben mantenerse como desconocidos. La fuente no garantiza cobertura de todas las contrataciones menores y un monto bajo no confirma por sí solo esa modalidad.
- La fase 2 clasifica TI, No TI y Por revisar con evidencia; muestra Afinidad TI de 0 a 100 por reglas. La referencia UIT se configura por año y el monto bajo no confirma modalidad menor. [Criterios, cifras y límites](docs/classification-metrics.md).
- Paginación y configuración central del recolector: fase 1 implementada; [funcionamiento y límites](docs/collector.md).
- Interfaz y pulso del recolector: fase 3 implementada. Objeto contractual y especialidad se combinan; las líneas SOAPERU son opcionales en filtros avanzados. El panel muestra comunicación recibida por instalación, ejecución, configuración aplicada y próximo horario informado por Windows. Sin pulso reciente no se puede concluir que el equipo esté apagado.
- Envío real de alertas por correo: fase 4, pendiente. La respuesta de prueba actual es simulada.
- Google y Supabase Auth: proveedor habilitado, OAuth publicado para usuarios externos y administrador vinculado. Se mantiene el modo de transición; véase [autenticación](docs/auth-migration.md).

## Persistencia y despliegue

El despliegue actual usa Cloudflare Pages para el frontend, Render para Express y Supabase PostgreSQL con el esquema privado `licitlens`. El navegador consulta Express y no accede directamente a la tabla de registros. La guía de operaciones está en [docs/deployment.md](docs/deployment.md).

Para una revisión local no conectes la base de producción. Una instalación con persistencia necesita su propio entorno PostgreSQL compatible, el esquema de `db/schema.sql`, un rol restringido y TLS validado según `server/database.js`. Las credenciales se configuran de forma privada. La guía de arranque anterior no realiza cambios de infraestructura ni migraciones.

No publiques archivos `.env`, contraseñas, JWT, conexiones de base de datos o archivos DPAPI. Las variables `VITE_` llegan al navegador y no deben contener secretos. El archivo `.env.example` contiene únicamente opciones de configuración sin credenciales.

## Uso y licencia

Proyecto desarrollado para SOAPERU S.R.L. La revisión por personas autorizadas no concede derechos de redistribución o comercialización. No se declara una licencia de software libre.
