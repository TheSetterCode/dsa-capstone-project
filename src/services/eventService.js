import { addTier, createEvent as createDomainEvent, createStore, listEventSummaries, publishEvent as publishDomainEvent } from '../domain/inventory.js';
import { searchEvents } from '../domain/eventSearch.js';
import { DomainError } from '../domain/errors.js';

const fail = (message, code) => { throw new DomainError(message, code); };

export async function createEvent(repository, details, userId) {
  const store = createStore();
  const event = createDomainEvent(store, details);
  event.organizerUserId = userId;
  return repository.createEvent(event);
}

export async function addEventTier(repository, eventId, details, userId) {
  const event = await repository.getEvent(eventId);
  if (!event) fail('Event was not found', 'NOT_FOUND');
  if (userId && event.organizerUserId !== userId) fail('You can only change your own events', 'FORBIDDEN');
  const store = createStore();
  store.events.set(event.id, event);
  const tier = addTier(store, eventId, details);
  return repository.createTier(tier);
}

export async function publishEvent(repository, eventId, userId) {
  const event = await repository.getEvent(eventId);
  if (!event) fail('Event was not found', 'NOT_FOUND');
  if (userId && event.organizerUserId !== userId) fail('You can only change your own events', 'FORBIDDEN');
  const tiers = await repository.listTiers(eventId);
  const store = createStore();
  store.events.set(event.id, event);
  for (const tier of tiers) store.tiers.set(tier.id, tier);
  const published = publishDomainEvent(store, eventId);
  return repository.updateEvent(published);
}

export async function unpublishEvent(repository, eventId, userId) {
  const event = await repository.getEvent(eventId);
  if (!event) fail('Event was not found', 'NOT_FOUND');
  if (userId && event.organizerUserId !== userId) fail('You can only change your own events', 'FORBIDDEN');
  event.status = 'DRAFT';
  return repository.updateEvent(event);
}

export async function searchPublishedEvents(repository, criteria, sortBy) {
  const store = createStore();
  const [events, tiers] = await Promise.all([repository.listEvents(), repository.listTiers()]);
  for (const event of events) store.events.set(event.id, event);
  for (const tier of tiers) store.tiers.set(tier.id, tier);
  const summaries = listEventSummaries(store);
  return searchEvents(summaries, criteria, sortBy);
}
