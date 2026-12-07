import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApiServer } from '../src/http/app.js';

async function startServer(t) {
  const server = createApiServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

async function jsonRequest(base, path, { method = 'GET', userId, body } = {}) {
  const headers = {};
  if (userId) headers['x-user-id'] = userId;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { response, data: await response.json() };
}

test('API supports create, add tier, publish, search, book, decline, retry payment and ownership', async (t) => {
  const base = await startServer(t);

  const created = await jsonRequest(base, '/api/events', {
    method: 'POST', userId: 'organizer-1',
    body: { title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Main Hall', date: '2026-12-12T17:00:00.000Z' },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.status, 'DRAFT');

  const addedTier = await jsonRequest(base, `/api/events/${created.data.id}/tiers`, {
    method: 'POST', userId: 'organizer-1', body: { name: 'General', priceCents: 500000, capacity: 3 },
  });
  assert.equal(addedTier.response.status, 201);

  const published = await jsonRequest(base, `/api/events/${created.data.id}/publish`, { method: 'POST', userId: 'organizer-1' });
  assert.equal(published.response.status, 200);
  assert.equal(published.data.status, 'PUBLISHED');

  const search = await jsonRequest(base, '/api/events?q=TECH&city=lagos&sortBy=price');
  assert.equal(search.response.status, 200);
  assert.equal(search.data.events.length, 1);

  const booked = await jsonRequest(base, '/api/bookings', {
    method: 'POST', userId: 'attendee-1', body: { tierId: addedTier.data.id, quantity: 2 },
  });
  assert.equal(booked.response.status, 201);
  assert.equal(booked.data.status, 'PENDING');

  const wrongOwner = await jsonRequest(base, `/api/bookings/${booked.data.reference}/pay`, {
    method: 'POST', userId: 'attendee-2', body: { decline: false },
  });
  assert.equal(wrongOwner.response.status, 403);
  assert.equal(wrongOwner.data.error.code, 'FORBIDDEN');

  const declined = await jsonRequest(base, `/api/bookings/${booked.data.reference}/pay`, {
    method: 'POST', userId: 'attendee-1', body: { decline: true },
  });
  assert.equal(declined.response.status, 402);
  assert.equal(declined.data.error.code, 'PAYMENT_DECLINED');

  const paid = await jsonRequest(base, `/api/bookings/${booked.data.reference}/pay`, {
    method: 'POST', userId: 'attendee-1', body: { decline: false },
  });
  assert.equal(paid.response.status, 200);
  assert.equal(paid.data.status, 'PAID');

  const paidAgain = await jsonRequest(base, `/api/bookings/${booked.data.reference}/pay`, {
    method: 'POST', userId: 'attendee-1', body: { decline: false },
  });
  assert.equal(paidAgain.response.status, 409);
  assert.equal(paidAgain.data.error.code, 'INVALID_TRANSITION');
});

test('API cancels an unpaid booking and releases its seats', async (t) => {
  const base = await startServer(t);
  const event = await jsonRequest(base, '/api/events', {
    method: 'POST', userId: 'organizer-1',
    body: { title: 'Jazz Night', city: 'Abuja', venue: 'Jazz Room', date: '2026-12-12' },
  });
  const tier = await jsonRequest(base, `/api/events/${event.data.id}/tiers`, {
    method: 'POST', userId: 'organizer-1', body: { name: 'Entry', priceCents: 2500, capacity: 2 },
  });
  await jsonRequest(base, `/api/events/${event.data.id}/publish`, { method: 'POST', userId: 'organizer-1' });
  const booking = await jsonRequest(base, '/api/bookings', {
    method: 'POST', userId: 'attendee-1', body: { tierId: tier.data.id, quantity: 1 },
  });
  const cancelled = await jsonRequest(base, `/api/bookings/${booking.data.reference}/cancel`, {
    method: 'POST', userId: 'attendee-1',
  });
  assert.equal(cancelled.response.status, 200);
  assert.equal(cancelled.data.status, 'CANCELLED');
  const events = await jsonRequest(base, '/api/events?city=Abuja');
  assert.equal(events.data.events[0].availableTickets, 2);
});

test('API errors keep a consistent shape and bad JSON returns 400', async (t) => {
  const base = await startServer(t);
  const missing = await jsonRequest(base, '/api/not-found');
  assert.equal(missing.response.status, 404);
  assert.deepEqual(Object.keys(missing.data.error).sort(), ['code', 'message']);
  const malformed = await fetch(`${base}/api/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  const error = await malformed.json();
  assert.equal(malformed.status, 400);
  assert.deepEqual(Object.keys(error.error).sort(), ['code', 'message']);
});
