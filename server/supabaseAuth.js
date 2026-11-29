import jwt from 'jsonwebtoken';

export class AuthError extends Error {
  constructor(message, status=401) { super(message); this.status=status; }
}
const normalizeEmail = value => String(value || '').trim().toLowerCase();
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function authConfig(env=process.env) {
  const mode = env.AUTH_MODE || 'legacy';
  if (!['legacy','hybrid','supabase'].includes(mode)) throw Error('AUTH_MODE debe ser legacy, hybrid o supabase.');
  if (mode === 'legacy') return {mode, enabled:false};
  const url = new URL(env.SUPABASE_URL || '');
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw Error('SUPABASE_URL debe ser el origen HTTPS de tu proyecto.');
  }
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY || '';
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) throw Error('Configura una clave publicable de Supabase; no una clave secreta.');
  return {mode, enabled:true, url:url.origin, publishableKey};
}

export function createIdentityVerifier(config, {fetchImpl=fetch}={}) {
  return async token => {
    if (!config.enabled || typeof token !== 'string' || token.length > 16384 || !token) throw new AuthError('Sesión no válida.');
    let response;
    try {
      response = await fetchImpl(config.url+'/auth/v1/user', {
        headers:{apikey:config.publishableKey, Authorization:'Bearer '+token},
        redirect:'error', signal:AbortSignal.timeout(5000),
      });
    } catch { throw new AuthError('No se pudo verificar la sesión con Supabase. Intenta nuevamente.', 503); }
    if (response.status === 401 || response.status === 403) throw new AuthError('Sesión de Supabase no válida o expirada.');
    if (!response.ok) throw new AuthError('Supabase Auth no está disponible.', 503);
    let identity;
    try { identity = await response.json(); } catch { throw new AuthError('Respuesta de autenticación no válida.', 503); }
    if (!uuid(identity?.id) || !identity.email_confirmed_at || identity.is_anonymous || !normalizeEmail(identity.email)) {
      throw new AuthError('Verifica tu correo antes de acceder.');
    }
    return identity;
  };
}

// Roles, active status and numeric IDs always come from the private application store.
export function resolveIdentity(state, identity, {create=false, now=new Date()}={}) {
  if (!uuid(identity?.id) || !identity.email_confirmed_at || identity.is_anonymous) throw new AuthError('Identidad no válida.');
  const matches = state.users.filter(user => user.supabase_user_id === identity.id);
  if (matches.length > 1) throw new AuthError('Vinculación duplicada. Contacta al administrador.', 409);
  if (matches.length === 1) {
    if (!matches[0].activo) throw new AuthError('La cuenta se encuentra desactivada.', 403);
    return matches[0];
  }
  if (!create) throw new AuthError('Inicia sesión nuevamente para sincronizar tu cuenta.');
  const email = normalizeEmail(identity.email);
  if (!email) throw new AuthError('La identidad no tiene correo verificado.');
  const existing = state.users.find(user => normalizeEmail(user.email) === email);
  if (existing) {
    // Explicit migration grant from trusted server-side data. Never infer admin rights from metadata.
    const googleVerified = identity.identities?.some(item => item.provider === 'google' &&
      item.identity_data?.email_verified === true && normalizeEmail(item.identity_data?.email) === email);
    if (existing.supabase_user_id || existing.supabase_link_provider !== 'google' ||
        normalizeEmail(existing.supabase_link_email) !== email || !googleVerified) {
      throw new AuthError('Ya existe una cuenta con ese correo. Contacta al administrador para vincularla.', 409);
    }
    if (!existing.activo) throw new AuthError('La cuenta se encuentra desactivada.', 403);
    existing.supabase_user_id = identity.id;
    existing.auth_linked_at = now.toISOString();
    delete existing.supabase_link_provider;
    delete existing.supabase_link_email;
    return existing;
  }
  const name = String(identity.user_metadata?.full_name || identity.user_metadata?.name || email.split('@')[0]).replace(/[<>]/g, '').slice(0,120);
  const user = {id:state.nextUserId(), email, nombre:name, rol:'user', activo:true,
    creado_en:now.toISOString(), supabase_user_id:identity.id, auth_linked_at:now.toISOString()};
  state.users.push(user);
  return user;
}

export function legacySubject(token, jwtSecret) {
  let decoded;
  try { decoded = jwt.verify(token, jwtSecret, {algorithms:['HS256']}); }
  catch { throw new AuthError('Token de acceso inválido o expirado.'); }
  if (decoded.type !== 'access' || !/^\d+$/.test(decoded.sub)) throw new AuthError('Token no válido.');
  return decoded.sub;
}

export function createAccessResolver({config, jwtSecret, verifyIdentity, findBySubject}) {
  return async token => {
    if (config.mode !== 'supabase') {
      try { return legacySubject(token, jwtSecret); }
      catch (error) { if (!config.enabled) throw error; }
    }
    const identity = await verifyIdentity(token);
    const user = await findBySubject(identity.id);
    if (!user?.activo) throw new AuthError('Cuenta sin vincular o desactivada.');
    return String(user.id);
  };
}
