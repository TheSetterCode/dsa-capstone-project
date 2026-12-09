import { assertTransition } from '../domain/bookingStateMachine.js';
import { systemClock } from '../lib/clock.js';
import { DEFAULT_BOOKING_HOLD_MS } from '../services/bookingService.js';
import { DEFAULT_OFFER_DURATION_MS, expireWaitlistOffers, offerFreedSeats } from '../services/seatService.js';

/** Expire old unpaid bookings and waitlist offers. The job is safe to rerun. */
export async function runMaintenance(repository, {
  clock = systemClock,
  holdDurationMs = DEFAULT_BOOKING_HOLD_MS,
  offerDurationMs = DEFAULT_OFFER_DURATION_MS,
} = {}) {
  const now = clock.now();
  const nowIso = now.toISOString();
  let expiredBookings = 0;
  const bookings = await repository.listBookings();
  for (const booking of bookings) {
    if (booking.status !== 'PENDING' || now.getTime() - Date.parse(booking.createdAt) < holdDurationMs) continue;
    assertTransition('pending', 'cancelled');
    const expired = await repository.transitionBookingAndReleaseSeats({
      bookingId: booking.id, expectedStatus: 'PENDING', status: 'CANCELLED', refundCents: 0, cancelledAt: nowIso,
    });
    if (expired) {
      expiredBookings += 1;
      await offerFreedSeats(repository, booking.tierId, { clock, offerDurationMs });
    }
  }
  const offers = await expireWaitlistOffers(repository, { clock, offerDurationMs });
  return { expiredBookings, expiredOffers: offers.length };
}
