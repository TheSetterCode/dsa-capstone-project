import { openDatabase } from '../src/db/connection.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { createEvent, addEventTier, publishEvent } from '../src/services/eventService.js';
import { createBooking } from '../src/services/bookingService.js';

// A fresh in-memory SQLite database makes this demonstration repeatable.
const database = openDatabase(':memory:');
const repository = createSQLiteRepository(database);
const event = await createEvent(repository, {
  title: 'Last Seat Race', city: 'Lagos', venue: 'Test Hall', date: '2027-06-12',
}, 'race-organizer');
const tier = await addEventTier(repository, event.id, { name: 'Last seat', priceCents: 1000, capacity: 1 });
await publishEvent(repository, event.id);

const attempts = Array.from({ length: 50 }, (_, index) =>
  createBooking(repository, { tierId: tier.id, quantity: 1, userId: `attendee-${index + 1}` }));
const results = await Promise.allSettled(attempts);
const successes = results.filter((result) => result.status === 'fulfilled').length;
const failures = results.length - successes;
const savedBookings = await repository.listBookings();
const savedTier = await repository.getTier(tier.id);

console.log(`Booking attempts: ${results.length}`);
console.log(`Bookings that succeeded: ${successes}`);
console.log(`Bookings rejected: ${failures}`);
console.log(`Booking records saved: ${savedBookings.length}`);
console.log(`Seats marked sold in SQLite: ${savedTier.sold} / ${savedTier.capacity}`);
console.log('This version checks inventory in JavaScript before writing, so simultaneous requests can all claim the same seat.');

database.close();
