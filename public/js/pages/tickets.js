import { getEvent, listMyBookings } from '../api.js';
import { getToken, clearSession } from '../session.js';
import { el, formatPrice } from '../ui.js';
const message = document.querySelector('#tickets-message');
const list = document.querySelector('#tickets-list');
if (!getToken()) location.replace('/login.html');
else {
  try {
    const { bookings = [] } = await listMyBookings();
    if (!bookings.length) message.textContent = 'You do not have any bookings yet.';
    else {
      message.textContent = '';
      const cards = await Promise.all(bookings.map(async (booking) => {
        let eventName = 'Event';
        try { const result = await getEvent(booking.eventId); eventName = (result.event ?? result).title; } catch { /* event may have been unpublished */ }
        return el('article', { className: 'booking-card' }, [el('h2', {}, eventName), el('p', {}, `${booking.quantity} ticket${booking.quantity === 1 ? '' : 's'} · ${formatPrice(booking.totalCents)}`), el('p', {}, `Status: ${booking.status}`), el('p', {}, `Reference: ${booking.reference}`)]);
      }));
      list.replaceChildren(...cards);
    }
  } catch (error) {
    if (error.error?.code === 'UNAUTHENTICATED') { clearSession(); location.replace('/login.html'); }
    else message.textContent = error.error?.message ?? 'Could not load your bookings.';
  }
}
