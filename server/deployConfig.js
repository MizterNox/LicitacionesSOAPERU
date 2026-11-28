/**
 * Configuración pura de despliegue, CORS, cookies y endurecimiento de producción
 * para conectar el frontend en Cloudflare Pages con el backend Express.
 */

import crypto from 'node:crypto';

const DEFAULT_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_COOKIE_PATH = '/api/v1/auth';

/**
 * Parsea la variable FRONTEND_ORIGINS (lista separada por comas).
 * Normaliza espacios y diagonales finales. Ignora comodin global "*".
 */
export function parseAllowedOrigins(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return [];
  const seen = new Set();
  const out = [];
  for (const part of rawValue.split(',')) {
    const cleaned = part.trim().replace(/\/+$/, '');
    if (!cleaned || cleaned === '*') continue;
    if (!/^https?:\/\/.+/i.test(cleaned)) continue;
    const normalized = cleaned.toLowerCase();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
}

/**
 * Verifica si un Origin HTTP está permitido según la lista blanca.
 * Soporta coincidencia exacta (https://app.tudominio.pe) y subdominio comodín
 * explícito para previews de Cloudflare Pages (https://*.licitlens.pages.dev).
 */
export function isOriginAllowed(origin, allowedOrigins = []) {
  if (!origin || typeof origin !== 'string') return false;
  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  const normalizedOrigin = `${parsedOrigin.protocol}//${parsedOrigin.host}`.toLowerCase();

  for (const pattern of allowedOrigins) {
    if (pattern === normalizedOrigin) {
      return true;
    }

    // Patrón comodín de subdominio seguro: https://*.proyecto.pages.dev
    if (pattern.includes('://*.')) {
      const [protoPart, hostSuffix] = pattern.split('://*.');
      if (
        protoPart &&
        hostSuffix &&
        parsedOrigin.protocol === `${protoPart}:` &&
        parsedOrigin.host.toLowerCase().endsWith(`.${hostSuffix}`) &&
        parsedOrigin.host.length > hostSuffix.length + 1
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Valida protección CSRF en endpoints con cookie HttpOnly (refresh/logout).
 * Permite solicitudes con cabecera X-Requested-With, mismo host, u Origin en lista blanca.
 */
export function validateCsrfOrigin(headers = {}, allowedOrigins = []) {
  if (headers['x-requested-with']) {
    return { ok: true };
  }

  const origin = headers.origin;
  const host = headers['x-forwarded-host'] || headers.host;
  if (!origin) {
    return { ok: true };
  }

  if (isOriginAllowed(origin, allowedOrigins)) {
    return { ok: true };
  }

  if (host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost === String(host).toLowerCase()) {
        return { ok: true };
      }
    } catch {
      return { ok: false, status: 403, detail: 'Origen de solicitud inválido.' };
    }
  }

  return { ok: false, status: 403, detail: 'Solicitud rechazada por validación de origen.' };
}

/**
 * Resuelve el secreto JWT.
 * En producción (NODE_ENV=production) exige JWT_SECRET_KEY >= 32 caracteres para
 * evitar secretos efímeros que rompan sesiones o debiliten la firma.
 */
export function resolveJwtSecret(env = {}) {
  const provided = String(env.JWT_SECRET_KEY || '').trim();
  const isProd = String(env.NODE_ENV || '').toLowerCase() === 'production';

  if (isProd) {
    if (provided.length < 32) {
      throw new Error(
        'JWT_SECRET_KEY es obligatorio en producción y debe tener al menos 32 caracteres.',
      );
    }
    return provided;
  }

  return provided.length >= 16 ? provided : crypto.randomBytes(32).toString('hex');
}

/**
 * Determina si se deben sembrar cuentas demo al arrancar.
 * - Desarrollo / Vista previa: activo por defecto.
 * - Producción: desactivado por defecto salvo SEED_DEMO_USERS=true explícito.
 */
export function shouldSeedDemoUsers(env = {}) {
  const flag = String(env.SEED_DEMO_USERS ?? '').trim().toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  if (flag === 'false' || flag === '0') return false;
  return String(env.NODE_ENV || '').toLowerCase() !== 'production';
}

/**
 * Construye opciones de la cookie HttpOnly del refresh token adaptadas
 * a despliegue cross-origin (*.pages.dev) o subdominio compartido (.tudominio.pe).
 */
export function buildRefreshCookieOptions(env = {}) {
  const sameSiteRaw = String(env.COOKIE_SAME_SITE || 'none').trim().toLowerCase();
  const sameSite = sameSiteRaw === 'lax' || sameSiteRaw === 'strict' ? sameSiteRaw : 'none';
  const domain = String(env.COOKIE_DOMAIN || '').trim();

  const opts = {
    httpOnly: true,
    sameSite,
    secure: true,
    maxAge: DEFAULT_COOKIE_MAX_AGE_MS,
    path: REFRESH_COOKIE_PATH,
  };

  if (sameSite === 'none') {
    opts.partitioned = true;
  }
  if (domain) {
    opts.domain = domain;
  }

  return opts;
}
