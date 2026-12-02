import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

const fail = (message) => { throw new DomainError(message, 'VALIDATION'); };

function validateSummaries(summaries) {
  if (!Array.isArray(summaries)) fail('summaries must be an array');
  for (const summary of summaries) {
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) fail('Each event summary must be an object');
  }
}

function validIsoDate(value, label) {
  if (typeof value !== 'string') fail(`${label} must be a valid ISO date`);
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!match) fail(`${label} must be a valid ISO date`);
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day || !Number.isFinite(Date.parse(value))) {
    fail(`${label} must be a real ISO date`);
  }
  return Date.parse(value);
}

function eventDate(summary) {
  return summary.date ?? summary.startsAt;
}

function tiersOf(summary) {
  return Array.isArray(summary.tiers) ? summary.tiers : [];
}

function cheapestPrice(summary) {
  if (Array.isArray(summary.tiers) && summary.tiers.length === 0) return null;
  if (Number.isSafeInteger(summary.cheapestPriceCents) && summary.cheapestPriceCents >= 0) {
    return summary.cheapestPriceCents;
  }
  const prices = tiersOf(summary).map((tier) => tier?.priceCents).filter((price) => Number.isSafeInteger(price) && price >= 0);
  return prices.length ? Math.min(...prices) : null;
}

function seatsAvailable(summary) {
  if (Number.isSafeInteger(summary.availableTickets)) return summary.availableTickets;
  return tiersOf(summary).reduce((total, tier) => {
    if (Number.isSafeInteger(tier?.seatsLeft)) return total + tier.seatsLeft;
    if (Number.isSafeInteger(tier?.capacity) && Number.isSafeInteger(tier?.sold)) return total + tier.capacity - tier.sold;
    return total;
  }, 0);
}

function text(value) {
  return typeof value === 'string' ? value.toLocaleLowerCase() : '';
}

export function filterEvents(summaries, criteria = {}) {
  validateSummaries(summaries);
  if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)) fail('criteria must be an object');
  const { q, city, from, to, maxPriceCents, onlyAvailable } = criteria;
  if (q !== undefined && typeof q !== 'string') fail('q must be text');
  if (city !== undefined && typeof city !== 'string') fail('city must be text');
  const fromTime = from === undefined ? null : validIsoDate(from, 'from');
  const toTime = to === undefined ? null : validIsoDate(to, 'to');
  if (maxPriceCents !== undefined && (!Number.isSafeInteger(maxPriceCents) || maxPriceCents < 0)) {
    fail('maxPriceCents must be a non-negative whole number');
  }
  if (onlyAvailable !== undefined && typeof onlyAvailable !== 'boolean') fail('onlyAvailable must be a boolean');

  const query = q?.trim().toLocaleLowerCase();
  const normalizedCity = city?.trim().toLocaleLowerCase();
  const toExclusive = typeof to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(to)
    ? toTime + 24 * 60 * 60 * 1000
    : null;

  return summaries.filter((summary) => {
    if (query && !text(summary.title ?? summary.name).includes(query) && !text(summary.venue).includes(query)) return false;
    if (normalizedCity && text(summary.city).trim() !== normalizedCity) return false;
    if (fromTime !== null || toTime !== null) {
      const date = eventDate(summary);
      const dateTime = validIsoDate(date, 'event date');
      if (fromTime !== null && dateTime < fromTime) return false;
      if (toTime !== null && (toExclusive !== null ? dateTime >= toExclusive : dateTime > toTime)) return false;
    }
    if (maxPriceCents !== undefined) {
      const price = cheapestPrice(summary);
      if (price === null || price > maxPriceCents) return false;
    }
    if (onlyAvailable === true && seatsAvailable(summary) <= 0) return false;
    return true;
  });
}

function titleCompare(left, right) {
  const byTitle = text(left.title ?? left.name).localeCompare(text(right.title ?? right.name));
  if (byTitle !== 0) return byTitle;
  return String(left.id ?? '').localeCompare(String(right.id ?? ''));
}

export function sortEvents(summaries, sortBy) {
  validateSummaries(summaries);
  if (!['date', 'price', 'availability'].includes(sortBy)) fail('Unknown sort option');
  return mergeSort(summaries, (left, right) => {
    let result = 0;
    if (sortBy === 'date') {
      result = validIsoDate(eventDate(left), 'event date') - validIsoDate(eventDate(right), 'event date');
    } else if (sortBy === 'price') {
      const leftPrice = cheapestPrice(left);
      const rightPrice = cheapestPrice(right);
      if (leftPrice === null && rightPrice !== null) result = 1;
      else if (leftPrice !== null && rightPrice === null) result = -1;
      else if (leftPrice !== null && rightPrice !== null) result = leftPrice - rightPrice;
    } else {
      result = seatsAvailable(right) - seatsAvailable(left);
    }
    return result || titleCompare(left, right);
  });
}

export function searchEvents(summaries, criteria = {}, sortBy = 'date') {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
