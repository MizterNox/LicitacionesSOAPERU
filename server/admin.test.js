import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, computeAdminOverview, updateAdminUser } from './store.js';

test('computeAdminOverview returns consistent user and tender metrics', () => {
  const store = createStore();
  const overview = computeAdminOverview(store);

  assert.equal(overview.usuarios_totales, store.users.length);
  assert.equal(overview.administradores, 2);
  assert.equal(overview.usuarios_activos, 3);
  assert.equal(overview.total_convocatorias, store.tenders.length);
  assert.ok(overview.menores_cuantia > 0);
  assert.ok(Array.isArray(overview.tipos_activos));
});

test('updateAdminUser allows promoting/demoting and toggling active status on other users', () => {
  const store = createStore();
  const promote = updateAdminUser(store.users, 1, 3, { rol: 'admin' });
  assert.equal(promote.ok, true);
  assert.equal(promote.user.rol, 'admin');

  const deactivate = updateAdminUser(store.users, 1, 3, { activo: false });
  assert.equal(deactivate.ok, true);
  assert.equal(deactivate.user.activo, false);
});

test('updateAdminUser blocks self-demotion and self-deactivation', () => {
  const store = createStore();
  const selfDemote = updateAdminUser(store.users, 1, 1, { rol: 'user' });
  assert.equal(selfDemote.ok, false);
  assert.equal(selfDemote.status, 400);

  const selfDeactivate = updateAdminUser(store.users, 1, 1, { activo: false });
  assert.equal(selfDeactivate.ok, false);
  assert.equal(selfDeactivate.status, 400);
});

test('updateAdminUser rejects invalid roles and unknown users', () => {
  const store = createStore();
  const badRole = updateAdminUser(store.users, 1, 3, { rol: 'superroot' });
  assert.equal(badRole.ok, false);
  assert.equal(badRole.status, 422);

  const missing = updateAdminUser(store.users, 1, 9999, { activo: false });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 404);
});
