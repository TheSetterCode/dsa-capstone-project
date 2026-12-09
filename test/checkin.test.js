import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { openDatabase } from '../src/db/connection.js';
import { createApiServer } from '../src/http/app.js';
import { createTicketCode, admitTicket } from '../src/services/checkinService.js';
import { signToken } from '../src/lib/token.js';

const jwtSecret = 'test-login-secret-that-is-long-enough-123456';
const ticketSecret = 'test-ticket-secret-that-is-different-123456';
process.env.JWT_SECRET = jwtSecret;

async function fixture(status = 'PAID') {
  const repository = createMemoryRepository();
  await repository.createUser({ id: 'attendee-1', name: 'A', email: 'buyer@example.test', role: 'attendee', createdAt: '2026-01-01T00:00:00.000Z' });
  await repository.createEvent({ id: 'event-1', title: 'Concert', city: 'Lagos', venue: 'Hall', date: '2027-01-01', status: 'PUBLISHED' });
  await repository.createTier({ id: 'tier-1', eventId: 'event-1', name: 'A', priceCents: 1000, capacity: 2, sold: 1 });
  await repository.createBooking({ id: 'book-1', reference: 'SAFE-1234', userId: 'attendee-1', eventId: 'event-1', tierId: 'tier-1', attendeeName: 'A', quantity: 1, totalCents: 1000, status, createdAt: '2026-01-01T00:00:00.000Z', paidAt: '2026-01-01T00:00:00.000Z' });
  return repository;
}

test('ticket code rejects edits and has only reference and issuedAt payload data', async () => {
  const repository = await fixture();
  const code = await createTicketCode(repository, 'SAFE-1234', 'attendee-1', { secret: ticketSecret, issuedAt: 123 });
  const payload = JSON.parse(Buffer.from(code.split('.')[0], 'base64url').toString());
  assert.deepEqual(payload, { reference: 'SAFE-1234', issuedAt: 123 });
  await assert.rejects(admitTicket(repository, { code: `${code.slice(0, -1)}x`, eventId: 'event-1', role: 'staff' }, { secret: ticketSecret }), { code: 'INVALID' });
});

test('cancelled and refunded booking codes are rejected', async () => {
  for (const status of ['CANCELLED', 'REFUNDED']) {
    const repository = await fixture();
    const code = await createTicketCode(repository, 'SAFE-1234', 'attendee-1', { secret: ticketSecret });
    const booking = await repository.getBookingByReference('SAFE-1234');
    booking.status = status;
    await repository.updateBooking(booking);
    await assert.rejects(admitTicket(repository, { code, eventId: 'event-1', role: 'staff' }, { secret: ticketSecret }), { code: 'INVALID' });
  }
});

test('two simultaneous check-ins admit exactly one; duplicate reports first-use time', async () => {
  const database = openDatabase(':memory:');
  const repository = createSQLiteRepository(database);
  await repository.createEvent({ id: 'event-1', organizerUserId: 'organizer-1', title: 'Concert', city: 'Lagos', venue: 'Hall', date: '2027-01-01', status: 'PUBLISHED', createdAt: '2026-01-01T00:00:00.000Z' });
  await repository.createTier({ id: 'tier-1', eventId: 'event-1', name: 'A', priceCents: 1000, capacity: 2, sold: 1 });
  await repository.createBooking({ id: 'book-1', reference: 'SAFE-1234', userId: 'attendee-1', eventId: 'event-1', tierId: 'tier-1', attendeeName: 'A', quantity: 1, totalCents: 1000, status: 'PAID', createdAt: '2026-01-01T00:00:00.000Z', paidAt: '2026-01-01T00:00:00.000Z' });
  const code = await createTicketCode(repository, 'SAFE-1234', 'attendee-1', { secret: ticketSecret });
  const outcomes = await Promise.allSettled([
    admitTicket(repository, { code, eventId: 'event-1', role: 'staff' }, { secret: ticketSecret, now: new Date('2026-12-09T10:00:00.000Z') }),
    admitTicket(repository, { code, eventId: 'event-1', role: 'staff' }, { secret: ticketSecret, now: new Date('2026-12-09T10:00:01.000Z') }),
  ]);
  assert.equal(outcomes.filter((item) => item.status === 'fulfilled').length, 1);
  const denied = outcomes.find((item) => item.status === 'rejected');
  assert.equal(denied.reason.code, 'DUPLICATE_SCAN');
  assert.match(denied.reason.message, /2026-12-09T10:00:0[01].000Z/);
  assert.equal((await repository.getBookingByReference('SAFE-1234')).status, 'CHECKED_IN');
  database.close();
});

test('attendee role is rejected by the actual check-in route', async (t) => {
  const repository = await fixture();
  const user = { id: 'attendee-1', email: 'buyer@example.test', role: 'attendee' };
  const server = createApiServer({ repository, ticketTokenSecret: ticketSecret });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const token = signToken(user, { secret: jwtSecret });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/checkin`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ eventId: 'event-1', code: 'bad' }),
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'FORBIDDEN');
});
