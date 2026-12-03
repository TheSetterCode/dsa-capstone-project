import { DomainError } from './errors.js';

export const BOOKING_STATES = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',
  CHECKED_IN: 'checked_in',
});

const transitions = new Map([
  ['pending', new Set(['paid', 'cancelled'])],
  ['paid', new Set(['checked_in', 'refunded', 'cancelled'])],
  ['cancelled', new Set()],
  ['refunded', new Set()],
  ['checked_in', new Set()],
]);

export function canTransition(from, to) {
  return transitions.get(from)?.has(to) ?? false;
}

export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new DomainError(`Booking cannot transition from ${from} to ${to}`, 'INVALID_TRANSITION');
  }
  return true;
}
