import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/connection.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { addEventTier, createEvent, publishEvent } from '../src/services/eventService.js';
import { createBooking } from '../src/services/bookingService.js';

test('50 simultaneous bookings for one SQLite seat yield one success and 49 SOLD_OUT', async (t) => {
  const database = openDatabase(':memory:');
  t.after(() => database.close());
  const repository = createSQLiteRepository(database);

  const event = await createEvent(repository, {
    title: 'Concurrency Test', city: 'Lagos', venue: 'Test Hall', date: '2027-06-12',
  }, 'test-organizer');
  const tier = await addEventTier(repository, event.id, { name: 'One seat', priceCents: 1000, capacity: 1 });
  await publishEvent(repository, event.id);

  const results = await Promise.allSettled(Array.from({ length: 50 }, (_, index) =>
    createBooking(repository, { tierId: tier.id, quantity: 1, userId: `racer-${index}` })));

  const successes = results.filter((result) => result.status === 'fulfilled');
  const soldOut = results.filter((result) => result.status === 'rejected' && result.reason?.code === 'SOLD_OUT');
  const bookings = await repository.listBookings();
  const savedTier = await repository.getTier(tier.id);

  assert.equal(successes.length, 1);
  assert.equal(soldOut.length, 49);
  assert.equal(bookings.length, 1);
  assert.equal(savedTier.sold, 1);
  assert.ok(savedTier.sold <= savedTier.capacity);
});
