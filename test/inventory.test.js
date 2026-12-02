import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTier, bookTickets, cancelBooking, createEvent, createStore,
  findBookingByReference, listEventSummaries, publishEvent, unpublishEvent,
} from '../src/domain/inventory.js';

function setupEvent({ publish = false, capacity = 3, priceCents = 500000 } = {}) {
  const store = createStore();
  const event = createEvent(store, {
    title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Main Hall', date: '2026-12-05T17:00:00.000Z',
  });
  const tier = addTier(store, event.id, { name: 'General', priceCents, capacity });
  if (publish) publishEvent(store, event.id);
  return { store, event, tier };
}

test('S02: event creation makes a new draft that is hidden from the public list', () => {
  const store = createStore();
  const event = createEvent(store, {
    title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Main Hall', date: '2026-12-05T17:00:00.000Z',
  });
  assert.ok(event.id);
  assert.equal(event.status, 'DRAFT');
  assert.deepEqual(listEventSummaries(store), []);
  assert.equal(listEventSummaries(store, { publishedOnly: false }).length, 1);
  assert.throws(() => listEventSummaries(store, null), { code: 'VALIDATION' });
});

test('S02: missing title, missing city, and an invalid calendar date reject without saving', async (t) => {
  for (const [label, details] of [
    ['title', { city: 'Lagos', venue: 'Hall', date: '2026-12-05' }],
    ['city', { title: 'Show', venue: 'Hall', date: '2026-12-05' }],
    ['date', { title: 'Show', city: 'Lagos', venue: 'Hall', date: '2026-02-30' }],
  ]) {
    await t.test(`rejects invalid ${label}`, () => {
      const store = createStore();
      assert.throws(() => createEvent(store, details), { code: 'VALIDATION' });
      assert.equal(store.events.size, 0);
    });
  }
});

test('S03: tier starts with zero sold and full capacity available', () => {
  const { tier } = setupEvent({ capacity: 100 });
  assert.equal(tier.name, 'General');
  assert.equal(tier.priceCents, 500000);
  assert.equal(tier.capacity, 100);
  assert.equal(tier.sold, 0);
  assert.equal(tier.seatsLeft, 100);
});

test('S03: fractional price and capacity below one reject with VALIDATION', () => {
  const store = createStore();
  const event = createEvent(store, { title: 'Show', city: 'Lagos', venue: 'Hall', date: '2026-12-05' });
  assert.throws(() => addTier(store, event.id, { name: 'General', priceCents: 2.5, capacity: 10 }), { code: 'VALIDATION' });
  assert.throws(() => addTier(store, event.id, { name: 'General', priceCents: 500, capacity: 0 }), { code: 'VALIDATION' });
  assert.equal(store.tiers.size, 0);
});

test('S03: adding a tier for a missing event returns NOT_FOUND', () => {
  assert.throws(() => addTier(createStore(), 'missing-event', { name: 'General', priceCents: 500, capacity: 10 }), { code: 'NOT_FOUND' });
});

test('S04: publishing an event with a tier makes it public', () => {
  const { store, event, tier } = setupEvent();
  const published = publishEvent(store, event.id);
  assert.equal(published.status, 'PUBLISHED');
  assert.equal(listEventSummaries(store)[0].id, event.id);
  assert.equal(listEventSummaries(store)[0].tiers[0].id, tier.id);
});

test('S04: publishing without a tier fails and leaves the event a draft', () => {
  const store = createStore();
  const event = createEvent(store, { title: 'Show', city: 'Lagos', venue: 'Hall', date: '2026-12-05' });
  assert.throws(() => publishEvent(store, event.id), { code: 'INVALID_STATE' });
  assert.equal(event.status, 'DRAFT');
  assert.deepEqual(listEventSummaries(store), []);
});

test('S04: unpublishing hides the event from public summaries but keeps it in organizer summaries', () => {
  const { store, event } = setupEvent({ publish: true });
  const result = unpublishEvent(store, event.id);
  assert.equal(result.status, 'DRAFT');
  assert.deepEqual(listEventSummaries(store), []);
  assert.equal(listEventSummaries(store, { publishedOnly: false })[0].id, event.id);
});

test('publishing or unpublishing an unknown event returns NOT_FOUND', () => {
  const store = createStore();
  assert.throws(() => publishEvent(store, 'missing'), { code: 'NOT_FOUND' });
  assert.throws(() => unpublishEvent(store, 'missing'), { code: 'NOT_FOUND' });
});

test('S06: published event booking is pending, uses whole cents, and reserves seats', () => {
  const { store, tier } = setupEvent({ publish: true, capacity: 3, priceCents: 500000 });
  const booking = bookTickets(store, tier.id, { attendeeName: 'Ada', quantity: 2 });
  assert.equal(booking.status, 'PENDING');
  assert.equal(booking.totalCents, 1000000);
  assert.equal(tier.sold, 2);
  assert.equal(tier.seatsLeft, 1);
});

test('S06: sold-out booking fails without changing inventory or booking maps', () => {
  const { store, tier } = setupEvent({ publish: true, capacity: 1 });
  const before = { sold: tier.sold, bookings: store.bookings.size, references: store.bookingsByReference.size };
  assert.throws(() => bookTickets(store, tier.id, { attendeeName: 'Ada', quantity: 2 }), { code: 'SOLD_OUT' });
  assert.deepEqual({ sold: tier.sold, bookings: store.bookings.size, references: store.bookingsByReference.size }, before);
});

test('S06: invalid ticket quantities all return VALIDATION without reserving seats', () => {
  const { store, tier } = setupEvent({ publish: true });
  for (const quantity of [0, -1, 1.5, 11]) {
    assert.throws(() => bookTickets(store, tier.id, { attendeeName: 'Ada', quantity }), { code: 'VALIDATION' });
  }
  assert.equal(tier.sold, 0);
  assert.equal(store.bookings.size, 0);
});

test('booking a draft event returns INVALID_STATE without changing inventory', () => {
  const { store, tier } = setupEvent();
  assert.throws(() => bookTickets(store, tier.id, { attendeeName: 'Ada', quantity: 1 }), { code: 'INVALID_STATE' });
  assert.equal(tier.sold, 0);
  assert.equal(store.bookings.size, 0);
});

test('cancelling releases seats once; repeating cancellation returns ALREADY_CANCELLED', () => {
  const { store, tier } = setupEvent({ publish: true });
  const booking = bookTickets(store, tier.id, { attendeeName: 'Ada', quantity: 2 });
  cancelBooking(store, booking.id);
  assert.equal(tier.sold, 0);
  assert.throws(() => cancelBooking(store, booking.id), { code: 'ALREADY_CANCELLED' });
  assert.equal(tier.sold, 0);
});

test('booking lookup and cancellation report NOT_FOUND for missing records', () => {
  const store = createStore();
  assert.throws(() => findBookingByReference(store, 'missing'), { code: 'NOT_FOUND' });
  assert.throws(() => cancelBooking(store, 'missing'), { code: 'NOT_FOUND' });
});

test('cancellation detects inconsistent inventory with INVENTORY_ERROR', () => {
  const { store, tier } = setupEvent({ publish: true });
  const booking = bookTickets(store, tier.id, { attendeeName: 'Ada', quantity: 1 });
  tier.sold = 0;
  assert.throws(() => cancelBooking(store, booking.id), { code: 'INVENTORY_ERROR' });
});
