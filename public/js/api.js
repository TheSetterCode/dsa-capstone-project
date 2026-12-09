import { getToken } from './session.js';

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = getToken();
  if (auth && token) headers.authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(path, {
      method, headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw { error: { code: 'NETWORK_ERROR', message: 'Could not reach the server. Check that it is running.' } };
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw data.error ? data : { error: { code: 'HTTP_ERROR', message: 'The request could not be completed.' } };
  return data;
}

export function signup(details) { return request('/api/auth/signup', { method: 'POST', body: details, auth: false }); }
export function login(credentials) { return request('/api/auth/login', { method: 'POST', body: credentials, auth: false }); }
export function getMe() { return request('/api/auth/me'); }

export function listEvents(criteria = {}) {
  const params = new URLSearchParams();
  for (const key of ['q', 'city', 'from', 'to', 'maxPriceCents', 'onlyAvailable']) {
    if (criteria[key] !== undefined && criteria[key] !== '') params.set(key, String(criteria[key]));
  }
  if (criteria.sortBy) params.set('sortBy', criteria.sortBy);
  const query = params.size ? `?${params}` : '';
  return request(`/api/events${query}`, { auth: false });
}

export function getEvent(id) { return request(`/api/events/${encodeURIComponent(id)}`, { auth: false }); }
export function createBooking({ tierId, quantity }) { return request('/api/bookings', { method: 'POST', body: { tierId, quantity } }); }
export function pay(reference, paymentToken) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, { method: 'POST', body: { paymentToken } });
}
export function listMyBookings() { return request('/api/bookings'); }
export function getMyBooking(reference) { return request(`/api/bookings/${encodeURIComponent(reference)}`); }
export function getTicketCode(reference) { return request(`/api/bookings/${encodeURIComponent(reference)}/ticket-token`); }
export function checkInTicket({ eventId, code }) { return request('/api/checkin', { method: 'POST', body: { eventId, code } }); }
export function getRefundPreview(reference) { return request(`/api/bookings/${encodeURIComponent(reference)}/refund-preview`); }
export function cancelBooking(reference) { return request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST', body: {} }); }
export function joinWaitlist({ tierId, quantity = 1 }) { return request('/api/waitlist', { method: 'POST', body: { tierId, quantity } }); }
export function listWaitlistOffers() { return request('/api/waitlist/offers'); }
export function acceptWaitlistOffer(id) { return request(`/api/waitlist/${encodeURIComponent(id)}/accept`, { method: 'POST', body: {} }); }
export function createEvent(details) { return request('/api/events', { method: 'POST', body: details }); }
export function addTier(eventId, details) { return request(`/api/events/${encodeURIComponent(eventId)}/tiers`, { method: 'POST', body: details }); }
export function publishEvent(eventId) { return request(`/api/events/${encodeURIComponent(eventId)}/publish`, { method: 'POST', body: {} }); }
export function unpublishEvent(eventId) { return request(`/api/events/${encodeURIComponent(eventId)}/unpublish`, { method: 'POST', body: {} }); }
