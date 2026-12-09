import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refundPolicy.js';
import { createClock } from '../src/lib/clock.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { addEventTier, createEvent, publishEvent } from '../src/services/eventService.js';
import { cancelPendingBooking, createBooking, payForBooking } from '../src/services/bookingService.js';
import { acceptWaitlistOffer, joinWaitlist } from '../src/services/waitlistService.js';
import { runMaintenance } from '../src/jobs/maintenance.js';

const DAY = 24 * 60 * 60 * 1000;

function fixedClock(initial) {
  let value = new Date(initial);
  return {
    clock: createClock(() => value),
    set(next) { value = new Date(next); },
  };
}

test('refund boundaries include exactly 7 days and exactly 2 days in the better tier', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');
  const refundAt = (milliseconds) => calculateRefund({ amountCents: 101, startsAt: new Date(now.getTime() + milliseconds), now });
  assert.equal(refundAt(7 * DAY), 101);
  assert.equal(refundAt(7 * DAY - 60 * 60 * 1000), 50);
  assert.equal(refundAt(2 * DAY), 50);
  assert.equal(refundAt(2 * DAY - 60 * 60 * 1000), 0);
});

test('refund policy rejects started events and invalid whole-cent amounts', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');
  assert.throws(() => calculateRefund({ amountCents: 100, startsAt: now, now }), { code: 'EVENT_STARTED' });
  assert.throws(() => calculateRefund({ amountCents: 1.5, startsAt: '2027-01-08T12:00:00.000Z', now }), { code: 'VALIDATION' });
});

async function setup({ capacity = 1, startsAt = new Date(Date.now() + 30 * DAY).toISOString() } = {}) {
  const repository = createMemoryRepository();
  const event = await createEvent(repository, { title: 'Future show', city: 'Lagos', venue: 'Hall', date: startsAt }, 'organizer');
  const tier = await addEventTier(repository, event.id, { name: 'General', priceCents: 101, capacity });
  await publishEvent(repository, event.id);
  return { repository, event, tier };
}

async function buy(repository, tier, userId = 'buyer') {
  return createBooking(repository, { tierId: tier.id, quantity: 1, userId });
}

test('paid cancellation refunds once, releases seats once, and rejects a second cancellation', async () => {
  const { repository, tier } = await setup();
  const booking = await buy(repository, tier);
  let refunds = 0;
  const gateway = {
    async charge() { return { success: true }; },
    async refund({ amountCents }) { refunds += 1; return { success: true, refundedCents: amountCents }; },
  };
  await payForBooking(repository, gateway, booking.reference, booking.userId);
  const cancelled = await cancelPendingBooking(repository, booking.reference, booking.userId, { paymentGateway: gateway });
  assert.equal(cancelled.status, 'REFUNDED');
  assert.equal(cancelled.refundCents, 101);
  assert.equal((await repository.getTier(tier.id)).sold, 0);
  await assert.rejects(cancelPendingBooking(repository, booking.reference, booking.userId, { paymentGateway: gateway }), { code: 'INVALID_TRANSITION' });
  assert.equal((await repository.getTier(tier.id)).sold, 0);
  assert.equal(refunds, 1);
});

test('waitlist offers go in FIFO order and hold the freed seat', async () => {
  const { repository, tier } = await setup();
  const booking = await buy(repository, tier);
  const a = await joinWaitlist(repository, { tierId: tier.id, userId: 'A' });
  await joinWaitlist(repository, { tierId: tier.id, userId: 'B' });
  await joinWaitlist(repository, { tierId: tier.id, userId: 'C' });
  const gateway = { async charge() { return { success: true }; }, async refund() { return { success: true }; } };
  await payForBooking(repository, gateway, booking.reference, booking.userId);
  await cancelPendingBooking(repository, booking.reference, booking.userId, { paymentGateway: gateway });
  const offeredA = await repository.getWaitlistEntry(a.id);
  assert.equal(offeredA.status, 'OFFERED');
  assert.equal((await repository.getTier(tier.id)).sold, 1, 'offered ticket remains reserved');
  await assert.rejects(joinWaitlist(repository, { tierId: tier.id, userId: 'A' }), { code: 'ALREADY_ON_WAITLIST' });
  await assert.rejects(joinWaitlist(repository, { tierId: tier.id, userId: 'B' }), { code: 'ALREADY_ON_WAITLIST' });
  assert.equal((await repository.listWaitlistEntries(tier.id, ['WAITING'])).length, 2);
});

