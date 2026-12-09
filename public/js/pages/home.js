import { listEvents } from '../api.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const list = document.querySelector('#event-list');
const message = document.querySelector('#page-message');
const count = document.querySelector('#event-count');
const form = document.querySelector('#event-filters');

function showMessage(text, isError = false) {
  message.textContent = text;
  message.hidden = !text;
  message.className = isError ? 'message message-error' : 'message';
}

function eventCard(event) {
  const title = event.title ?? 'Untitled event';
  const date = event.date ?? event.startsAt;
  const tiers = event.tiers ?? [];
  const cheapest = tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : 0;
  return el('article', { className: 'event-card' }, [
    el('div', { className: 'event-art art-ideas' }, el('span', { className: 'art-label' }, title)),
    el('div', { className: 'event-card-body' }, [
      el('p', { className: 'event-date' }, formatEventDate(date)),
      el('h3', {}, el('a', { href: `/event.html?id=${encodeURIComponent(event.id)}` }, title)),
      el('p', { className: 'event-venue muted' }, `${event.venue ?? ''} · ${event.city ?? ''}`),
      el('div', { className: 'event-card-bottom' }, [
        el('span', { className: 'event-price' }, tiers.length ? `From ${formatPrice(cheapest)}` : 'No tickets'),
        el('span', { className: 'seat-note' }, `${event.availableTickets ?? 0} seats left`),
      ]),
    ]),
  ]);
}

async function loadEvents(criteria = {}) {
  showMessage('Loading events…');
  list.replaceChildren();
  try {
    const result = await listEvents(criteria);
    const events = result.events ?? [];
    count.textContent = `${events.length} event${events.length === 1 ? '' : 's'}`;
    if (!events.length) {
      showMessage('No events match those filters. Try changing your search.');
      return;
    }
    showMessage('');
    list.replaceChildren(...events.map(eventCard));
  } catch (error) {
    showMessage(error.error?.message ?? 'Could not load events.', true);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const naira = fields.get('maxPrice');
  loadEvents({
    q: fields.get('q') || undefined,
    city: fields.get('city') || undefined,
    maxPriceCents: naira === '' ? undefined : Math.round(Number(naira) * 100),
    sortBy: fields.get('sort'),
  });
});

loadEvents();
