import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouter } from './router.js';
import { DomainError } from '../domain/errors.js';
import { createMemoryRepository } from '../repositories/memory.js';
import { createSQLiteRepository } from '../repositories/sqlite.js';
import { createMockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { addEventTier, createEvent, publishEvent, searchPublishedEvents, unpublishEvent } from '../services/eventService.js';
import { cancelPendingBooking, createBooking, getBookingForUser, getRefundPreview, listBookingsForUser, payForBooking, DEFAULT_BOOKING_HOLD_MS } from '../services/bookingService.js';
import { acceptWaitlistOffer, joinWaitlist, listOffersForUser } from '../services/waitlistService.js';
import { DEFAULT_OFFER_DURATION_MS } from '../services/seatService.js';
import { systemClock } from '../lib/clock.js';
import { createAuthService } from '../services/authService.js';
import { requireRole, requireUser } from './guards.js';
import { registerAuthRoutes } from '../routes/auth.js';
import { createRateLimiter } from '../lib/rateLimit.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { createTicketCode, admitTicket } from '../services/checkinService.js';

const publicDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
]);

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new DomainError('Request body is too large', 'PAYLOAD_TOO_LARGE');
  }
  try { return raw.length ? JSON.parse(raw) : {}; }
  catch { throw new DomainError('Request body must contain valid JSON', 'BAD_JSON'); }
}

async function serveStatic(pathname, response) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { throw new DomainError('Malformed URL path', 'VALIDATION'); }
  const relative = decoded.replace(/^\/+/, '') || 'index.html';
  const filePath = path.resolve(publicDirectory, relative);
  if (filePath !== publicDirectory && !filePath.startsWith(`${publicDirectory}${path.sep}`)) {
    throw new DomainError('Path is outside the public directory', 'FORBIDDEN');
  }
  let info;
  try { info = await stat(filePath); }
  catch (error) { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false; throw error; }
  const resolved = await import('node:fs/promises').then(({ realpath }) => realpath(filePath));
  const realPublic = await import('node:fs/promises').then(({ realpath }) => realpath(publicDirectory));
  if (resolved !== realPublic && !resolved.startsWith(`${realPublic}${path.sep}`)) throw new DomainError('Path is outside the public directory', 'FORBIDDEN');
  if (info.isDirectory()) return serveStatic(`${relative.replace(/\\/g, '/')}/index.html`, response);
  const body = await readFile(resolved);
  response.writeHead(200, { 'content-type': mimeTypes.get(path.extname(resolved).toLowerCase()) ?? 'application/octet-stream' });
  response.end(body);
  return true;
}

export function createApp(options = {}) {
  return createApiServer({ repository: createSQLiteRepository(), ...options });
}

