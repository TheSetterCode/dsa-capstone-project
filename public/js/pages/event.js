import { createBooking, getEvent, pay } from '../api.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const content = document.querySelector('#event-content');
const pageMessage = document.querySelector('#event-message');
let countdownTimer;

function showMessage(text, kind = 'error') {
  pageMessage.textContent = text;
  pageMessage.className = `message ${kind === 'success' ? 'message-success' : 'message-error'}`;
  pageMessage.hidden = false;
}

function remainingSeats(tier) {
  return Math.max(0, tier.capacity - tier.sold);
}

function renderCheckout(booking, event) {
  clearInterval(countdownTimer);
  content.replaceChildren();
  const panel = el('section', { className: 'checkout-panel', 'aria-labelledby': 'checkout-heading' });
  const countdown = el('p', { className: 'countdown', role: 'timer', 'aria-live': 'polite' });
  const form = el('form', { className: 'payment-form' });
  const tokenId = 'payment-token';
  const paymentLabel = el('label', { for: tokenId }, 'Choose a mock payment result');
  const paymentSelect = el('select', { id: tokenId, name: 'paymentToken', required: true }, [
    el('option', { value: 'tok_success' }, 'Payment approved'),
    el('option', { value: 'tok_declined' }, 'Simulate a declined payment'),
  ]);
  const feedback = el('p', { className: 'message message-error', role: 'alert', hidden: true });
  const payButton = el('button', { className: 'button button-primary', type: 'submit' }, 'Pay securely');

  const updateCountdown = () => {
    const seconds = Math.max(0, Math.ceil((Date.parse(booking.expiresAt) - Date.now()) / 1000));
    if (seconds === 0) {
      countdown.textContent = 'Your ticket hold has expired. Please start again.';
      countdown.classList.add('countdown-expired');
      payButton.disabled = true;
      clearInterval(countdownTimer);
      return;
    }
    const minutes = Math.floor(seconds / 60);
    const rest = String(seconds % 60).padStart(2, '0');
    countdown.textContent = `Seats held for ${minutes}:${rest} more`;
  };
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);

  form.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();
    feedback.hidden = true;
    payButton.disabled = true;
    try {
      const paidBooking = await pay(booking.reference, paymentSelect.value);
      clearInterval(countdownTimer);
      pageMessage.hidden = true;
      content.replaceChildren(el('section', { className: 'confirmation-card' }, [
        el('span', { className: 'success-mark', 'aria-hidden': 'true' }, '✓'),
        el('p', { className: 'eyebrow' }, 'YOU’RE ON THE LIST'),
        el('h1', { id: 'checkout-heading' }, 'Your plans are set.'),
        el('p', { className: 'muted' }, `Your booking for ${event.title} is confirmed.`),
        el('p', { className: 'reference-label' }, 'BOOKING REFERENCE'),
        el('p', { className: 'booking-reference' }, paidBooking.reference),
        el('a', { className: 'button button-secondary', href: '/' }, 'Back to events'),
      ]));
    } catch (error) {
      feedback.textContent = error?.error?.message ?? 'Payment did not go through. Please try again.';
      feedback.hidden = false;
      payButton.disabled = false;
    }
  });

  panel.append(
    el('p', { className: 'eyebrow' }, 'CHECKOUT'),
    el('h1', { id: 'checkout-heading' }, 'Finish your booking'),
    el('p', { className: 'muted' }, `${booking.quantity} ticket${booking.quantity === 1 ? '' : 's'} · ${event.title}`),
    el('p', { className: 'checkout-total' }, formatPrice(booking.amountCents)),
    countdown,
    form,
  );
  form.append(paymentLabel, paymentSelect, feedback, payButton);
  content.append(panel);
}

