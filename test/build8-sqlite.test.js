import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/connection.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { createEvent, addEventTier, publishEvent } from '../src/services/eventService.js';
import { createBooking, payForBooking, cancelPendingBooking } from '../src/services/bookingService.js';
import { joinWaitlist, acceptWaitlistOffer } from '../src/services/waitlistService.js';
import { createClock } from '../src/lib/clock.js';

const DAY = 24 * 60 * 60 * 1000;

async function setup(t) {
  const database = openDatabase(':memory:');
  t.after(() => database.close());
  const repository = createSQLiteRepository(database);
  const event = await createEvent(repository, {
    title: 'SQLite Build 8', city: 'Lagos', venue: 'Test Hall',
    date: new Date(Date.now() + 30 * DAY).toISOString(),
  }, 'organizer-sqlite');
  const tier = await addEventTier(repository, event.id, { name: 'One seat', priceCents: 1000, capacity: 1 });
  await publishEvent(repository, event.id);
  return { repository, tier };
}

test('SQLite compare-and-set allows only one concurrent paid cancellation to release seats/refund', async (t) => {
  const { repository, tier } = await setup(t);
  const booking = await createBooking(repository, { tierId: tier.id, quantity: 1, userId: 'buyer-sqlite' });
  let refunds = 0;
  const gateway = {
    async charge() { return { success: true }; },
    async refund() { refunds += 1; return { success: true }; },
  };
  await payForBooking(repository, gateway, booking.reference, booking.userId);
  const results = await Promise.allSettled([
    cancelPendingBooking(repository, booking.reference, booking.userId, { paymentGateway: gateway }),
    cancelPendingBooking(repository, booking.reference, booking.userId, { paymentGateway: gateway }),
  ]);
  assert.equal(results.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(results.filter((item) => item.status === 'rejected' && item.reason.code === 'INVALID_TRANSITION').length, 1);
  assert.equal(refunds, 1);
  assert.equal((await repository.getTier(tier.id)).sold, 0);
});

test('SQLite waitlist offer acceptance keeps its reserved seat as a pending booking', async (t) => {
  const { repository, tier } = await setup(t);
  for (const id of ['wait-a', 'wait-b']) {
    await repository.createUser({ id, name: id, email: `${id}@example.test`, passwordHash: 'not-used', role: 'attendee' });
  }
  const initial = await createBooking(repository, { tierId: tier.id, quantity: 1, userId: 'buyer-sqlite' });
  const a = await joinWaitlist(repository, { tierId: tier.id, userId: 'wait-a' });
  await joinWaitlist(repository, { tierId: tier.id, userId: 'wait-b' });
  const gateway = { async charge() { return { success: true }; }, async refund() { return { success: true }; } };
  await payForBooking(repository, gateway, initial.reference, initial.userId);
  await cancelPendingBooking(repository, initial.reference, initial.userId, { paymentGateway: gateway });
  const entry = await repository.getWaitlistEntry(a.id);
  assert.equal(entry.status, 'OFFERED');
  assert.equal((await repository.getTier(tier.id)).sold, 1);
  const booking = await acceptWaitlistOffer(repository, a.id, 'wait-a');
  assert.equal(booking.status, 'PENDING');
  assert.equal(booking.userId, 'wait-a');
  assert.equal((await repository.getTier(tier.id)).sold, 1);
});

test('SQLite maintenance expires a pending hold and reserves its released seat for the queue head', async (t) => {
  const { repository, tier } = await setup(t);
  const buyer = await repository.createUser({ id: 'hold-buyer', name: 'Buyer', email: 'hold-buyer@example.test', passwordHash: 'not-used', role: 'attendee' });
  await repository.createUser({ id: 'hold-waiter', name: 'Waiter', email: 'hold-waiter@example.test', passwordHash: 'not-used', role: 'attendee' });
  const booking = await createBooking(repository, { tierId: tier.id, quantity: 1, userId: buyer.id });
  const clock = createClock(() => new Date(Date.parse(booking.createdAt) + 60_001));
  const waiter = await joinWaitlist(repository, { tierId: tier.id, userId: 'hold-waiter' }, { clock });

  // Use the production job directly; tests do not wait for the server interval.
  const { runMaintenance } = await import('../src/jobs/maintenance.js');
  const result = await runMaintenance(repository, { clock, holdDurationMs: 60_000 });
  assert.equal(result.expiredBookings, 1);
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'CANCELLED');
  assert.equal((await repository.getWaitlistEntry(waiter.id)).status, 'OFFERED');
  assert.equal((await repository.getTier(tier.id)).sold, 1, 'the released ticket is now held by the waitlist offer');
});
