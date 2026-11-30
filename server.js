import {closingSummary} from './shared/schedule.js';
/**
 * Servidor Express unificado para LicitLens SEACE (API REST + Frontend SPA estático).
 * Reemplaza el backend Python/FastAPI para ejecución nativa en AI Studio (Node.js 22, puerto 3000).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createManualImportHandler } from './server/manualImport.js';
import {createCollectorHandlers} from './server/collectorRoutes.js';
import {collectorView,defaultCollector,updateCollectorConfig} from './server/collectorProtocol.js';
import { connectDatabase, databaseMiddleware, requestStore } from './server/database.js';
import {authConfig, createIdentityVerifier, resolveIdentity, legacySubject, createAccessResolver} from './server/supabaseAuth.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { RUBROS_VALIDOS } from './server/scorer.js';
import {
  createStore,
  createRateLimiter,
  filterAndSortTenders,
  computeMonthlyMetrics,
  computeMetricsSummary,
  computeSearchSuggestions,
  generateCsvBuffer,
  generateXlsxBuffer,
  computeAdminOverview,
  updateAdminUser,
} from './server/store.js';

import {
  parseAllowedOrigins,
  isOriginAllowed,
  validateCsrfOrigin,
  resolveJwtSecret,
  shouldSeedDemoUsers,
  buildRefreshCookieOptions,
} from './server/deployConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_SECRET = resolveJwtSecret(process.env);
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.FRONTEND_ORIGINS || '');
const SEED_DEMO_USERS = shouldSeedDemoUsers(process.env);
const REFRESH_COOKIE_NAME = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const DUMMY_HASH = bcrypt.hashSync('dummy_timing_protection_password', 10);

const fallbackStore = createStore({
  seedDemoUsers: SEED_DEMO_USERS,
  bootstrapAdmin:
    process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD
      ? { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }
      : null,
});
const pool = connectDatabase();
if (pool) await pool.query('select 1 from licitlens.records limit 1');
const store = requestStore(fallbackStore);
const AUTH_CONFIG = authConfig();
const verifyIdentity = createIdentityVerifier(AUTH_CONFIG);
const importAccessResolver = createAccessResolver({config:AUTH_CONFIG, jwtSecret:JWT_SECRET, verifyIdentity,
  findBySubject:async subject => {
    const {rows} = await pool.query("select data from licitlens.records where collection='users' and data->>'supabase_user_id'=$1", [subject]);
    return rows.length === 1 ? rows[0].data : null;
  }});
const loginRateLimiter = createRateLimiter(5, 15 * 60 * 1000);
const loginIpRateLimiter = createRateLimiter(20, 15 * 60 * 1000);
const registerRateLimiter = createRateLimiter(10, 15 * 60 * 1000);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// CORS estricto por lista blanca (Cloudflare Pages -> Backend API con cookies HttpOnly)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin, ALLOWED_ORIGINS)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

// Cabeceras de seguridad básicas (sin X-Frame-Options: DENY para permitir el iframe de vista previa)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// =========================================================================
// UTILIDADES DE AUTENTICACIÓN JWT
// =========================================================================

function serializeUser(u) {
  return {
    id: u.id,
    email: u.email,
    nombre: u.nombre,
    rol: u.rol,
    activo: u.activo,
    creado_en: u.creado_en,
  };
}

function createToken(user, type, expiresIn) {
  return jwt.sign(
    { sub: String(user.id), email: user.email, rol: user.rol, type },
    JWT_SECRET,
    { expiresIn },
  );
}

function getRefreshCookieOptions() {
  return buildRefreshCookieOptions(process.env);
}

function issueTokens(user, res) {
  const accessToken = createToken(user, 'access', '30m');
  const refreshToken = createToken(user, 'refresh', '7d');
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  res.setHeader('Cache-Control', 'no-store');
  return accessToken;
}

function verifyCookieCsrf(req, res, next) {
  const check = validateCsrfOrigin(req.headers, ALLOWED_ORIGINS);
  if (!check.ok) {
    return res.status(check.status || 403).json({ detail: check.detail });
  }
  return next();
}

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return res.status(401).json({detail:'No autenticado. Inicie sesión para continuar.'});
  try {
    let user;
    if (AUTH_CONFIG.mode !== 'supabase') {
      try { user = store.users.find(u => String(u.id) === legacySubject(token, JWT_SECRET)); }
      catch (error) { if (!AUTH_CONFIG.enabled) throw error; }
    }
    if (!user && AUTH_CONFIG.enabled) user = resolveIdentity(store, await verifyIdentity(token));
    if (!user?.activo) return res.status(401).json({detail:'Usuario no válido o desactivado.'});
    req.user = user;
    return next();
  } catch (error) {
    return res.status(error.status || 401).json({detail:error.status ? error.message : 'No se pudo verificar la sesión.'});
  }
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.rol !== 'admin') {
      return res.status(403).json({ detail: 'Se requieren privilegios de administrador.' });
    }
    next();
  });
}

// =========================================================================
// HEALTH CHECK
// =========================================================================

app.get(['/health', '/api/v1/health'], async (req,res) => {
  try {
    if (pool) await pool.query('select 1 from licitlens.records limit 1');
    return res.json({status:'healthy', service:'licitlens-api', environment:NODE_ENV,
      database_connected:Boolean(pool), mode:pool ? 'postgresql' : 'in-memory',
      demo_users_enabled:!pool && SEED_DEMO_USERS, timestamp:new Date().toISOString()});
  } catch { return res.status(503).json({status:'unhealthy',database_connected:false}); }
});
app.post('/api/v1/etl/trigger', createManualImportHandler({pool,jwtSecret:JWT_SECRET,verifyAccessToken:importAccessResolver}));
app.post('/api/v1/etl/import-json', createManualImportHandler({pool,jwtSecret:JWT_SECRET,mode:'json',verifyAccessToken:importAccessResolver}));
const collectorAuth={tokenHash:process.env.COLLECTOR_TOKEN_SHA256,userId:process.env.COLLECTOR_USER_ID};
const collectorHandlers=createCollectorHandlers({pool,collectorAuth});
const legacyCollector=createManualImportHandler({pool,mode:'collector',collectorAuth});
app.post('/api/v1/etl/collector/plan',collectorHandlers.plan);
app.post('/api/v1/etl/collector/finish',collectorHandlers.finish);
app.post('/api/v1/etl/collector/heartbeat',collectorHandlers.heartbeat);
app.post('/api/v1/etl/collector',(req,res)=>req.body?.protocol_version===2?collectorHandlers.upload(req,res):legacyCollector(req,res));
// Public configuration contains only a publishable key; never service credentials.
let googleSettings = {checked:0, enabled:false};
app.get('/api/v1/auth/config', async (_req,res) => {
  res.setHeader('Cache-Control','no-store');
  if (!AUTH_CONFIG.enabled) return res.json(AUTH_CONFIG);
  if (Date.now() - googleSettings.checked > 60000) {
    try {
      const response = await fetch(AUTH_CONFIG.url+'/auth/v1/settings', {
        headers:{apikey:AUTH_CONFIG.publishableKey}, redirect:'error', signal:AbortSignal.timeout(5000)});
      if (!response.ok) throw Error();
      const settings = await response.json();
      googleSettings = {checked:Date.now(), enabled:settings.external?.google === true};
    } catch { googleSettings = {checked:Date.now(), enabled:false}; }
  }
  return res.json({...AUTH_CONFIG, googleEnabled:googleSettings.enabled});
});
if (pool) app.use('/api', databaseMiddleware(pool));
app.post('/api/v1/auth/supabase', async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if (!AUTH_CONFIG.enabled) return res.status(409).json({detail:'Supabase Auth todavía no está activado.'});
  const header = req.headers.authorization || '';
  try {
    const identity = await verifyIdentity(header.startsWith('Bearer ') ? header.slice(7).trim() : '');
    const user = resolveIdentity(store, identity, {create:true});
    return res.json({user:serializeUser(user)});
  } catch (error) { return res.status(error.status || 503).json({detail:error.status ? error.message : 'No se pudo vincular la cuenta.'}); }
});
app.use(['/api/v1/auth/login','/api/v1/auth/register','/api/v1/auth/refresh'], (_req,res,next) => {
  if (AUTH_CONFIG.mode === 'supabase') return res.status(409).json({detail:'Esta instalación utiliza Supabase Auth. Actualiza la página para iniciar sesión.'});
  return next();
});

// =========================================================================
// AUTENTICACIÓN (/api/v1/auth/*)
// =========================================================================

app.post('/api/v1/auth/register', async (req, res, next) => {
  try {
  const ipKey = `register:${getClientIp(req)}`;
  const wait = registerRateLimiter.retryAfter(ipKey);
  if (wait) {
    res.setHeader('Retry-After', String(wait));
    return res.status(429).json({ detail: `Demasiados intentos. Intente nuevamente en ${wait} segundos.` });
  }
  registerRateLimiter.hit(ipKey);

  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const nombre = String(req.body?.nombre || '').replace(/[<>]/g, '').trim();

  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return res.status(422).json({ detail: 'Formato de correo electrónico inválido.' });
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return res.status(422).json({ detail: 'La contraseña debe tener al menos 8 caracteres y combinar letras y números.' });
  }
  if (nombre.length < 2) {
    return res.status(422).json({ detail: 'El nombre debe tener al menos 2 caracteres válidos.' });
  }
  if (store.users.some((u) => u.email === email)) {
    return res.status(400).json({ detail: 'El correo electrónico ya se encuentra registrado.' });
  }

  const now = new Date().toISOString();
  const newUser = {
    id: store.nextUserId(),
    email,
    password_hash: await bcrypt.hash(password, 10),
    nombre,
    rol: 'user',
    activo: true,
    creado_en: now,
  };
  store.users.push(newUser);
  const accessToken = issueTokens(newUser, res);

  return res.status(201).json({
    access_token: accessToken,
    token_type: 'bearer',
    user: serializeUser(newUser),
  });
  } catch (error) { next(error); }
});

app.post('/api/v1/auth/login', async (req, res, next) => {
  try {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const ip = getClientIp(req);
  const ipKey = `login-ip:${ip}`;
  const pairKey = `login:${ip}:${email}`;

  const wait = loginRateLimiter.retryAfter(pairKey) || loginIpRateLimiter.retryAfter(ipKey);
  if (wait) {
    res.setHeader('Retry-After', String(wait));
    return res.status(429).json({ detail: `Demasiados intentos. Intente nuevamente en ${wait} segundos.` });
  }

  const user = store.users.find((u) => u.email === email);
  const valid = user && typeof user.password_hash === 'string'
    ? await bcrypt.compare(password, user.password_hash)
    : (await bcrypt.compare(password, DUMMY_HASH), false);

  if (!valid) {
    loginRateLimiter.hit(pairKey);
    loginIpRateLimiter.hit(ipKey);
    return res.status(401).json({ detail: 'Correo electrónico o contraseña incorrectos.' });
  }
  if (!user.activo) {
    return res.status(403).json({ detail: 'La cuenta se encuentra desactivada. Contacte al administrador.' });
  }

  loginRateLimiter.reset(pairKey);
  const accessToken = issueTokens(user, res);
  return res.json({
    access_token: accessToken,
    token_type: 'bearer',
    user: serializeUser(user),
  });
  } catch (error) { next(error); }
});

app.post('/api/v1/auth/refresh', verifyCookieCsrf, (req, res) => {
  const rawToken =
    req.cookies?.[REFRESH_COOKIE_NAME] ||
    req.body?.refresh_token ||
    req.headers['x-refresh-token'];

  if (!rawToken) {
    if (req.query.silent === '1') {
      return res.json({ authenticated: false, access_token: null, user: null });
    }
    return res.status(401).json({ detail: 'No se proporcionó un token de renovación (refresh token).' });
  }

  try {
    const decoded = jwt.verify(rawToken, JWT_SECRET);
    if (decoded.type !== 'refresh') {
      return res.status(401).json({ detail: 'Token de renovación inválido.' });
    }
    const user = store.users.find((u) => u.id === Number(decoded.sub));
    if (!user || !user.activo) {
      return res.status(401).json({ detail: 'Usuario no válido o desactivado.' });
    }
    const newAccessToken = issueTokens(user, res);
    return res.json({
      access_token: newAccessToken,
      token_type: 'bearer',
      user: serializeUser(user),
    });
  } catch {
    return res.status(401).json({ detail: 'Token de renovación inválido o expirado.' });
  }
});

app.post('/api/v1/auth/logout', verifyCookieCsrf, (req, res) => {
  const clearOpts = {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    partitioned: true,
  };
  res.clearCookie(REFRESH_COOKIE_NAME, { ...clearOpts, path: REFRESH_COOKIE_PATH });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...clearOpts, path: '/' });
  return res.json({ message: 'Sesión cerrada correctamente.' });
});

app.get('/api/v1/auth/me', requireAuth, (req, res) => {
  return res.json(serializeUser(req.user));
});

// =========================================================================
// LICITACIONES Y EXPORTACIÓN (/api/licitaciones*)
// =========================================================================

app.get('/api/licitaciones/export', (req, res) => {
  const fmt = String(req.query.format || 'csv').trim().toLowerCase();
  if (!['csv', 'xlsx'].includes(fmt)) {
    return res.status(400).json({ detail: "Formato no soportado. Use 'csv' o 'xlsx'." });
  }
  const rows = filterAndSortTenders(store.tenders, { ...req.query, limit: req.query.limit || 10000 });
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);

  if (fmt === 'csv') {
    const buf = generateCsvBuffer(rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="licitaciones_${ts}.csv"`);
    return res.send(buf);
  }

  const buf = generateXlsxBuffer(rows);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="licitaciones_${ts}.xlsx"`);
  return res.send(buf);
});

app.get('/api/licitaciones', (req, res) => {
  const params = {
    ...req.query,
    vigentes: req.query.vigentes,
  };
  const now=new Date();
  const results = filterAndSortTenders(store.tenders, params,{now});
  if(req.query.include_summary==='true') {
    const rows=filterAndSortTenders(store.tenders,params,{paginate:false,now});
    return res.json({convocatorias:results,summary:summaryFor(rows,now)});
  }
  return res.json(results);
});

function summaryFor(rows,now=new Date()) {
  const progress=store.collector?.progress;
  return {...computeMetricsSummary(rows,now),coverage:{indexed_records:store.tenders.length,matching_records:rows.length,api_read_at:now.toISOString(),cycle:progress?{start:progress.startDate,end:progress.endDate,complete:progress.complete}:null},diagnostics:{
    total_guardados:store.tenders.length,
    plazos:closingSummary(store.tenders,now),
    ti_identificados:store.tenders.filter(t=>t.classification_ti==='TI').length,
    menores_confirmados:store.tenders.filter(t=>t.is_minor_contract).length,
    montos_bajo_8_uit:store.tenders.filter(t=>t.is_below_8_uit===true).length,
  }};
}

app.get('/api/licitaciones/:ocid', (req, res) => {
  const tender = store.tenders.find((t) => t.ocid === req.params.ocid || t.id === req.params.ocid);
  if (!tender) {
    return res.status(404).json({ detail: 'Licitación no encontrada' });
  }
  return res.json(tender);
});

// =========================================================================
// BÚSQUEDA, RUBROS Y MÉTRICAS (/api/v1/*)
// =========================================================================

app.get('/api/v1/search/suggest', (req, res) => {
  const q = String(req.query.q || '');
  return res.json(computeSearchSuggestions(store.tenders, q, 8));
});

app.get('/api/v1/rubros', (req, res) => {
  const counts = {};
  for (const t of store.tenders) {
    if (t.rubro) counts[t.rubro] = (counts[t.rubro] || 0) + 1;
  }
  return res.json(
    RUBROS_VALIDOS.map((rubro) => ({
      id: rubro,
      label: rubro,
      total: counts[rubro] || 0,
    })),
  );
});

app.get('/api/v1/metrics/monthly', (req, res) => {
  const meses = Math.min(60, Math.max(1, Number(req.query.meses || 12)));
  const groupBy = req.query.group_by === 'rubro' ? 'rubro' : 'tipo';
  const rows=filterAndSortTenders(store.tenders,req.query,{paginate:false});
  return res.json(computeMonthlyMetrics(rows, meses, groupBy));
});

app.get('/api/v1/metrics/summary', (req, res) => {
  const rows=filterAndSortTenders(store.tenders,req.query,{paginate:false});
  return res.json(summaryFor(rows));
});

// =========================================================================
// FILTROS GUARDADOS Y ALERTAS (/api/v1/me/*)
// =========================================================================

app.get('/api/v1/me/filters', requireAuth, (req, res) => {
  const list = store.savedFilters
    .filter((f) => f.user_id === req.user.id)
    .sort((a, b) => String(b.creado_en).localeCompare(String(a.creado_en)))
    .map((sf) => {
      const coincidencias = filterAndSortTenders(store.tenders, { ...(sf.filtros || {}), limit: 5000 }).length;
      const totalAlertas = store.alertLogs.filter((l) => l.saved_filter_id === sf.id).length;
      return {
        id: sf.id,
        nombre: sf.nombre,
        filtros: sf.filtros || {},
        alertas_activas: sf.alertas_activas,
        frecuencia: sf.frecuencia,
        creado_en: sf.creado_en,
        actualizado_en: sf.actualizado_en,
        coincidencias_actuales: coincidencias,
        total_alertas_enviadas: totalAlertas,
      };
    });
  return res.json(list);
});

app.post('/api/v1/me/filters', requireAuth, (req, res) => {
  const nombre = String(req.body?.nombre || '').trim();
  if (nombre.length < 2) {
    return res.status(400).json({ detail: 'El nombre del filtro debe tener al menos 2 caracteres.' });
  }
  const filtros = req.body?.filtros && typeof req.body.filtros === 'object' ? req.body.filtros : {};
  const frecuencia = ['inmediata', 'diaria'].includes(req.body?.frecuencia) ? req.body.frecuencia : 'inmediata';
  const now = new Date().toISOString();
  const created = {
    id: store.nextFilterId(),
    user_id: req.user.id,
    nombre,
    filtros,
    alertas_activas: req.body?.alertas_activas !== false,
    frecuencia,
    creado_en: now,
    actualizado_en: now,
  };
  store.savedFilters.push(created);
  const coincidencias = filterAndSortTenders(store.tenders, { ...filtros, limit: 5000 }).length;
  return res.status(201).json({
    ...created,
    coincidencias_actuales: coincidencias,
    total_alertas_enviadas: 0,
  });
});

app.put('/api/v1/me/filters/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const sf = store.savedFilters.find((f) => f.id === id && f.user_id === req.user.id);
  if (!sf) {
    return res.status(404).json({ detail: 'Filtro no encontrado o sin permisos.' });
  }
  if (req.body?.nombre !== undefined) sf.nombre = String(req.body.nombre).trim();
  if (req.body?.filtros !== undefined) sf.filtros = req.body.filtros;
  if (req.body?.alertas_activas !== undefined) sf.alertas_activas = Boolean(req.body.alertas_activas);
  if (['inmediata', 'diaria'].includes(req.body?.frecuencia)) sf.frecuencia = req.body.frecuencia;
  sf.actualizado_en = new Date().toISOString();

  const coincidencias = filterAndSortTenders(store.tenders, { ...(sf.filtros || {}), limit: 5000 }).length;
  return res.json({
    ...sf,
    coincidencias_actuales: coincidencias,
    total_alertas_enviadas: store.alertLogs.filter((l) => l.saved_filter_id === sf.id).length,
  });
});

app.delete('/api/v1/me/filters/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const idx = store.savedFilters.findIndex((f) => f.id === id && f.user_id === req.user.id);
  if (idx === -1) {
    return res.status(404).json({ detail: 'Filtro no encontrado o sin permisos.' });
  }
  const [removed] = store.savedFilters.splice(idx, 1);
  return res.json({ message: `Filtro '${removed.nombre}' eliminado correctamente.` });
});

app.get('/api/v1/me/alerts/history', requireAuth, (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const items = store.alertLogs
    .filter((l) => l.user_id === req.user.id)
    .slice(0, limit);
  return res.json(items);
});

app.post('/api/v1/me/alerts/test', requireAuth, (req, res) => {
  return res.json({
    status: 'ok',
    message: `Alerta de prueba simulada para ${req.user.email}`,
    sent_to: req.user.email,
  });
});

// =========================================================================
// CONFIGURACIÓN, CRON Y ETL (/api/v1/settings/*, /api/v1/cron/*, /api/v1/etl/*)
// =========================================================================

app.get('/api/v1/etl/collector/status',requireAdmin,(req,res)=> {
  const last=store.cronHistory.find(item=>item.origen==='WINDOWS_COLLECTOR');
  res.setHeader('Cache-Control','no-store');
  return res.json({...collectorView(store.collector||defaultCollector()),
    last_client_version:last?.collector_version|| (last?1:null),last_upload:last||null});
});
app.post('/api/v1/settings/collector',requireAdmin,(req,res)=> {
  try {
    const updated=updateCollectorConfig(store,req.body);
    return res.json({status:'success',...collectorView(updated)});
  }catch(error){return res.status(error.status||422).json({detail:error.message});}
});

app.get('/api/v1/settings/tipos', (req, res) => {
  return res.json({
    tipos_activos: store.tiposActivos,
    opciones_disponibles: [
      { id: 'Servicios', label: 'Servicios (y Consultorías)', descripcion: 'Servicios generales, asesorías, consultorías de obras' },
      { id: 'Bienes', label: 'Bienes', descripcion: 'Suministros, materiales, equipamiento, insumos' },
      { id: 'Obras', label: 'Obras', descripcion: 'Construcción, mantenimiento, infraestructura pública' },
    ],
  });
});

app.post('/api/v1/settings/tipos', requireAdmin, (req, res) => {
  const incoming = Array.isArray(req.body?.tipos_activos) ? req.body.tipos_activos : [];
  const valid = incoming.filter((t) => ['Servicios', 'Bienes', 'Obras'].includes(t));
  store.tiposActivos = valid.length > 0 ? valid : ['Servicios'];
  return res.json({
    status: 'success',
    message: 'Configuración de tipos actualizada correctamente.',
    tipos_activos: store.tiposActivos,
  });
});

app.get('/api/v1/cron/status', (req, res) => {
  return res.json({
    status: 'ok',
    scheduler_activo: false,
    horarios_programados: [
      '08:00, 10:00, 12:00, 14:00, 16:00, 18:00 (Lun-Sáb)',
      '02:00 AM (Consolidación diaria)',
    ],
    tipos_activos: store.tiposActivos,
    ultima_ejecucion: store.cronHistory[0] || null,
    memoria_status: store.ultimoEstadoEtl,
  });
});

app.get('/api/v1/cron/history', requireAdmin, (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 15)));
  return res.json(store.cronHistory.slice(0, limit));
});

app.get('/api/v1/etl/config-options', requireAdmin, (req, res) => {
  const hoy = new Date();
  const fmt = (d) => d.toISOString().slice(0, 10);
  const minus = (days) => {
    const d = new Date(hoy);
    d.setDate(d.getDate() - days);
    return fmt(d);
  };
  return res.json({
    objetos_contratacion: [
      { id: 'Servicios', label: 'Servicios (y Consultorías)' },
      { id: 'Bienes', label: 'Bienes' },
      { id: 'Obras', label: 'Obras' },
      { id: 'Todos', label: 'Todos los Objetos' },
    ],
    estados_disponibles: [
      { id: 'Vigente', label: 'Vigente (Convocado / En Proceso)' },
      { id: 'Todos', label: 'Todos los Estados' },
    ],
    fecha_defecto_hoy: fmt(hoy),
    rangos_hacia_atras: [
      { label: 'Solo hoy', dias: 0, fecha_desde: fmt(hoy), fecha_hasta: fmt(hoy) },
      { label: 'Últimos 7 días', dias: 7, fecha_desde: minus(7), fecha_hasta: fmt(hoy) },
      { label: 'Últimos 15 días', dias: 15, fecha_desde: minus(15), fecha_hasta: fmt(hoy) },
      { label: 'Últimos 30 días', dias: 30, fecha_desde: minus(30), fecha_hasta: fmt(hoy) },
    ],
  });
});

app.get('/api/v1/etl/status', requireAdmin, (req, res) => {
  return res.json(store.ultimoEstadoEtl);
});

app.post('/api/v1/etl/recalculate-scoring', requireAdmin, (req, res) => {
  const resultado = store.recalculateAllScores();
  return res.json({
    status: 'success',
    message: 'Recálculo retroactivo de scoring SOAPERU completado exitosamente.',
    resultado,
  });
});

// =========================================================================
// ADMINISTRACIÓN DE PLATAFORMA Y USUARIOS (/api/v1/admin/*)
// =========================================================================

app.get('/api/v1/admin/overview', requireAdmin, (req, res) => {
  return res.json(computeAdminOverview(store));
});

app.get('/api/v1/admin/users', requireAdmin, (req, res) => {
  const list = store.users.map((u) => ({
    ...serializeUser(u),
    filtros_guardados: store.savedFilters.filter((f) => f.user_id === u.id).length,
  }));
  return res.json(list);
});

app.patch('/api/v1/admin/users/:id', requireAdmin, (req, res) => {
  const result = updateAdminUser(store.users, req.user.id, req.params.id, req.body);
  if (!result.ok) {
    return res.status(result.status).json({ detail: result.detail });
  }
  return res.json({
    status: 'success',
    user: {
      ...serializeUser(result.user),
      filtros_guardados: store.savedFilters.filter((f) => f.user_id === result.user.id).length,
    },
  });
});

// =========================================================================
// ARCHIVOS ESTÁTICOS DEL FRONTEND (React + Vite) + SPA FALLBACK
// =========================================================================

const distDir = path.join(__dirname, 'frontend', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {extensions:['html']}));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ detail: 'Endpoint no encontrado' });
    }
    return res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('*', (req, res) => {
    res.status(503).send('Frontend build no encontrado. Ejecute npm run build.');
  });
}

app.use((error,req,res,next) => {
  if(error.type==='entity.too.large')return res.status(413).json({detail:'El archivo supera el límite de 2 MiB.'});
  if(error.type==='entity.parse.failed')return res.status(400).json({detail:'El contenido JSON no es válido.'});
  if (res.headersSent) return next(error);
  res.status(500).json({detail:'No se pudo completar la operación.'});
});

const server = app.listen(PORT, HOST, () => {
  console.log(`[LicitLens] Server running at http://${HOST}:${PORT}`);
});

process.on('SIGTERM', () => { server.close(async () => { if (pool) await pool.end(); process.exit(0); }); });
