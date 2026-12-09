import { readEvent, readEvents, updateTierSold } from './mockData.js';

const holdMilliseconds = 2 * 60 * 1000;
const delay = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 80));
const bookings = new Map();

function availableSeats(event) {
  return event.tiers.reduce((total, tier) => total + Math.max(0, tier.capacity - tier.sold), 0);
}

function cheapestPrice(event) {
  const prices = event.tiers.map((tier) => tier.priceCents);
  return prices.length ? Math.min(...prices) : null;
}

export async function listEvents(criteria = {}) {
  let events = readEvents().filter((event) => event.status === 'published');
  const q = criteria.q?.trim().toLowerCase();
  const city = criteria.city?.trim().toLowerCase();

  if (q) events = events.filter((event) => `${event.title} ${event.venue}`.toLowerCase().includes(q));
  if (city) events = events.filter((event) => event.city.toLowerCase() === city);
  if (criteria.maxPriceCents !== undefined && criteria.maxPriceCents !== '') {
    const maxPrice = Number(criteria.maxPriceCents);
    if (!Number.isSafeInteger(maxPrice) || maxPrice < 0) throw { error: { code: 'VALIDATION', message: 'Maximum price must be whole cents.' } };
    events = events.filter((event) => cheapestPrice(event) !== null && cheapestPrice(event) <= maxPrice);
  }
  if (criteria.onlyAvailable) events = events.filter((event) => availableSeats(event) > 0);

  const sortBy = criteria.sortBy ?? 'date';
  if (!['date', 'price', 'availability'].includes(sortBy)) throw { error: { code: 'VALIDATION', message: 'Unknown sort option.' } };
  events = events.toSorted((left, right) => {
    let result = 0;
    if (sortBy === 'date') result = Date.parse(left.date) - Date.parse(right.date);
    if (sortBy === 'price') result = cheapestPrice(left) - cheapestPrice(right);
    if (sortBy === 'availability') result = availableSeats(right) - availableSeats(left);
    return result || left.title.localeCompare(right.title) || left.id.localeCompare(right.id);
  });
  return delay({ events });
}

export async function getEvent(id) {
  const event = readEvent(id);
  if (!event || event.status !== 'published') throw { error: { code: 'NOT_FOUND', message: 'Event was not found.' } };
  return delay(event);
}

export async function createBooking({ tierId, quantity, userId = 'guest' }) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    throw { error: { code: 'VALIDATION', message: 'Choose between 1 and 10 tickets.' } };
  }
  const event = readEvents().find((item) => item.tiers.some((tier) => tier.id === tierId));
  const tier = event?.tiers.find((item) => item.id === tierId);
  if (!tier) throw { error: { code: 'NOT_FOUND', message: 'Ticket tier was not found.' } };
  const seatsLeft = tier.capacity - tier.sold;
  if (seatsLeft < quantity) throw { error: { code: 'SOLD_OUT', message: 'There are not enough seats left.' } };

  updateTierSold(tierId, quantity);
  const booking = {
    id: `booking-${crypto.randomUUID()}`,
    reference: crypto.randomUUID().slice(0, 8).toUpperCase(),
    eventId: event.id, tierId, userId, attendeeName: userId,
    quantity, amountCents: tier.priceCents * quantity, status: 'pending',
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + holdMilliseconds).toISOString(),
  };
  bookings.set(booking.reference, booking);
  return delay(structuredClone(booking));
}

export async function pay(reference, paymentToken) {
  const booking = bookings.get(reference);
  if (!booking) throw { error: { code: 'NOT_FOUND', message: 'Booking was not found.' } };
  if (booking.status !== 'pending') throw { error: { code: 'INVALID_TRANSITION', message: 'This booking cannot be paid.' } };
  if (Date.now() >= Date.parse(booking.expiresAt)) {
    booking.status = 'expired';
    const event = readEvent(booking.eventId);
    const tier = event?.tiers.find((item) => item.id === booking.tierId);
    if (tier) updateTierSold(booking.tierId, -booking.quantity);
    throw { error: { code: 'INVALID_STATE', message: 'The ticket hold has expired. Please book again.' } };
  }
  if (paymentToken === 'tok_declined') {
    throw { error: { code: 'PAYMENT_DECLINED', message: 'The mock payment was declined. You can try again.' } };
  }
  if (paymentToken !== 'tok_success') throw { error: { code: 'VALIDATION', message: 'Choose a valid mock payment option.' } };
  booking.status = 'paid';
  booking.paidAt = new Date().toISOString();
  return delay(structuredClone(booking));
}
