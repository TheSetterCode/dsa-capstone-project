import { DomainError } from '../domain/errors.js';
import { signTicketToken, verifyTicketToken } from '../lib/ticketToken.js';

export async function createTicketCode(repository, reference, userId, { secret, issuedAt = Math.floor(Date.now() / 1000) } = {}) {
  const booking = await repository.getBookingByReference(reference);
  if (!booking || booking.userId !== userId) throw new DomainError('Booking was not found', 'NOT_FOUND');
  if (!['PAID', 'CHECKED_IN'].includes(booking.status)) throw new DomainError('A paid booking is required for a ticket code', 'INVALID_STATE');
  return signTicketToken(booking.reference, { secret, issuedAt });
}

export async function admitTicket(repository, { code, eventId, role }, { secret, now = new Date() } = {}) {
  if (role !== 'staff') throw new DomainError('You do not have permission to check in tickets', 'FORBIDDEN');
  if (typeof eventId !== 'string' || !eventId.trim()) throw new DomainError('eventId is required', 'VALIDATION');
  const { reference } = verifyTicketToken(code, { secret });
  const timestamp = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const booking = await repository.checkInBooking(reference, eventId, timestamp);
  if (booking) return { admitted: true, reference: booking.reference, eventId: booking.eventId, checkedInAt: booking.checkedInAt };
  const existing = await repository.getBookingByReference(reference);
  if (existing?.eventId === eventId && existing.status === 'CHECKED_IN') {
    throw new DomainError(`This ticket was already used at ${existing.checkedInAt ?? 'an unknown time'}`, 'DUPLICATE_SCAN');
  }
  throw new DomainError('Ticket is invalid, cancelled, refunded, or for another event', 'INVALID');
}
