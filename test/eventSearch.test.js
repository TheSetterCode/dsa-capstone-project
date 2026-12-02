import test from 'node:test';
import assert from 'node:assert/strict';
import { filterEvents, searchEvents, sortEvents } from '../src/domain/eventSearch.js';

const summaries = [
  {
    id: 'lagos', title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Main Hall', date: '2026-12-05T17:00:00.000Z',
    tiers: [{ priceCents: 5000, capacity: 20, sold: 18 }],
  },
  {
    id: 'abuja', title: 'Abuja Jazz Night', city: 'Abuja', venue: 'Jazz Room', date: '2026-12-04T20:00:00.000Z',
    tiers: [{ priceCents: 3000, capacity: 30, sold: 10 }, { priceCents: 6000, capacity: 10, sold: 10 }],
  },
  {
    id: 'lagos-early', title: 'Early Lagos Show', city: 'LAGOS', venue: 'Open Air', date: '2026-12-05T09:00:00.000Z',
    tiers: [{ priceCents: 2000, capacity: 5, sold: 5 }],
  },
  { id: 'free', title: 'No Ticket Event', city: 'Lagos', venue: 'Park', date: '2026-12-06', tiers: [] },
];

test('S05: text search matches title case-insensitively', () => {
  assert.deepEqual(filterEvents(summaries, { q: 'JAZZ' }).map((event) => event.id), ['abuja']);
});

test('S05: city filter is exact and case-insensitive', () => {
  assert.deepEqual(filterEvents(summaries, { city: 'lagos' }).map((event) => event.id), ['lagos', 'lagos-early', 'free']);
});

test('S05: text search also matches venue case-insensitively', () => {
  assert.deepEqual(filterEvents(summaries, { q: 'jazz room' }).map((event) => event.id), ['abuja']);
});

test('S05: max price uses the cheapest tier and price sorting puts no-price events last', () => {
  const result = searchEvents(summaries, { maxPriceCents: 3000 }, 'price');
  assert.deepEqual(result.map((event) => event.id), ['lagos-early', 'abuja']);
});

test('S05: date sorting is earliest first, then title order for events on the same day', () => {
  const result = sortEvents(summaries.slice(0, 3), 'date');
  assert.deepEqual(result.map((event) => event.id), ['abuja', 'lagos-early', 'lagos']);
});

test('S05: a date-only upper bound includes events later on that day', () => {
  assert.deepEqual(filterEvents(summaries, { to: '2026-12-05' }).map((event) => event.id), ['lagos', 'abuja', 'lagos-early']);
});

test('S05: lower and upper date bounds are inclusive', () => {
  assert.deepEqual(filterEvents(summaries, { from: '2026-12-05', to: '2026-12-05' }).map((event) => event.id), ['lagos', 'lagos-early']);
});

test('S05: availability sorting puts most seats left first and breaks ties by title then id', () => {
  const result = sortEvents(summaries, 'availability');
  assert.deepEqual(result.map((event) => event.id), ['abuja', 'lagos', 'lagos-early', 'free']);
});

test('sort tie-breaking uses id when titles are also equal', () => {
  const sameTitle = [
    { id: 'z-id', title: 'Same title', date: '2026-12-05', tiers: [{ priceCents: 100, capacity: 2, sold: 0 }] },
    { id: 'a-id', title: 'Same title', date: '2026-12-05', tiers: [{ priceCents: 100, capacity: 2, sold: 0 }] },
  ];
  assert.deepEqual(sortEvents(sameTitle, 'date').map((event) => event.id), ['a-id', 'z-id']);
});

test('onlyAvailable filters sold-out events out', () => {
  assert.deepEqual(filterEvents(summaries, { onlyAvailable: true }).map((event) => event.id), ['lagos', 'abuja']);
});

test('bad dates, non-whole prices, and unknown sort options return VALIDATION', () => {
  assert.throws(() => filterEvents(summaries, { from: '2026-02-30' }), { code: 'VALIDATION' });
  assert.throws(() => filterEvents(summaries, { to: 'not-a-date' }), { code: 'VALIDATION' });
  assert.throws(() => filterEvents(summaries, { maxPriceCents: 12.5 }), { code: 'VALIDATION' });
  assert.throws(() => sortEvents(summaries, 'newest'), { code: 'VALIDATION' });
});

test('sorting and filtering return new lists without changing the original list', () => {
  const before = summaries.slice();
  const filtered = filterEvents(summaries, { city: 'lagos' });
  const sorted = sortEvents(summaries, 'date');
  assert.deepEqual(summaries, before);
  assert.notStrictEqual(filtered, summaries);
  assert.notStrictEqual(sorted, summaries);
});

test('searchEvents filters before sorting', () => {
  const result = searchEvents(summaries, { city: 'lagos' }, 'price');
  assert.deepEqual(result.map((event) => event.id), ['lagos-early', 'lagos', 'free']);
});

test('empty inputs return new empty lists', () => {
  assert.deepEqual(filterEvents([], {}), []);
  assert.deepEqual(sortEvents([], 'date'), []);
  assert.deepEqual(searchEvents([], {}, 'price'), []);
});

test('invalid summaries and criteria return VALIDATION', () => {
  assert.throws(() => filterEvents(null, {}), { code: 'VALIDATION' });
  assert.throws(() => filterEvents(summaries, null), { code: 'VALIDATION' });
});
