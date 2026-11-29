# Base de datos de LicitLens

La revisión local descrita en el README funciona en memoria. Esta guía corresponde a una instalación PostgreSQL independiente; no se debe usar la base de producción para pruebas.

## Archivos y alcance

- `schema.sql`: esquema inicial de aplicación, tabla privada `licitlens.records`, índices y revocación de acceso de los roles públicos.
- `certs/prod-supabase.cer`: certificado CA público de la instalación actual; no contiene la contraseña ni una clave privada. Para otra instalación, comprobar el certificado que corresponda.
- `../supabase/migrations/`: migraciones incrementales versionadas. La migración de identidades agrega un índice; por sí sola no crea la tabla inicial.

El esquema inicial se aplicó antes de incorporar las migraciones incrementales al repositorio. No asumir que `supabase db reset` reconstruye toda la instalación: primero debe reconciliarse ese historial con una migración inicial completa. Esta limpieza documenta el estado y no modifica la base ni su historial remoto.

## Instalación nueva

1. Preparar un proyecto Supabase o un PostgreSQL compatible con conexión TLS verificada. El script inicial hace referencia a los roles `anon` y `authenticated` que existen en Supabase; si se usa un PostgreSQL genérico, revisar previamente las diferencias de roles.
2. Aplicar `schema.sql` mediante una conexión de mantenimiento autorizada. Verificar que `licitlens.records` y sus índices existen y que RLS está habilitado.
3. Aprovisionar de forma privada un rol LOGIN para el backend, sin privilegios de superusuario ni `BYPASSRLS`. Otorgar `USAGE` sobre `licitlens`, las operaciones necesarias sobre `records` y una política RLS limitada a ese rol. El esquema inicial no crea su contraseña ni esa política. Los roles del navegador deben conservarse sin acceso a la tabla.
4. Configurar `DATABASE_URL` y la CA correspondiente fuera de Git, según `server/database.js`. Para un pooler, utilizar el formato de usuario y conexión del proyecto de destino.
5. Comprobar `/api/v1/health`: debe indicar `mode: "postgresql"` y `database_connected: true`. Comprobar también una escritura autorizada y su persistencia en ese entorno de prueba.

La base persistente comienza sin cuentas de demostración. La creación y asignación inicial del administrador requieren una operación controlada de mantenimiento; las variables `ADMIN_EMAIL` y `ADMIN_PASSWORD` del modo en memoria no asignan roles administrativos a la base persistente.

Supabase Auth administra identidades y sesiones. La aplicación conserva sus identificadores internos y sus roles en el almacenamiento privado. La vinculación de un administrador anterior requiere autorización explícita del servidor; no se concede por un campo editable del perfil. Véase [la guía de autenticación](../docs/auth-migration.md).

## Pruebas

`npm test` ejecuta las pruebas unitarias sin necesitar PostgreSQL. La prueba de integración optativa utiliza el registro y login anteriores; necesita `AUTH_MODE=legacy` o `hybrid` y una base de prueba aislada. No activarla contra producción. Su adaptación al modo exclusivo Supabase se hará al cerrar la transición.
