import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { createEvent, addEventTier, publishEvent } from '../src/services/eventService.js';

const repository = createSQLiteRepository();
const existing = await repository.listEvents();

if (existing.length > 0) {
  console.log(`Database already has ${existing.length} event(s); seed skipped.`);
} else {
  const organizerId = 'seed-organizer';
  const event = await createEvent(repository, {
    title: 'Lagos Summer Sounds', city: 'Lagos', venue: 'City Arena',
    date: '2027-06-12T18:00:00.000Z',
  }, organizerId);
  await addEventTier(repository, event.id, { name: 'General', priceCents: 250000, capacity: 100 });
  await publishEvent(repository, event.id);
  console.log(`Seeded event ${event.id} with one published ticket tier.`);
}
