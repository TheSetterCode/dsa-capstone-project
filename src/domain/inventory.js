import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

const fail = (message, code = 'VALIDATION') => { throw new DomainError(message, code); };

function requireStore(store) {
  if (!store || !(store.events instanceof Map) || !(store.tiers instanceof Map) ||
      !(store.bookings instanceof Map) || !(store.bookingsByReference instanceof Map) ||
      !(store.waitlists instanceof Map)) fail('A valid inventory store is required');
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) fail(`${label} must be a non-empty string`);
  return value.trim();
}

function requirePositiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 1) fail(`${label} must be a positive whole number`);
  return value;
}

function requireCents(value) {
  if (!Number.isSafeInteger(value) || value < 0) fail('priceCents must be a non-negative whole number');
  return value;
}

export function createStore() {
  return {
    events: new Map(),
    tiers: new Map(),
    bookings: new Map(),
    bookingsByReference: new Map(),
    waitlists: new Map(),
  };
}

export function createEvent(store, details) {
  requireStore(store);
  if (!details || typeof details !== 'object' || Array.isArray(details)) fail('Event details are required');
  const event = {
    id: newId(),
    name: requireText(details.name, 'name'),
    venue: requireText(details.venue, 'venue'),
    startsAt: details.startsAt === undefined ? null : requireText(details.startsAt, 'startsAt'),
    createdAt: new Date().toISOString(),
  };
  store.events.set(event.id, event);
  return event;
}

export function addTier(store, eventId, details) {
  requireStore(store);
  requireText(eventId, 'eventId');
  if (!store.events.has(eventId)) fail('Event was not found', 'NOT_FOUND');
  if (!details || typeof details !== 'object' || Array.isArray(details)) fail('Tier details are required');
  const tier = {
    id: newId(),
    eventId,
    name: requireText(details.name, 'name'),
    priceCents: requireCents(details.priceCents),
    capacity: requirePositiveInteger(details.capacity, 'capacity'),
    sold: 0,
  };
  store.tiers.set(tier.id, tier);
  return tier;
}

function requireTier(store, tierId) {
  requireText(tierId, 'tierId');
  const tier = store.tiers.get(tierId);
  if (!tier) fail('Ticket tier was not found', 'NOT_FOUND');
  return tier;
}

export function bookTickets(store, tierId, details) {
  requireStore(store);
  const tier = requireTier(store, tierId);
  if (!details || typeof details !== 'object' || Array.isArray(details)) fail('Booking details are required');
  const attendeeName = requireText(details.attendeeName, 'attendeeName');
  const quantity = requirePositiveInteger(details.quantity, 'quantity');
  if (quantity > 10) fail('A booking cannot exceed 10 tickets');
  if (tier.capacity - tier.sold < quantity) fail('Not enough tickets remain', 'SOLD_OUT');

  let reference;
  do { reference = newReference(); } while (store.bookingsByReference.has(reference));
  const booking = {
    id: newId(), reference, eventId: tier.eventId, tierId: tier.id,
    attendeeName, quantity, totalCents: tier.priceCents * quantity,
    status: 'CONFIRMED', createdAt: new Date().toISOString(), cancelledAt: null,
  };
  if (!Number.isSafeInteger(booking.totalCents)) fail('Booking total exceeds the supported money range');

  // Mutate only after all validation and calculations have succeeded.
  tier.sold += quantity;
  store.bookings.set(booking.id, booking);
  store.bookingsByReference.set(reference, booking);
  return booking;
}

export function cancelBooking(store, bookingId) {
  requireStore(store);
  requireText(bookingId, 'bookingId');
  const booking = store.bookings.get(bookingId);
  if (!booking) fail('Booking was not found', 'NOT_FOUND');
  if (booking.status === 'CANCELLED') fail('Booking has already been cancelled', 'ALREADY_CANCELLED');
  const tier = store.tiers.get(booking.tierId);
  if (!tier) fail('Booking ticket tier was not found', 'NOT_FOUND');
  if (tier.sold < booking.quantity) fail('Inventory is inconsistent', 'INVENTORY_ERROR');
  tier.sold -= booking.quantity;
  booking.status = 'CANCELLED';
  booking.cancelledAt = new Date().toISOString();
  return booking;
}

export function findBookingByReference(store, reference) {
  requireStore(store);
  requireText(reference, 'reference');
  const booking = store.bookingsByReference.get(reference);
  if (!booking) fail('Booking was not found', 'NOT_FOUND');
  return booking;
}

export function joinWaitlist(store, tierId, details) {
  requireStore(store);
  const tier = requireTier(store, tierId);
  if (!details || typeof details !== 'object' || Array.isArray(details)) fail('Waitlist details are required');
  const attendeeName = requireText(details.attendeeName, 'attendeeName');
  const quantity = requirePositiveInteger(details.quantity, 'quantity');
  if (quantity > 10) fail('A waitlist request cannot exceed 10 tickets');
  const entry = { id: newId(), tierId, attendeeName, quantity, joinedAt: new Date().toISOString() };
  let queue = store.waitlists.get(tierId);
  if (!queue) { queue = new Queue(); store.waitlists.set(tierId, queue); }
  queue.enqueue(entry);
  return entry;
}
