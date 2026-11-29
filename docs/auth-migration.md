# Fase 5: Supabase Auth y Google

La integración utiliza Supabase para identidad y sesiones, Express para permisos y el mismo almacenamiento privado de la aplicación. La tabla de registros no se expone al navegador. El recolector conserva su credencial independiente.

## Estado comprobado al 29 de noviembre de 2026

Google está habilitado y la aplicación OAuth se publicó para usuarios externos. El propietario informó que probó su ingreso; la base confirma que el administrador interno `1` está vinculado a Supabase, activo y con rol `admin`. Se mantiene `AUTH_MODE=hybrid`; el cierre del acceso anterior se revisa por separado.

## Modos de transición

- `AUTH_MODE=legacy`: acceso anterior; valor predeterminado para revisión local sin Supabase.
- `AUTH_MODE=hybrid`: admite sesiones anteriores y Supabase. El formulario de correo usa el acceso anterior; Google usa Supabase. Permite comprobar la migración sin bloquear al administrador.
- `AUTH_MODE=supabase`: sesiones y registro mediante Supabase. Los endpoints anteriores de login, registro y renovación dejan de emitir tokens. El frontend se mantiene en el mismo dominio de Cloudflare.

El modo híbrido es temporal. No se debe anunciar el cambio completo hasta probar Google y activar el modo `supabase`.

## Configuración de Render

Configurar mediante variables del servicio, conservando las demás opciones existentes:

```dotenv
AUTH_MODE=hybrid
SUPABASE_URL=https://rwqlsxclhkchryfqadvq.supabase.co
SUPABASE_PUBLISHABLE_KEY=<clave publicable del proyecto>
```

La clave publicable puede llegar al navegador; una clave secreta o `service_role` nunca se acepta en esta configuración. El frontend obtiene la configuración pública de `GET /api/v1/auth/config`; no necesita nuevas variables de Cloudflare ni secretos en `VITE_`.

## Configuración de Google Cloud y Supabase

1. En Google Auth Platform, seleccionar un proyecto destinado a LicitLens y configurar nombre y correo de soporte.
2. Audiencia externa. Si está en pruebas, añadir como usuarios de prueba los correos del administrador y los revisores autorizados.
3. Solicitar solo identidad y perfil: `openid`, correo y perfil. No se requiere acceso a Gmail o Drive.
4. Crear un cliente OAuth de tipo **Aplicación web**.
5. Origen JavaScript: `https://licitacionessoaperu.pages.dev`.
6. URI de redirección de Google: `https://rwqlsxclhkchryfqadvq.supabase.co/auth/v1/callback`.
7. En Supabase → Authentication → Sign In / Providers → Google, habilitar Google e introducir directamente Client ID y Client Secret. No ponerlos en Git, chat ni variables del frontend. Mantener la verificación de nonce.
8. En Authentication → URL Configuration, establecer Site URL `https://licitacionessoaperu.pages.dev` y autorizar exactamente `https://licitacionessoaperu.pages.dev/dashboard` como Redirect URL.
9. Para pruebas de desarrollo autorizadas, se puede añadir por separado `http://127.0.0.1:3000/dashboard`; la revisión en memoria no necesita hacerlo.

Cuando el proveedor esté habilitado, la configuración pública del backend lo detecta (caché de hasta 60 segundos). Recargar la web y utilizar **Continuar con Google**. El SDK usa PKCE y renueva la sesión; los códigos del retorno se retiran de la URL tras procesarlos.

## Vinculación y permisos

`POST /api/v1/auth/supabase` verifica el token contra `/auth/v1/user` del proyecto configurado. Rechaza identidades anónimas o sin correo confirmado. No confía en un JWT decodificado por el navegador. Guarda la vinculación bajo el bloqueo transaccional existente antes de confirmar éxito.

Los usuarios nuevos reciben rol `user` e identificador interno numérico. `user_metadata` puede aportar un nombre visible, pero nunca roles, permisos o el estado activo.

Un correo coincidente con una cuenta anterior no basta para vincularla. Para el administrador existente se preparó explícitamente en la base un permiso de vinculación con Google para el correo del propietario, sin cambiar su ID, rol o relaciones. En el primer acceso se exige una identidad Google con correo verificado coincidente. Después se utiliza el UUID de Supabase, no el correo, para resolver la cuenta. El permiso provisional se consume y se guarda `auth_linked_at`.

El índice `records_user_supabase_subject` impide duplicar un UUID en dos usuarios. Una cuenta desactivada sigue bloqueada aunque presente un token de Supabase válido. Las importaciones manuales vuelven a comprobar el rol en la base de datos. La credencial del recolector no permite entrar en los endpoints administrativos.

La migración aditiva está en `supabase/migrations/`; `db/schema.sql` incluye el índice para instalaciones nuevas. El permiso inicial del propietario es una operación de mantenimiento de esa instalación, no una concesión automática a administradores de otras instalaciones. No se importan contraseñas ni se crean identidades Google por SQL.

## Comprobación antes del cambio definitivo

1. Con `hybrid`, entrar con Google usando la cuenta del propietario.
2. Confirmar que `/auth/me` conserva el ID interno existente y rol `admin`, y que búsquedas guardadas e historial siguen disponibles.
3. Cerrar sesión y volver a entrar; recargar la web para comprobar restauración y renovación.
4. Entrar con la cuenta Google del monitor. Debe tener rol `user`, sin acceso al panel administrativo ni a búsquedas privadas de otros usuarios.
5. Comprobar el recolector existente con su credencial independiente; revisar el historial antes de repetir una carga cuya respuesta se perdió.
6. Solo entonces cambiar Render a `AUTH_MODE=supabase`, desplegar y comprobar que el login anterior devuelve 409 y Google sigue funcionando.

El paso definitivo necesita un inicio de sesión real con Google. Pruebas con respuestas simuladas no sustituyen esa comprobación. El registro con contraseña de Supabase puede exigir confirmación de correo; no crea la sesión hasta confirmarse. Las contraseñas del login anterior no se convierten en contraseñas de Supabase por esta migración. El propietario debe utilizar Google para su primera vinculación.

## Recuperación y límites

Si Google no está configurado, mantener `hybrid` conserva el acceso anterior. Ante un problema de integración se puede restaurar `AUTH_MODE=legacy` y desplegar: el índice es compatible con el código anterior y las contraseñas históricas no se eliminan durante la transición. No borrar identidades o usuarios para intentar resolver fallos de login.

La comprobación de salud sigue midiendo API y base de datos. Para conocer el modo de autenticación consultar `/api/v1/auth/config`; que la API esté saludable no demuestra que Google esté configurado.

Referencias: [Google en Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [validación de usuario](https://supabase.com/docs/reference/javascript/auth-getuser).
