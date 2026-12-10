import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeServer } from '../server.js';

const server = makeServer();
let base;
before(async () => { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { await new Promise(resolve => server.close(resolve)); });
const request = (path, method = 'GET', body) => fetch(base + path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const route = { method: 'GET', path: '/users', status: 200, body: [{ id: 1 }], delay: 0 };

test('health and CORS', async () => {
  const res = await request('/health'); assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true });
  assert.equal(res.headers.get('access-control-allow-origin'), '*'); assert.equal((await request('/api/routes', 'OPTIONS')).status, 204);
});
test('create, list, execute, update and delete', async () => {
  const created = await request('/api/routes', 'POST', route); assert.equal(created.status, 201);
  const item = await created.json(); assert.ok(item.id);
  assert.deepEqual(await (await request('/api/routes')).json(), [item]);
  assert.deepEqual(await (await request(`/api/routes/${item.id}`)).json(), item);
  const mock = await request('/mock/users?limit=1'); assert.equal(mock.status, 200); assert.deepEqual(await mock.json(), route.body);
  const updated = { ...route, method: 'POST', status: 422, body: { error: 'test' } };
  assert.equal((await request(`/api/routes/${item.id}`, 'PUT', updated)).status, 200);
  assert.equal((await request('/mock/users')).status, 404);
  const result = await request('/mock/users', 'POST'); assert.equal(result.status, 422); assert.deepEqual(await result.json(), updated.body);
  assert.equal((await request(`/api/routes/${item.id}`, 'DELETE')).status, 204);
  assert.equal((await request(`/api/routes/${item.id}`)).status, 404); assert.equal((await request('/mock/users', 'POST')).status, 404);
});
test('invalid configurations and malformed JSON', async () => {
  for (const patch of [{ method: 'HEAD' }, { path: 'users' }, { status: 100 }, { status: 200.5 }, { delay: -1 }, { delay: 5001 }]) {
    assert.equal((await request('/api/routes', 'POST', { ...route, ...patch })).status, 400);
  }
  const { body, ...withoutBody } = route;
  assert.equal((await request('/api/routes', 'POST', withoutBody)).status, 400);
  assert.equal((await fetch(base + '/api/routes', { method: 'POST', body: '{' })).status, 400);
});
test('duplicates, same path with different methods and update conflict', async () => {
  const first = await (await request('/api/routes', 'POST', route)).json();
  assert.equal((await request('/api/routes', 'POST', route)).status, 409);
  const second = await request('/api/routes', 'POST', { ...route, method: 'POST' }); assert.equal(second.status, 201);
  const other = await second.json(); assert.equal((await request(`/api/routes/${other.id}`, 'PUT', route)).status, 409);
  await request(`/api/routes/${first.id}`, 'DELETE'); await request(`/api/routes/${other.id}`, 'DELETE');
});
test('delay and bodyless response', async () => {
  await request('/api/routes', 'POST', { ...route, path: '/slow', delay: 100, status: 204 });
  const start = performance.now(); const res = await request('/mock/slow');
  assert.equal(res.status, 204); assert.equal(await res.text(), ''); assert.ok(performance.now() - start >= 90);
});
test('unknown routes and oversized body', async () => {
  assert.equal((await request('/missing')).status, 404);
  assert.equal((await request('/api/routes', 'POST', { ...route, body: 'x'.repeat(66000) })).status, 413);
});
