import { createBooking, getEvent, joinWaitlist, pay } from '../api.js';
import { getUser } from '../session.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const target = document.querySelector('#event-content');
const message = document.querySelector('#event-message');
const eventId = new URLSearchParams(location.search).get('id');
let holdTimer;

function say(text, error = false) {
  message.textContent = text;
  message.className = error ? 'message message-error' : 'message';
}

function ticketPage(event) {
  document.title = `${event.title} · Ticketly`;
  const tiers = event.tiers ?? [];
  const available = (tier) => tier.available ?? tier.availableTickets ?? Math.max(0, tier.capacity - tier.sold);
  const choices = tiers.map((tier, index) => {
    const left = available(tier);
    const inputId = `tier-${index}`;
    const radio = el('input', { id: inputId, name: 'tierId', type: 'radio', value: tier.id, disabled: left < 1, checked: index === tiers.findIndex((item) => available(item) > 0) && left > 0 });
    const contents = [
      radio,
      el('label', { htmlFor: inputId }, [el('span', { className: 'tier-name' }, tier.name), el('span', { className: 'tier-availability' }, left ? `${left} seats left` : 'Sold out')]),
      el('span', { className: 'tier-price' }, formatPrice(tier.priceCents)),
    ];
    if (left < 1) contents.push(el('button', { className: 'button button-secondary waitlist-button', type: 'button', onClick: async () => {
      if (getUser()?.role !== 'attendee') { say('Sign in with an attendee account to join the waitlist.', true); return; }
      try {
        await joinWaitlist({ tierId: tier.id, quantity: 1 });
        say(`You joined the waitlist for ${tier.name}.`);
      } catch (error) { say(error.error?.message ?? 'Could not join the waitlist.', true); }
    } }, 'Join waitlist'));
    return el('div', { className: `tier-option${left < 1 ? ' tier-sold-out' : ''}` }, contents);
  });
  const form = el('form', { className: 'ticket-panel' }, [
    el('h2', {}, 'Choose tickets'),
    el('fieldset', { className: 'tier-fieldset' }, [el('legend', {}, 'Ticket type'), el('div', { className: 'tier-list' }, choices)]),
    el('div', { className: 'quantity-field' }, [el('label', { htmlFor: 'quantity' }, 'Quantity'), el('input', { id: 'quantity', name: 'quantity', type: 'number', min: 1, max: 10, value: 1, required: true })]),
    el('button', { className: 'button button-primary button-wide', type: 'submit', disabled: !choices.length || !tiers.some((tier) => available(tier) > 0) }, 'Continue to checkout'),
  ]);
  const quantityInput = form.elements.quantity;
  function updateQuantityLimit() {
    const selectedTier = tiers.find((tier) => tier.id === form.elements.tierId.value);
    const maximum = Math.min(10, selectedTier ? available(selectedTier) : 10);
    quantityInput.max = String(maximum);
    if (Number(quantityInput.value) > maximum) quantityInput.value = String(maximum || 1);
  }
  form.querySelectorAll('input[name="tierId"]').forEach((radio) => radio.addEventListener('change', updateQuantityLimit));
  updateQuantityLimit();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (getUser()?.role !== 'attendee') { say('Please sign in with an attendee account to book tickets.', true); return; }
    const tierId = new FormData(form).get('tierId');
    const quantity = Number(form.elements.quantity.value);
    if (!tierId || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) { say('Choose an available ticket and a quantity from 1 to 10.', true); return; }
    const tier = tiers.find((item) => item.id === tierId);
    if (!tier || quantity > available(tier)) { say('That tier does not have enough seats left.', true); return; }
    try {
      const result = await createBooking({ tierId, quantity });
      const booking = result.booking ?? result;
      showCheckout(event, tier, booking, quantity);
    } catch (error) { say(error.error?.message ?? 'Could not reserve tickets.', true); }
  });
  return el('div', {}, [
    el('div', { className: 'event-hero-art art-ideas' }, el('span', { className: 'art-label' }, event.title)),
    el('div', { className: 'event-layout' }, [
      el('section', { className: 'event-details' }, [el('p', { className: 'eyebrow' }, event.city ?? ''), el('h1', {}, event.title), el('p', { className: 'event-lede' }, event.description ?? ''), el('div', { className: 'event-facts' }, [el('div', {}, formatEventDate(event.date ?? event.startsAt)), el('div', {}, `${event.venue ?? ''} · ${event.city ?? ''}`)])]),
      form,
    ]),
  ]);
}

function showCheckout(event, tier, booking, quantity) {
  const deadline = Date.now() + 15 * 60 * 1000;
  const countdown = el('p', { className: 'countdown', role: 'status' });
  function update() {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    countdown.textContent = seconds ? `Seats held for ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'The seat hold has expired.';
    if (!seconds) countdown.className = 'countdown countdown-expired';
  }
  clearInterval(holdTimer);
  holdTimer = setInterval(update, 1000);
  update();
  const form = el('form', { className: 'payment-form' }, [
    el('label', { htmlFor: 'mock-card' }, 'Mock payment result'),
    el('select', { id: 'mock-card', name: 'paymentToken' }, [el('option', { value: 'tok_success' }, 'Successful test card'), el('option', { value: 'tok_declined' }, 'Declined test card')]),
    el('button', { className: 'button button-primary button-wide', type: 'submit' }, 'Pay now'),
  ]);
  const card = el('section', { className: 'checkout-panel' }, [el('p', { className: 'eyebrow' }, 'CHECKOUT'), el('h1', {}, event.title), el('p', { className: 'muted' }, `${tier.name} · ${quantity} ticket${quantity === 1 ? '' : 's'}`), el('p', { className: 'checkout-total' }, formatPrice(tier.priceCents * quantity)), countdown, el('p', { className: 'reference-label' }, 'BOOKING REFERENCE'), el('p', { className: 'booking-reference' }, booking.reference), form]);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await pay(booking.reference, new FormData(form).get('paymentToken'));
      clearInterval(holdTimer);
      card.replaceChildren(el('p', { className: 'success-mark' }, '✓'), el('p', { className: 'eyebrow' }, 'YOU’RE BOOKED'), el('h1', {}, 'Your plans are set.'), el('p', { className: 'muted' }, `Booking reference ${booking.reference}`), el('a', { className: 'button button-primary', href: '/tickets.html' }, 'View my tickets'));
    } catch (error) {
      say(error.error?.message ?? 'Payment did not work. Try again.', true);
      button.disabled = false;
    }
  });
  target.replaceChildren(card);
}

if (!eventId) say('No event was selected.', true);
else getEvent(eventId).then((result) => { target.replaceChildren(ticketPage(result.event ?? result)); }).catch((error) => say(error.error?.message ?? 'Could not load this event.', true));
