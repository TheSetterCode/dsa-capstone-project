import { createEvent, addTier, publishEvent } from '../api.js';
import { getToken, getUser, clearSession } from '../session.js';
const form = document.querySelector('#organizer-form');
const message = document.querySelector('#organizer-message');
if (!getToken()) location.replace('/login.html');
else if (getUser()?.role !== 'organizer') {
  message.className = 'message message-error';
  message.textContent = 'This page is for organizer accounts. Sign in with an organizer account.';
  form.hidden = true;
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  message.textContent = 'Creating your event…';
  const fields = Object.fromEntries(new FormData(form));
  try {
    const created = await createEvent({ title: fields.title, description: fields.description, city: fields.city, venue: fields.venue, date: new Date(fields.date).toISOString() });
    const event = created.event ?? created;
    const tierResult = await addTier(event.id, { name: fields.tierName, priceCents: Number(fields.price) * 100, capacity: Number(fields.capacity) });
    await publishEvent(event.id);
    const tier = tierResult.tier ?? tierResult;
    message.className = 'message message-success';
    message.textContent = 'Your event is published.';
    const link = document.createElement('a');
    link.href = `/event.html?id=${encodeURIComponent(event.id)}`;
    link.textContent = 'View the event';
    message.append(' ', link);
    form.reset();
  } catch (error) {
    if (error.error?.code === 'UNAUTHENTICATED') { clearSession(); location.replace('/login.html'); return; }
    message.className = 'message message-error';
    message.textContent = error.error?.message ?? 'Could not create the event.';
  } finally { button.disabled = false; }
});