function renderEvent(event) {
  const art = el('div', { className: `event-hero-art art-${event.category.toLowerCase()}`, 'aria-hidden': 'true' }, [
    el('span', { className: 'art-label' }, event.imageLabel),
    el('span', { className: 'art-decoration' }, '✳'),
  ]);
  const details = el('section', { className: 'event-details' }, [
    el('div', { className: 'event-meta' }, [
      el('span', { className: 'category-pill' }, event.category),
      el('span', { className: 'muted' }, event.city),
    ]),
    el('h1', {}, event.title),
    el('p', { className: 'event-lede' }, event.description),
    el('div', { className: 'event-facts' }, [
      el('div', {}, [el('span', { className: 'fact-icon', 'aria-hidden': 'true' }, '◷'), el('span', {}, formatEventDate(event.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }))]),
      el('div', {}, [el('span', { className: 'fact-icon', 'aria-hidden': 'true' }, '⌖'), el('span', {}, `${event.venue}, ${event.city}`)]),
    ]),
  ]);

  const tierInputs = event.tiers.map((tier, index) => {
    const seats = remainingSeats(tier);
    const soldOut = seats === 0;
    const inputId = `tier-${index}`;
    return el('div', { className: `tier-option${soldOut ? ' tier-sold-out' : ''}` }, [
      el('input', { id: inputId, type: 'radio', name: 'tierId', value: tier.id, disabled: soldOut }),
      el('label', { for: inputId }, [
        el('span', { className: 'tier-name' }, tier.name),
        el('span', { className: 'tier-availability' }, soldOut ? 'Sold out' : `${seats} seats left`),
      ]),
      el('span', { className: 'tier-price' }, formatPrice(tier.priceCents)),
    ]);
  });
  const tierFieldset = el('fieldset', { className: 'tier-fieldset' }, [
    el('legend', {}, 'Choose your ticket'),
    el('div', { className: 'tier-list' }, tierInputs),
  ]);
  const quantityInput = el('input', { id: 'ticket-quantity', name: 'quantity', type: 'number', min: 1, max: 10, value: 1, required: true, disabled: true });
  const quantityLabel = el('label', { for: 'ticket-quantity' }, 'Number of tickets');
  const total = el('p', { className: 'ticket-total', 'aria-live': 'polite' }, 'Choose a ticket to see your total');
  const submit = el('button', { className: 'button button-primary button-wide', type: 'submit', disabled: true }, 'Reserve seats');
  const bookingForm = el('form', { className: 'ticket-form' }, [
    tierFieldset,
    el('div', { className: 'quantity-field' }, [quantityLabel, quantityInput]),
    total,
    submit,
    el('p', { className: 'fine-print' }, 'Your seats are held for two minutes at checkout.'),
  ]);

  const selectedTier = () => event.tiers.find((tier) => tier.id === bookingForm.elements.tierId.value);
  const refreshTotal = () => {
    const tier = selectedTier();
    if (!tier) {
      quantityInput.disabled = true;
      submit.disabled = true;
      total.textContent = 'Choose a ticket to see your total';
      return;
    }
    const maximum = Math.min(10, remainingSeats(tier));
    quantityInput.disabled = false;
    quantityInput.max = String(maximum);
    quantityInput.value = String(Math.min(Math.max(1, Number(quantityInput.value) || 1), maximum));
    submit.disabled = maximum < 1;
    total.textContent = `Total · ${formatPrice(tier.priceCents * Number(quantityInput.value))}`;
  };
  bookingForm.addEventListener('change', refreshTotal);
  quantityInput.addEventListener('input', refreshTotal);
  bookingForm.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();
    pageMessage.hidden = true;
    const tier = selectedTier();
    const quantity = Number(quantityInput.value);
    if (!tier || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10 || quantity > remainingSeats(tier)) {
      showMessage('Choose a valid number of seats still available.');
      return;
    }
    submit.disabled = true;
    try {
      const booking = await createBooking({ tierId: tier.id, quantity });
      renderCheckout(booking, event);
    } catch (error) {
      submit.disabled = false;
      showMessage(error?.error?.message ?? 'We could not reserve those seats. Please try again.');
    }
  });

  const ticketPanel = el('aside', { className: 'ticket-panel', 'aria-label': 'Choose tickets' }, [
    el('p', { className: 'eyebrow' }, 'MAKE IT YOURS'),
    el('h2', {}, 'Tickets'),
    bookingForm,
  ]);
  content.replaceChildren(art, el('div', { className: 'event-layout' }, [details, ticketPanel]));
}

const eventId = new URLSearchParams(window.location.search).get('id');
if (!eventId) {
  showMessage('This event link is missing its event ID. Please choose an event from the list.');
} else {
  getEvent(eventId).then(renderEvent).catch((error) => {
    showMessage(error?.error?.message ?? 'We could not find this event.');
    content.replaceChildren(el('a', { className: 'button button-secondary', href: '/' }, 'Browse events'));
  });
}
