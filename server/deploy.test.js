import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAllowedOrigins,
  isOriginAllowed,
  validateCsrfOrigin,
  resolveJwtSecret,
  shouldSeedDemoUsers,
  buildRefreshCookieOptions,
} from './deployConfig.js';

test('parseAllowedOrigins normalizes comma-separated origins and strips bare wildcards', () => {
  const list = parseAllowedOrigins(
    ' https://app.licitlens.pe/ , *, https://*.licitlens.pages.dev/ , invalid-url, https://app.licitlens.pe ',
  );
  assert.deepEqual(list, ['https://app.licitlens.pe', 'https://*.licitlens.pages.dev']);
});

test('isOriginAllowed matches exact origins and Cloudflare Pages preview subdomains safely', () => {
  const allowed = parseAllowedOrigins(
    'https://app.licitlens.pe,https://licitlens.pages.dev,https://*.licitlens.pages.dev',
  );
  assert.equal(isOriginAllowed('https://app.licitlens.pe', allowed), true);
  assert.equal(isOriginAllowed('https://licitlens.pages.dev', allowed), true);
  assert.equal(isOriginAllowed('https://abc123.licitlens.pages.dev', allowed), true);
  assert.equal(isOriginAllowed('http://abc123.licitlens.pages.dev', allowed), false);
  assert.equal(isOriginAllowed('https://evil-licitlens.pages.dev', allowed), false);
  assert.equal(isOriginAllowed('https://attacker.com', allowed), false);
});

test('validateCsrfOrigin allows whitelisted Cloudflare origins and rejects foreign ones', () => {
  const allowed = ['https://app.licitlens.pe'];
  assert.equal(
    validateCsrfOrigin({ origin: 'https://app.licitlens.pe', host: 'api.licitlens.pe' }, allowed).ok,
    true,
  );
  assert.equal(
    validateCsrfOrigin({ origin: 'https://evil.example', host: 'api.licitlens.pe' }, allowed).ok,
    false,
  );
  assert.equal(
    validateCsrfOrigin({ origin: 'https://api.licitlens.pe', host: 'api.licitlens.pe' }, []).ok,
    true,
  );
  assert.equal(
    validateCsrfOrigin({ 'x-requested-with': 'XMLHttpRequest', origin: 'https://other.dev' }, []).ok,
    true,
  );
});

test('resolveJwtSecret enforces strong secret in production and allows fallback in dev', () => {
  assert.throws(
    () => resolveJwtSecret({ NODE_ENV: 'production', JWT_SECRET_KEY: 'short' }),
    /obligatorio en producción/,
  );
  const strong = 'a'.repeat(40);
  assert.equal(resolveJwtSecret({ NODE_ENV: 'production', JWT_SECRET_KEY: strong }), strong);
  const devSecret = resolveJwtSecret({ NODE_ENV: 'development' });
  assert.ok(devSecret.length >= 32);
});

test('shouldSeedDemoUsers disables demo accounts in production by default', () => {
  assert.equal(shouldSeedDemoUsers({ NODE_ENV: 'development' }), true);
  assert.equal(shouldSeedDemoUsers({ NODE_ENV: 'production' }), false);
  assert.equal(shouldSeedDemoUsers({ NODE_ENV: 'production', SEED_DEMO_USERS: 'true' }), true);
  assert.equal(shouldSeedDemoUsers({ NODE_ENV: 'development', SEED_DEMO_USERS: 'false' }), false);
});

test('buildRefreshCookieOptions supports cross-origin partitioned cookies and shared root domain', () => {
  const defaultOpts = buildRefreshCookieOptions({});
  assert.equal(defaultOpts.httpOnly, true);
  assert.equal(defaultOpts.secure, true);
  assert.equal(defaultOpts.sameSite, 'none');
  assert.equal(defaultOpts.partitioned, true);
  assert.equal(defaultOpts.domain, undefined);

  const sharedDomainOpts = buildRefreshCookieOptions({
    COOKIE_DOMAIN: '.licitlens.pe',
    COOKIE_SAME_SITE: 'lax',
  });
  assert.equal(sharedDomainOpts.domain, '.licitlens.pe');
  assert.equal(sharedDomainOpts.sameSite, 'lax');
  assert.equal(sharedDomainOpts.partitioned, undefined);
});
