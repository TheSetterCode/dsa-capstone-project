import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { createBookingRecord, createStore } from '../domain/inventory.js';
import { systemClock } from '../lib/clock.js';
import { offerFreedSeats, DEFAULT_OFFER_DURATION_MS } from './seatService.js';

const fail = (message, code) => { throw new DomainError(message, code); };

export async function joinWaitlist(repository, { tierId, userId, quantity = 1 }, { clock = systemClock } = {}) {
  if (typeof tierId !== 'string' || !tierId.trim()) fail('tierId is required', 'VALIDATION');
  if (typeof userId !== 'string' || !userId.trim()) fail('An authenticated user is required', 'UNAUTHENTICATED');
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) fail('quantity must be a whole number from 1 to 10', 'VALIDATION');
  const tier = await repository.getTier(tierId);
  if (!tier) fail('Ticket tier was not found', 'NOT_FOUND');
  const event = await repository.getEvent(tier.eventId);
  if (!event || event.status !== 'PUBLISHED') fail('Waitlists are only available for published events', 'INVALID_STATE');
  if (tier.sold < tier.capacity) fail('Waitlist is only available when the tier is sold out', 'NOT_SOLD_OUT');
  const active = await repository.listWaitlistEntries(tierId, ['WAITING', 'OFFERED']);
  if (active.some((entry) => entry.userId === userId)) fail('You are already on this tier waitlist', 'ALREADY_ON_WAITLIST');
  const entry = await repository.createWaitlistEntry({
    id: newId(), userId, tierId, quantity, status: 'WAITING', joinedAt: clock.now().toISOString(),
  });
  if (entry?.error === 'NOT_SOLD_OUT') fail('Waitlist is only available when the tier is sold out', 'NOT_SOLD_OUT');
  if (!entry) fail('You are already on this tier waitlist', 'ALREADY_ON_WAITLIST');
  return entry;
}

export async function listOffersForUser(repository, userId) {
  return repository.listWaitlistOffersForUser(userId);
}

export async function acceptWaitlistOffer(repository, offerId, userId, {
  clock = systemClock, offerDurationMs = DEFAULT_OFFER_DURATION_MS,
} = {}) {
  const entry = await repository.getWaitlistEntry(offerId);
  if (!entry || entry.userId !== userId) fail('Waitlist offer was not found', 'NOT_FOUND');
  const now = clock.now();
  if (entry.status === 'OFFERED' && Date.parse(entry.offerExpiresAt) <= now.getTime()) {
    const expired = await repository.expireWaitlistOffer(entry.id, now.toISOString());
    if (expired) await offerFreedSeats(repository, expired.tierId, { clock, offerDurationMs });
    fail('This waitlist offer has expired', 'OFFER_EXPIRED');
  }
  if (entry.status !== 'OFFERED') fail('This waitlist offer is no longer active', 'INVALID_STATE');

  const tier = await repository.getTier(entry.tierId);
  const event = tier && await repository.getEvent(tier.eventId);
  if (!tier || !event) fail('Ticket tier was not found', 'NOT_FOUND');
  const store = createStore();
  store.events.set(event.id, event);
  store.tiers.set(tier.id, tier);
  const booking = createBookingRecord(store, tier.id, { attendeeName: userId, quantity: entry.quantity });
  booking.userId = userId;
  booking.createdAt = now.toISOString();
  const result = await repository.acceptWaitlistOffer(entry.id, userId, now.toISOString(), booking);
  if (result.kind === 'OFFER_EXPIRED') {
    const expired = await repository.expireWaitlistOffer(entry.id, now.toISOString());
    if (expired) await offerFreedSeats(repository, expired.tierId, { clock, offerDurationMs });
    fail('This waitlist offer has expired', 'OFFER_EXPIRED');
  }
  if (result.kind !== 'ACCEPTED') fail(result.kind === 'NOT_FOUND' ? 'Waitlist offer was not found' : 'This waitlist offer is no longer active', result.kind);
  return result.booking;
}
