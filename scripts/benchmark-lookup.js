import { performance } from 'node:perf_hooks';

const BOOKINGS = 100_000;
const LOOKUPS = 500;
const bookings = Array.from({ length: BOOKINGS }, (_, index) => ({
  id: `booking-${index}`,
  reference: `REF${String(index).padStart(8, '0')}`,
}));
const byReference = new Map(bookings.map((booking) => [booking.reference, booking]));
const targets = Array.from({ length: LOOKUPS }, (_, index) =>
  bookings[(index * 199) % BOOKINGS].reference);

function timeLookup(label, lookup) {
  const start = performance.now();
  let found = 0;
  for (const reference of targets) if (lookup(reference)) found += 1;
  const elapsed = performance.now() - start;
  console.log(`${label}: ${elapsed.toFixed(3)} ms (${found}/${LOOKUPS} found)`);
  return elapsed;
}

console.log(`Looking up ${LOOKUPS} references among ${BOOKINGS} bookings`);
const arrayTime = timeLookup('Array.find', (reference) =>
  bookings.find((booking) => booking.reference === reference));
const mapTime = timeLookup('Map.get', (reference) => byReference.get(reference));
console.log(`Array.find / Map.get: ${(arrayTime / Math.max(mapTime, 0.001)).toFixed(1)}x`);