export function createApiServer({
  repository = createMemoryRepository(), paymentGateway = createMockPaymentGateway(),
  clock = systemClock, holdDurationMs = DEFAULT_BOOKING_HOLD_MS,
  offerDurationMs = DEFAULT_OFFER_DURATION_MS,
  ticketTokenSecret = process.env.TICKET_TOKEN_SECRET,
} = {}) {
  const router = createRouter();
  const loginLimiter = createRateLimiter({ limit: 10, windowMs: 15 * 60 * 1000 });
  const checkinLimiter = createRateLimiter({ limit: 20, windowMs: 60 * 1000 });
  const authService = createAuthService(repository);
  registerAuthRoutes(router, authService);
  router.add('GET', '/health', () => ({ status: 200, body: { status: 'ok' } }));
  router.add('POST', '/api/events', async ({ request }) => {
    const user = requireRole(await requireUser(request, authService), 'organizer');
    const event = await createEvent(repository, request.body, user.id);
    return { status: 201, body: event };
  });
  router.add('POST', '/api/events/:id/tiers', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'organizer');
    const tier = await addEventTier(repository, params.id, request.body, user.id);
    return { status: 201, body: tier };
  });
  router.add('POST', '/api/events/:id/publish', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'organizer');
    const event = await publishEvent(repository, params.id, user.id);
    return { status: 200, body: event };
  });
  router.add('POST', '/api/events/:id/unpublish', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'organizer');
    const event = await unpublishEvent(repository, params.id, user.id);
    return { status: 200, body: event };
  });
  router.add('GET', '/api/events', async ({ request }) => {
    const params = new URL(request.url, 'http://localhost').searchParams;
    const criteria = {};
    for (const key of ['q', 'city', 'from', 'to']) if (params.has(key)) criteria[key] = params.get(key);
    if (params.has('maxPriceCents')) criteria.maxPriceCents = Number(params.get('maxPriceCents'));
    if (params.has('onlyAvailable')) {
      const value = params.get('onlyAvailable');
      criteria.onlyAvailable = value === 'true' ? true : value === 'false' ? false : value;
    }
    const events = await searchPublishedEvents(repository, criteria, params.get('sortBy') ?? 'date');
    return { status: 200, body: { events } };
  });
  router.add('GET', '/api/events/:id', async ({ params }) => {
    const events = await searchPublishedEvents(repository, { q: undefined }, 'date');
    const event = events.find((item) => item.id === params.id);
    if (!event) throw new DomainError('Event was not found', 'NOT_FOUND');
    return { status: 200, body: event };
  });
  router.add('POST', '/api/bookings', async ({ request }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const booking = await createBooking(repository, { ...request.body, userId: user.id });
    return { status: 201, body: booking };
  });
  router.add('GET', '/api/bookings', async ({ request }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const bookings = await listBookingsForUser(repository, user.id);
    return { status: 200, body: { bookings } };
  });
  router.add('GET', '/api/bookings/:reference', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const booking = await getBookingForUser(repository, params.reference, user.id);
    return { status: 200, body: booking };
  });
  router.add('GET', '/api/bookings/:reference/ticket-token', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const code = await createTicketCode(repository, params.reference, user.id, { secret: ticketTokenSecret, issuedAt: Math.floor(clock.now().getTime() / 1000) });
    return { status: 200, body: { code } };
  });
  router.add('POST', '/api/checkin', async ({ request }) => {
    const staff = requireRole(await requireUser(request, authService), 'staff');
    const result = await admitTicket(repository, { ...request.body, role: staff.role }, { secret: ticketTokenSecret, now: clock.now() });
    return { status: 200, body: result };
  });
  router.add('POST', '/api/bookings/:reference/pay', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    if (!['tok_success', 'tok_declined'].includes(request.body?.paymentToken)) {
      throw new DomainError('A valid mock payment token is required', 'VALIDATION');
    }
    const booking = await payForBooking(repository, paymentGateway, params.reference, user.id, {
      decline: request.body?.paymentToken === 'tok_declined', clock, holdDurationMs, offerDurationMs,
    });
    return { status: 200, body: booking };
  });
  router.add('POST', '/api/bookings/:reference/cancel', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const booking = await cancelPendingBooking(repository, params.reference, user.id, { paymentGateway, clock, offerDurationMs });
    return { status: 200, body: booking };
  });
  router.add('GET', '/api/bookings/:reference/refund-preview', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    return { status: 200, body: await getRefundPreview(repository, params.reference, user.id, { clock }) };
  });
  router.add('POST', '/api/waitlist', async ({ request }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const entry = await joinWaitlist(repository, { ...request.body, userId: user.id }, { clock });
    return { status: 201, body: entry };
  });
  router.add('GET', '/api/waitlist/offers', async ({ request }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    return { status: 200, body: { offers: await listOffersForUser(repository, user.id) } };
  });
  router.add('POST', '/api/waitlist/:id/accept', async ({ request, params }) => {
    const user = requireRole(await requireUser(request, authService), 'attendee');
    const booking = await acceptWaitlistOffer(repository, params.id, user.id, { clock, offerDurationMs });
    return { status: 201, body: booking };
  });

  return createServer(async (request, response) => {
    applySecurityHeaders(response);
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      const ip = request.socket.remoteAddress ?? 'unknown';
      if (request.method === 'POST' && pathname === '/api/auth/login' && !loginLimiter.consume(ip)) {
        throw new DomainError('Too many login attempts. Try again later.', 'RATE_LIMITED');
      }
      if (request.method === 'POST' && pathname === '/api/checkin' && !checkinLimiter.consume(ip)) {
        throw new DomainError('Too many check-in attempts. Try again later.', 'RATE_LIMITED');
      }
      if (request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH') {
        request.body = await readJson(request);
      }
      const result = await router.dispatch(request);
      if (result !== null) {
        sendJson(response, result.status ?? 200, result.body ?? {});
        return;
      }
      if (pathname.startsWith('/api/')) {
        sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'API route was not found' } });
        return;
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        const found = await serveStatic(pathname, response);
        if (found) return;
      }
      sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Resource was not found' } });
    } catch (error) {
      const status = error.code === 'BAD_JSON' || error.code === 'VALIDATION' || error.code === 'INVALID' ? 400
        : error.code === 'PAYLOAD_TOO_LARGE' ? 413
          : error.code === 'FORBIDDEN' ? 403
        : error.code === 'NOT_FOUND' ? 404
          : error.code === 'UNAUTHENTICATED' || error.code === 'INVALID_CREDENTIALS' ? 401
              : error.code === 'EMAIL_TAKEN' || error.code === 'DUPLICATE_SCAN' ? 409
              : error.code === 'RATE_LIMITED' ? 429
              : ['INVALID_TRANSITION', 'INVALID_STATE', 'EVENT_STARTED', 'BOOKING_EXPIRED', 'OFFER_EXPIRED', 'NOT_SOLD_OUT', 'ALREADY_ON_WAITLIST', 'REFUND_DECLINED'].includes(error.code) ? 409
                : error.code === 'PAYMENT_DECLINED' ? 402 : 500;
      const code = error instanceof DomainError ? error.code : 'INTERNAL_ERROR';
      const message = error instanceof DomainError ? error.message : 'Internal server error';
      if (!response.headersSent) sendJson(response, status, { error: { code, message } });
      else response.destroy();
    }
  });
}
