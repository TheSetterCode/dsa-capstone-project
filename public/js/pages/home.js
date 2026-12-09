import { listEvents } from '../api.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const form = document.querySelector('#event-filters');
const list = document.querySelector('#event-list');
const count = document.querySelector('#event-count');
const message = document.querySelector('#page-message');

function makeEventCard(event) {
  const price = Math.min(...event.tiers.map((tier) => tier.priceCents));
  const seats = event.tiers.reduce((sum, tier) => sum + Math.max(0, tier.capacity - tier.sold), 0);
  const art = el('div', { className: `event-art art-${event.category.toLowerCase()}`, 'aria-hidden': 'true' }, [
    el('span', { className: 'art-label' }, event.imageLabel),
    el('span', { className: 'art-decoration' }, '✳'),
  ]);
  const details = el('div', { className: 'event-card-body' }, [
    el('div', { className: 'event-meta' }, [
      el('span', { className: 'category-pill' }, event.category),
      el('span', { className: 'muted' }, event.city),
    ]),
    el('h3', {}, el('a', { href: `/event.html?id=${encodeURIComponent(event.id)}` }, event.title)),
    el('p', { className: 'event-date' }, formatEventDate(event.date)),
    el('p', { className: 'muted event-venue' }, event.venue),
    el('div', { className: 'event-card-bottom' }, [
      el('span', { className: 'event-price' }, [el('small', {}, 'From '), formatPrice(price)]),
      el('span', { className: 'seat-note' }, seats > 0 ? `${seats} seats left` : 'Sold out'),
    ]),
  ]);
  return el('article', { className: 'event-card' }, [art, details]);
}

async function showEvents(criteria = {}) {
  list.replaceChildren();
  message.hidden = true;
  count.textContent = 'Loading events…';
  try {
    const result = await listEvents(criteria);
    count.textContent = `${result.events.length} ${result.events.length === 1 ? 'event' : 'events'}`;
    if (result.events.length === 0) {
      list.append(el('div', { className: 'empty-state' }, [
        el('span', { className: 'empty-icon', 'aria-hidden': 'true' }, '⌕'),
        el('h3', {}, 'No events found'),
        el('p', { className: 'muted' }, 'Try another search or clear a filter.'),
      ]));
      return;
    }
    list.append(...result.events.map(makeEventCard));
  } catch (error) {
    count.textContent = '';
    message.textContent = error?.error?.message ?? 'We could not load events. Please try again.';
    message.hidden = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const values = new FormData(form);
  const maxPrice = values.get('maxPrice');
  showEvents({
    q: values.get('q')?.trim() || undefined,
    city: values.get('city')?.trim() || undefined,
    maxPriceCents: maxPrice ? Math.round(Number(maxPrice) * 100) : undefined,
    sortBy: values.get('sort'),
  });
});

showEvents();
