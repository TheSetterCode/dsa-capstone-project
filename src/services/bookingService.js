import { createBookingRecord, createStore } from '../domain/inventory.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { systemClock } from '../lib/clock.js';
import { offerFreedSeats, DEFAULT_OFFER_DURATION_MS } from './seatService.js';

export const DEFAULT_BOOKING_HOLD_MS = 15 * 60 * 1000;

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

export async function payForBooking(repository, paymentGateway, reference, userId, {
  decline = false, clock = systemClock, holdDurationMs = DEFAULT_BOOKING_HOLD_MS,
  offerDurationMs = DEFAULT_OFFER_DURATION_MS,
} = {}) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking) fail('Booking was not found', 'NOT_FOUND');
  if (booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  const now = clock.now();
  if (booking.status === 'PENDING' && now.getTime() - Date.parse(booking.createdAt) >= holdDurationMs) {
    assertTransition('pending', 'cancelled');
    const expired = await repository.transitionBookingAndReleaseSeats({
      bookingId: booking.id, expectedStatus: 'PENDING', status: 'CANCELLED', refundCents: 0, cancelledAt: now.toISOString(),
    });
    if (expired) await offerFreedSeats(repository, booking.tierId, { clock, offerDurationMs });
    fail('This booking has expired', 'BOOKING_EXPIRED');
  }
  assertTransition(booking.status.toLowerCase(), 'paid');
  const result = await paymentGateway.charge({ decline });
  if (!result.success) fail('Mock payment was declined', 'PAYMENT_DECLINED');
  booking.status = 'PAID';
  booking.paidAt = now.toISOString();
  return repository.updateBooking(booking);
}

export async function getRefundPreview(repository, reference, userId, { clock = systemClock } = {}) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking || booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  if (booking.status === 'PENDING') return { reference, amountCents: 0 };
  if (booking.status !== 'PAID') assertTransition(booking.status.toLowerCase(), 'cancelled');
  const event = await repository.getEvent(booking.eventId);
  if (!event) fail('Event was not found', 'NOT_FOUND');
  return { reference, amountCents: calculateRefund({ amountCents: booking.totalCents, startsAt: event.date ?? event.startsAt, now: clock.now() }) };
}

export async function cancelPendingBooking(repository, reference, userId, {
  paymentGateway, clock = systemClock, offerDurationMs = DEFAULT_OFFER_DURATION_MS,
} = {}) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking) fail('Booking was not found', 'NOT_FOUND');
  if (booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  const now = clock.now();
  let refundCents = 0;
  let nextStatus = 'CANCELLED';
  if (booking.status === 'PAID') {
    const event = await repository.getEvent(booking.eventId);
    if (!event) fail('Event was not found', 'NOT_FOUND');
    refundCents = calculateRefund({ amountCents: booking.totalCents, startsAt: event.date ?? event.startsAt, now });
    if (refundCents > 0) nextStatus = 'REFUNDED';
    assertTransition('paid', nextStatus.toLowerCase());
  } else {
    assertTransition(booking.status.toLowerCase(), 'cancelled');
  }
  const updated = await repository.transitionBookingAndReleaseSeats({
    bookingId: booking.id, expectedStatus: booking.status, status: nextStatus,
    refundCents, cancelledAt: now.toISOString(),
  });
  if (!updated) fail('Booking has already changed state', 'INVALID_TRANSITION');
  if (booking.status === 'PAID' && paymentGateway) {
    const result = await paymentGateway.refund({ amountCents: refundCents, reference });
    if (!result.success) fail('Mock refund was declined', 'REFUND_DECLINED');
  }
  await offerFreedSeats(repository, booking.tierId, { clock, offerDurationMs });
  return updated;
}

export async function getBookingForUser(repository, reference, userId) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking || booking.userId !== userId) fail('Booking was not found', 'NOT_FOUND');
  return booking;
}

export async function listBookingsForUser(repository, userId) {
  return repository.listBookings(userId);
}
