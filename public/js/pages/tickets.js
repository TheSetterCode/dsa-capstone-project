import {
  acceptWaitlistOffer, cancelBooking, getEvent, getRefundPreview,
  listMyBookings, listWaitlistOffers, pay, getTicketCode,
} from '../api.js';
import { getToken, clearSession } from '../session.js';
import { el, formatPrice } from '../ui.js';
import { createQrSvg } from '../qr.js';

const message = document.querySelector('#tickets-message');
const list = document.querySelector('#tickets-list');
let countdownTimer;

function showMessage(text, error = false) {
  message.textContent = text;
  message.className = error ? 'message message-error' : 'message';
}

async function render() {
  clearInterval(countdownTimer);
  list.replaceChildren();
  const [{ bookings = [] }, { offers = [] }] = await Promise.all([listMyBookings(), listWaitlistOffers()]);
  if (!bookings.length && !offers.length) showMessage('You do not have any bookings or waitlist offers yet.');
  else showMessage('');

  const offerCards = offers.map((offer) => {
    const countdown = el('p', { className: 'countdown', role: 'status' });
    const accept = el('button', { className: 'button button-primary', type: 'button', onClick: async () => {
      accept.disabled = true;
      try {
        const result = await acceptWaitlistOffer(offer.id);
        showMessage(`Offer accepted. Your booking reference is ${(result.booking ?? result).reference}. Pay for it from this page.`);
        await render();
      } catch (error) {
        showMessage(error.error?.message ?? 'Could not accept the offer.', true);
        accept.disabled = false;
        await render();
      }
    } }, 'Accept offer');
    const card = el('article', { className: 'booking-card waitlist-offer' }, [
      el('p', { className: 'eyebrow' }, 'TICKET OFFER'),
      el('h2', {}, 'A seat is being held for you'),
      el('p', {}, `${offer.quantity} ticket${offer.quantity === 1 ? '' : 's'}`),
      countdown,
      accept,
    ]);
    const updateCountdown = () => {
      const remaining = Date.parse(offer.offerExpiresAt) - Date.now();
      if (remaining <= 0) {
        countdown.textContent = 'This offer has expired. The next person will be offered the seat.';
        countdown.className = 'countdown countdown-expired';
        accept.disabled = true;
        return;
      }
      const seconds = Math.ceil(remaining / 1000);
      countdown.textContent = `Accept within ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    };
    updateCountdown();
    return { card, updateCountdown };
  });

  const bookingCards = await Promise.all(bookings.map(async (booking) => {
    let eventName = 'Event';
    try { const result = await getEvent(booking.eventId); eventName = (result.event ?? result).title; } catch { /* It may no longer be public. */ }
    const detail = el('article', { className: 'booking-card' }, [
      el('h2', {}, eventName),
      el('p', {}, `${booking.quantity} ticket${booking.quantity === 1 ? '' : 's'} · ${formatPrice(booking.totalCents)}`),
      el('p', {}, `Status: ${booking.status}`),
      el('p', {}, `Reference: ${booking.reference}`),
    ]);
    if (booking.status === 'PENDING') {
      const paymentForm = el('form', { className: 'payment-form' }, [
        el('label', { htmlFor: `payment-${booking.id}` }, 'Mock payment result'),
        el('select', { id: `payment-${booking.id}`, name: 'paymentToken' }, [
          el('option', { value: 'tok_success' }, 'Successful test card'),
          el('option', { value: 'tok_declined' }, 'Declined test card'),
        ]),
        el('button', { className: 'button button-primary', type: 'submit' }, 'Pay for booking'),
      ]);
      paymentForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
          await pay(booking.reference, new FormData(paymentForm).get('paymentToken'));
          showMessage('Payment succeeded. Your ticket is confirmed.');
          await render();
        } catch (error) { showMessage(error.error?.message ?? 'Payment failed.', true); }
      });
      detail.append(paymentForm);
    } else if (booking.status === 'PAID' || booking.status === 'CHECKED_IN') {
      const qrBox = el('div', { className: 'ticket-qr', role: 'group', 'aria-label': 'Ticket check-in code' }, 'Loading ticket code…');
      try {
        const { code } = await getTicketCode(booking.reference);
        qrBox.replaceChildren(createQrSvg(code));
      } catch { qrBox.textContent = 'Ticket code could not be loaded. Refresh this page to try again.'; }
      detail.append(qrBox);
      if (booking.status === 'PAID') {
        detail.append(el('button', { className: 'button button-secondary', type: 'button', onClick: async () => {
          try {
            const preview = await getRefundPreview(booking.reference);
            const refundCents = preview.amountCents;
            if (!window.confirm(`Cancel this booking? Your refund will be ${formatPrice(refundCents)}.`)) return;
            const result = await cancelBooking(booking.reference);
            showMessage(`Booking cancelled. Refund: ${formatPrice(result.refundCents)}.`);
            await render();
          } catch (error) { showMessage(error.error?.message ?? 'Could not cancel this booking.', true); }
        } }, 'Cancel booking'));
      }
    }
    return detail;
  }));

  list.replaceChildren(...offerCards.map(({ card }) => card), ...bookingCards);
  if (offerCards.length) countdownTimer = setInterval(() => offerCards.forEach(({ updateCountdown }) => updateCountdown()), 1000);
}

if (!getToken()) location.replace('/login.html');
else {
  try { await render(); }
  catch (error) {
    if (error.error?.code === 'UNAUTHENTICATED') { clearSession(); location.replace('/login.html'); }
    else showMessage(error.error?.message ?? 'Could not load your tickets.', true);
  }
}
