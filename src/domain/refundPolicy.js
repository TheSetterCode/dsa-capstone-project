import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const fail = (message) => { throw new DomainError(message, 'VALIDATION'); };

function toValidTime(value, label) {
  if (typeof value === 'string' && !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) {
    fail(`${label} must be a valid ISO date`);
  }
  const time = value instanceof Date ? value.getTime() : typeof value === 'string' ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) fail(`${label} must be a valid date`);
  if (typeof value === 'string') {
    const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    const date = new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])));
    if (date.getUTCFullYear() !== Number(parts[1]) || date.getUTCMonth() !== Number(parts[2]) - 1 || date.getUTCDate() !== Number(parts[3])) {
      fail(`${label} must be a real ISO date`);
    }
  }
  return time;
}

export function calculateRefund({ amountCents, startsAt, now } = {}) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) fail('amountCents must be a non-negative whole number');
  const startTime = toValidTime(startsAt, 'startsAt');
  const nowTime = toValidTime(now, 'now');
  const timeUntilStart = startTime - nowTime;
  if (timeUntilStart <= 0) throw new DomainError('The event has already started', 'EVENT_STARTED');
  if (timeUntilStart >= 7 * DAY_MS) return amountCents;
  if (timeUntilStart >= 2 * DAY_MS) return Math.floor(amountCents / 2);
  return 0;
}
