import { cancelBooking as cancelDomainBooking, createBookingRecord, createStore } from '../domain/inventory.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';

const fail = (message, code) => { throw new DomainError(message, code); };

async function buildInventoryStore(repository) {
  const store = createStore();
  const [events, tiers, bookings] = await Promise.all([
    repository.listEvents(), repository.listTiers(), repository.listBookings(),
  ]);
  for (const event of events) store.events.set(event.id, event);
  for (const tier of tiers) store.tiers.set(tier.id, tier);
  for (const booking of bookings) {
    store.bookings.set(booking.id, booking);
    store.bookingsByReference.set(booking.reference, booking);
  }
  return store;
}

export async function createBooking(repository, { tierId, quantity, userId }) {
  if (typeof userId !== 'string' || !userId.trim()) fail('An authenticated user is required', 'UNAUTHENTICATED');
  const store = await buildInventoryStore(repository);
  const booking = createBookingRecord(store, tierId, { attendeeName: userId.trim(), quantity });
  booking.userId = userId.trim();
  const seatReserved = await repository.reserveTickets(tierId, quantity);
  if (!seatReserved) fail('Not enough tickets remain', 'SOLD_OUT');
  return repository.createBooking(booking);
}

export async function payForBooking(repository, paymentGateway, reference, userId, { decline = false } = {}) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking) fail('Booking was not found', 'NOT_FOUND');
  if (booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  assertTransition(booking.status.toLowerCase(), 'paid');
  const result = await paymentGateway.charge({ decline });
  if (!result.success) fail('Mock payment was declined', 'PAYMENT_DECLINED');
  booking.status = 'PAID';
  booking.paidAt = new Date().toISOString();
  return repository.updateBooking(booking);
}

export async function cancelPendingBooking(repository, reference, userId) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking) fail('Booking was not found', 'NOT_FOUND');
  if (booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  assertTransition(booking.status.toLowerCase(), 'cancelled');
  const store = await buildInventoryStore(repository);
  cancelDomainBooking(store, booking.id);
  await repository.updateTier(store.tiers.get(booking.tierId));
  const cancelled = store.bookings.get(booking.id);
  booking.status = cancelled.status;
  booking.cancelledAt = cancelled.cancelledAt;
  return repository.updateBooking(booking);
}

export async function getBookingForUser(repository, reference, userId) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking || booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  return booking;
}

export async function listBookingsForUser(repository, userId) {
  return repository.listBookings(userId);
}
