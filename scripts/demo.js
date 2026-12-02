import {
  addTier, bookTickets, cancelBooking, createEvent, createStore, publishEvent,
  findBookingByReference, joinWaitlist,
} from '../src/domain/inventory.js';

const store = createStore();
const event = createEvent(store, { name: 'Summer Sounds', city: 'Lagos', venue: 'Lagos Arena', startsAt: '2026-12-05T17:00:00.000Z' });
const tier = addTier(store, event.id, { name: 'General Admission', priceCents: 250000, capacity: 3 });
publishEvent(store, event.id);

console.log(`Event: ${event.name} at ${event.venue}`);
const ada = bookTickets(store, tier.id, { attendeeName: 'Ada', quantity: 2 });
console.log(`Ada booked ${ada.quantity} of ${tier.capacity} seats (ref ${ada.reference}).`);

try {
  bookTickets(store, tier.id, { attendeeName: 'Bayo', quantity: 2 });
} catch (error) {
  if (error.code !== 'SOLD_OUT') throw error;
  console.log(`Bayo was refused: ${error.code} (${tier.capacity - tier.sold} seat left).`);
}

const bayo = bookTickets(store, tier.id, { attendeeName: 'Bayo', quantity: 1 });
console.log(`Bayo booked the last seat (ref ${bayo.reference}); the event is sold out.`);
const chidi = joinWaitlist(store, tier.id, { attendeeName: 'Chidi', quantity: 1 });
const dora = joinWaitlist(store, tier.id, { attendeeName: 'Dora', quantity: 1 });
console.log(`${chidi.attendeeName} and ${dora.attendeeName} joined the waitlist.`);
console.log(`Lookup by reference found ${findBookingByReference(store, ada.reference).attendeeName}'s booking.`);

cancelBooking(store, ada.id);
console.log(`Ada cancelled; ${tier.sold} of ${tier.capacity} seats remain sold.`);
console.log(`Next in line: ${store.waitlists.get(tier.id).peek().attendeeName}.`);
