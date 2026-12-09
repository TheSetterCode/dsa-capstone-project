import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApiServer } from '../src/http/app.js';
import { signToken } from '../src/lib/token.js';

process.env.JWT_SECRET ??= 'test-secret-with-at-least-32-characters-long';

async function startServer(t) {
  const server = createApiServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function request(base, path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { response, data: await response.json() };
}

async function signup(base, email, role = 'attendee') {
  const result = await request(base, '/api/auth/signup', { method: 'POST', body: { email, password: 'beginner-password-123', role, name: email.split('@')[0] } });
  assert.equal(result.response.status, 201, JSON.stringify(result.data));
  return result.data;
}

async function createPublishedEvent(base, organizerToken) {
  const created = await request(base, '/api/events', { method: 'POST', token: organizerToken, body: { title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Main Hall', date: '2026-12-12T17:00:00.000Z' } });
  assert.equal(created.response.status, 201);
  const added = await request(base, `/api/events/${created.data.id}/tiers`, { method: 'POST', token: organizerToken, body: { name: 'General', priceCents: 500000, capacity: 3 } });
  assert.equal(added.response.status, 201);
  const published = await request(base, `/api/events/${created.data.id}/publish`, { method: 'POST', token: organizerToken });
  assert.equal(published.response.status, 200);
  return { event: created.data, tier: added.data };
}

test('signup, login, and /me return safe user details and a usable token', async (t) => {
  const base = await startServer(t);
  const created = await signup(base, 'One@Example.com');
  assert.equal(created.user.email, 'one@example.com');
  assert.equal(created.user.role, 'attendee');
  assert.equal('passwordHash' in created.user, false);
  const loggedIn = await request(base, '/api/auth/login', { method: 'POST', body: { email: 'ONE@example.com', password: 'beginner-password-123' } });
  assert.equal(loggedIn.response.status, 200);
  const me = await request(base, '/api/auth/me', { token: loggedIn.data.token });
  assert.equal(me.response.status, 200);
  assert.equal(me.data.user.id, created.user.id);
});

test('invalid, expired, and missing bearer tokens are rejected', async (t) => {
  const base = await startServer(t);
  for (const token of [undefined, 'not.a.jwt', signToken({ id: 'gone', email: 'g@example.com', role: 'attendee' }, { expiresInSeconds: -1 })]) {
    const result = await request(base, '/api/auth/me', { token });
    assert.equal(result.response.status, 401);
    assert.equal(result.data.error.code, 'UNAUTHENTICATED');
  }
});

test('wrong roles are forbidden and public signup cannot create staff accounts', async (t) => {
  const base = await startServer(t);
  const attendee = await signup(base, 'attendee@example.com');
  const forbidden = await request(base, '/api/events', { method: 'POST', token: attendee.token, body: { title: 'No', city: 'Lagos', venue: 'Hall', date: '2026-12-12' } });
  assert.equal(forbidden.response.status, 403);
  assert.equal(forbidden.data.error.code, 'FORBIDDEN');
  const staff = await request(base, '/api/auth/signup', { method: 'POST', body: { email: 'staff@example.com', password: 'beginner-password-123', role: 'staff' } });
  assert.equal(staff.response.status, 400);
  assert.equal(staff.data.error.code, 'VALIDATION');
});

test('organizers can change only their own events; attendees cannot read another attendee booking', async (t) => {
  const base = await startServer(t);
  const organizer1 = await signup(base, 'organizer1@example.com', 'organizer');
  const organizer2 = await signup(base, 'organizer2@example.com', 'organizer');
  const attendee1 = await signup(base, 'attendee1@example.com');
  const attendee2 = await signup(base, 'attendee2@example.com');
  const { event, tier } = await createPublishedEvent(base, organizer1.token);
  const edit = await request(base, `/api/events/${event.id}/unpublish`, { method: 'POST', token: organizer2.token, body: {} });
  assert.equal(edit.response.status, 403);
  const booking = await request(base, '/api/bookings', { method: 'POST', token: attendee1.token, body: { tierId: tier.id, quantity: 1 } });
  assert.equal(booking.response.status, 201);
  const privateBooking = await request(base, `/api/bookings/${booking.data.reference}`, { token: attendee2.token });
  assert.equal(privateBooking.response.status, 404);
  assert.equal(privateBooking.data.error.code, 'NOT_FOUND');
});

test('payment decline leaves booking pending and the owner can retry successfully', async (t) => {
  const base = await startServer(t);
  const organizer = await signup(base, 'host@example.com', 'organizer');
  const attendee = await signup(base, 'buyer@example.com');
  const { tier } = await createPublishedEvent(base, organizer.token);
  const booking = await request(base, '/api/bookings', { method: 'POST', token: attendee.token, body: { tierId: tier.id, quantity: 2 } });
  const decline = await request(base, `/api/bookings/${booking.data.reference}/pay`, { method: 'POST', token: attendee.token, body: { paymentToken: 'tok_declined' } });
  assert.equal(decline.response.status, 402);
  assert.equal(decline.data.error.code, 'PAYMENT_DECLINED');
  const retry = await request(base, `/api/bookings/${booking.data.reference}/pay`, { method: 'POST', token: attendee.token, body: { paymentToken: 'tok_success' } });
  assert.equal(retry.response.status, 200);
  assert.equal(retry.data.status, 'PAID');
});

test('HTTP cancellation preview, waitlist offer, and acceptance keep the offered seat reserved', async (t) => {
  const base = await startServer(t);
  const organizer = await signup(base, 'build8-host@example.com', 'organizer');
  const firstAttendee = await signup(base, 'build8-first@example.com');
  const waitingAttendee = await signup(base, 'build8-waiter@example.com');
  const created = await request(base, '/api/events', { method: 'POST', token: organizer.token, body: {
    title: 'Build 8 Test', city: 'Lagos', venue: 'Test Hall', date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  } });
  const tier = await request(base, `/api/events/${created.data.id}/tiers`, { method: 'POST', token: organizer.token, body: { name: 'Two seats', priceCents: 1000, capacity: 2 } });
  await request(base, `/api/events/${created.data.id}/publish`, { method: 'POST', token: organizer.token });
  const booking = await request(base, '/api/bookings', { method: 'POST', token: firstAttendee.token, body: { tierId: tier.data.id, quantity: 1 } });

  const notSoldOut = await request(base, '/api/waitlist', { method: 'POST', token: waitingAttendee.token, body: { tierId: tier.data.id, quantity: 1 } });
  assert.equal(notSoldOut.response.status, 409);
  assert.equal(notSoldOut.data.error.code, 'NOT_SOLD_OUT');
  await request(base, '/api/bookings', { method: 'POST', token: firstAttendee.token, body: { tierId: tier.data.id, quantity: 1 } });

  const paid = await request(base, `/api/bookings/${booking.data.reference}/pay`, { method: 'POST', token: firstAttendee.token, body: { paymentToken: 'tok_success' } });
  assert.equal(paid.response.status, 200);
  const preview = await request(base, `/api/bookings/${booking.data.reference}/refund-preview`, { token: firstAttendee.token });
  assert.equal(preview.data.amountCents, 1000);
  const joined = await request(base, '/api/waitlist', { method: 'POST', token: waitingAttendee.token, body: { tierId: tier.data.id, quantity: 1 } });
  assert.equal(joined.response.status, 201);
  const cancelled = await request(base, `/api/bookings/${booking.data.reference}/cancel`, { method: 'POST', token: firstAttendee.token, body: {} });
  assert.equal(cancelled.response.status, 200);
  assert.equal(cancelled.data.status, 'REFUNDED');
  const offers = await request(base, '/api/waitlist/offers', { token: waitingAttendee.token });
  assert.equal(offers.data.offers[0].id, joined.data.id);
  const accepted = await request(base, `/api/waitlist/${joined.data.id}/accept`, { method: 'POST', token: waitingAttendee.token, body: {} });
  assert.equal(accepted.response.status, 201);
  assert.equal(accepted.data.status, 'PENDING');
  const events = await request(base, '/api/events');
  assert.equal(events.data.events[0].availableTickets, 0);
});

test('API errors have one shape and malformed JSON returns 400', async (t) => {
  const base = await startServer(t);
  const missing = await request(base, '/api/not-found');
  assert.equal(missing.response.status, 404);
  assert.deepEqual(Object.keys(missing.data.error).sort(), ['code', 'message']);
  const malformed = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  const data = await malformed.json();
  assert.equal(malformed.status, 400);
  assert.deepEqual(Object.keys(data.error).sort(), ['code', 'message']);
});
