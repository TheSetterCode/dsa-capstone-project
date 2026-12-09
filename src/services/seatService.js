import { DomainError } from '../domain/errors.js';
import { systemClock } from '../lib/clock.js';

export const DEFAULT_OFFER_DURATION_MS = 5 * 60 * 1000;

function iso(date) { return date.toISOString(); }

/** Reserve currently free seats for waitlist members, in join order. */
export async function offerFreedSeats(repository, tierId, {
  clock = systemClock, offerDurationMs = DEFAULT_OFFER_DURATION_MS,
} = {}) {
  if (!Number.isSafeInteger(offerDurationMs) || offerDurationMs < 1) {
    throw new DomainError('offerDurationMs must be a positive whole number', 'VALIDATION');
  }
  const offers = [];
  while (true) {
    const now = clock.now();
    const offer = await repository.offerNextWaitlistEntry(
      tierId, iso(now), iso(new Date(now.getTime() + offerDurationMs)),
    );
    if (!offer) return offers;
    offers.push(offer);
  }
}

/** Expire offers whose deadline has passed and release their held seats. */
export async function expireWaitlistOffers(repository, {
  clock = systemClock, offerDurationMs = DEFAULT_OFFER_DURATION_MS,
} = {}) {
  const now = iso(clock.now());
  const offers = await repository.listWaitlistEntries(undefined, ['OFFERED']);
  const expired = [];
  for (const offer of offers) {
    const released = await repository.expireWaitlistOffer(offer.id, now);
    if (released) {
      expired.push(released);
      await offerFreedSeats(repository, offer.tierId, { clock, offerDurationMs });
    }
  }
  return expired;
}