test('an expired offer is rejected, released once, and passed to the next person', async () => {
  const { repository, tier } = await setup();
  const booking = await buy(repository, tier);
  const clockState = fixedClock(new Date());
  const a = await joinWaitlist(repository, { tierId: tier.id, userId: 'A' }, { clock: clockState.clock });
  const b = await joinWaitlist(repository, { tierId: tier.id, userId: 'B' }, { clock: clockState.clock });
  const gateway = { async charge() { return { success: true }; }, async refund() { return { success: true }; } };
  await payForBooking(repository, gateway, booking.reference, booking.userId, { clock: clockState.clock });
  await cancelPendingBooking(repository, booking.reference, booking.userId, { paymentGateway: gateway, clock: clockState.clock, offerDurationMs: 1000 });
  clockState.set(Date.now() + 1500);
  await assert.rejects(acceptWaitlistOffer(repository, a.id, 'A', { clock: clockState.clock, offerDurationMs: 1000 }), { code: 'OFFER_EXPIRED' });
  assert.equal((await repository.getWaitlistEntry(a.id)).status, 'EXPIRED');
  assert.equal((await repository.getWaitlistEntry(b.id)).status, 'OFFERED');
  assert.equal((await repository.getTier(tier.id)).sold, 1, 'seat is held for the new offer, not released twice');
});

test('waitlist rejects a tier with seats and a repeated active signup', async () => {
  const { repository, tier } = await setup({ capacity: 2 });
  await assert.rejects(joinWaitlist(repository, { tierId: tier.id, userId: 'buyer' }), { code: 'NOT_SOLD_OUT' });
  await buy(repository, tier, 'first');
  await buy(repository, tier, 'second');
  await joinWaitlist(repository, { tierId: tier.id, userId: 'buyer' });
  await assert.rejects(joinWaitlist(repository, { tierId: tier.id, userId: 'buyer' }), { code: 'ALREADY_ON_WAITLIST' });
});

test('maintenance expires an old unpaid booking and releases its seat once', async () => {
  const { repository, tier } = await setup();
  const booking = await buy(repository, tier);
  const clock = createClock(() => new Date(Date.parse(booking.createdAt) + 60_001));
  const result = await runMaintenance(repository, { clock, holdDurationMs: 60_000 });
  assert.equal(result.expiredBookings, 1);
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'CANCELLED');
  assert.equal((await repository.getTier(tier.id)).sold, 0);
  assert.equal((await runMaintenance(repository, { clock, holdDurationMs: 60_000 })).expiredBookings, 0);
  assert.equal((await repository.getTier(tier.id)).sold, 0);
});

test('paying an unpaid booking after its hold expired returns BOOKING_EXPIRED', async () => {
  const { repository, tier } = await setup();
  const booking = await buy(repository, tier);
  const clock = createClock(() => new Date(Date.parse(booking.createdAt) + 60_001));
  const gateway = { async charge() { throw new Error('Expired booking must not be charged'); } };
  await assert.rejects(payForBooking(repository, gateway, booking.reference, booking.userId, { clock, holdDurationMs: 60_000 }), { code: 'BOOKING_EXPIRED' });
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'CANCELLED');
  assert.equal((await repository.getTier(tier.id)).sold, 0);
});

test('maintenance leaves paid bookings and their seats untouched', async () => {
  const { repository, tier } = await setup();
  const booking = await buy(repository, tier);
  const gateway = { async charge() { return { success: true }; } };
  await payForBooking(repository, gateway, booking.reference, booking.userId);
  const clock = createClock(() => new Date(Date.parse(booking.createdAt) + 60_001));
  const result = await runMaintenance(repository, { clock, holdDurationMs: 60_000 });
  assert.equal(result.expiredBookings, 0);
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'PAID');
  assert.equal((await repository.getTier(tier.id)).sold, 1);
});
