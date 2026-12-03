import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/http/app.js';
import { createRouter } from '../src/http/router.js';

test('router matches method, path parameters, and rejects non-matches', async () => {
  const router = createRouter();
  router.add('GET', '/api/events/:eventId', ({ params }) => ({ status: 200, body: params }));
  const found = await router.dispatch({ method: 'GET', url: '/api/events/abc' });
  assert.deepEqual(found, { status: 200, body: { eventId: 'abc' } });
  assert.equal(await router.dispatch({ method: 'POST', url: '/api/events/abc' }), null);
  assert.equal(await router.dispatch({ method: 'GET', url: '/api/events' }), null);
});

test('HTTP server responds to a real GET /health request', async (t) => {
  const server = createApp();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('API 404 and malformed JSON use the shared JSON error shape', async (t) => {
  const server = createApp();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const missing = await fetch(`${base}/api/missing`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: { code: 'NOT_FOUND', message: 'API route was not found' } });
  const malformed = await fetch(`${base}/api/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: { code: 'BAD_JSON', message: 'Request body must contain valid JSON' } });
});

test('static server serves public files and rejects traversal', async (t) => {
  const server = createApp();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Event Ticketing/);
  const traversal = await fetch(`${base}/%2e%2e/package.json`);
  assert.notEqual(traversal.status, 200);
});
