import { openDatabase } from '../src/db/connection.js';
import { createStore, bookTickets } from '../src/domain/inventory.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { createEvent, addEventTier, publishEvent } from '../src/services/eventService.js';
import { createBooking } from '../src/services/bookingService.js';

async function setupRace() {
  const database = openDatabase(':memory:');
  const repository = createSQLiteRepository(database);
  const event = await createEvent(repository, {
    title: 'Last Seat Race', city: 'Lagos', venue: 'Test Hall', date: '2027-06-12',
  }, 'race-organizer');
  const tier = await addEventTier(repository, event.id, { name: 'Last seat', priceCents: 1000, capacity: 1 });
  await publishEvent(repository, event.id);
  return { database, repository, tier };
}

// This reproduces the old unsafe approach: read/check in JavaScript, then save.
async function unsafeBooking(repository, tierId, userId) {
  const [events, tiers, bookings] = await Promise.all([
    repository.listEvents(), repository.listTiers(), repository.listBookings(),
  ]);
  const store = createStore();
  for (const event of events) store.events.set(event.id, event);
  for (const tier of tiers) store.tiers.set(tier.id, tier);
  for (const booking of bookings) {
    store.bookings.set(booking.id, booking);
    store.bookingsByReference.set(booking.reference, booking);
  }
  const tier = store.tiers.get(tierId);
  const booking = bookTickets(store, tierId, { attendeeName: userId, quantity: 1 });
  booking.userId = userId;
  await repository.updateTier(tier);
  return repository.createBooking(booking);
}

async function runRace(label, bookingFunction) {
  const { database, repository, tier } = await setupRace();
  const attempts = Array.from({ length: 50 }, (_, index) =>
    bookingFunction(repository, tier.id, `attendee-${index + 1}`));
  const results = await Promise.allSettled(attempts);
  const succeeded = results.filter((result) => result.status === 'fulfilled').length;
  const soldOut = results.filter((result) => result.status === 'rejected' && result.reason?.code === 'SOLD_OUT').length;
  const savedTier = await repository.getTier(tier.id);
  console.log(`${label}: ${succeeded} succeeded, ${soldOut} got SOLD_OUT, ${savedTier.sold}/${savedTier.capacity} seats marked sold.`);
  database.close();
  return { succeeded, soldOut, sold: savedTier.sold };
}

console.log('Before fix (JavaScript read/check/write):');
await runRace('50 simultaneous attempts', unsafeBooking);
console.log('After fix (one atomic SQLite seat reservation):');
await runRace('50 simultaneous attempts', (repository, tierId, userId) =>
  createBooking(repository, { tierId, quantity: 1, userId }));
