import { getDatabase } from '../db/connection.js';

function eventFromRow(row) {
  if (!row) return null;
  return {
    id: row.id, organizerUserId: row.organizer_user_id, title: row.title, name: row.title,
    city: row.city, venue: row.venue, date: row.date, startsAt: row.date,
    status: row.status, createdAt: row.created_at,
  };
}

function tierFromRow(row) {
  if (!row) return null;
  return {
    id: row.id, eventId: row.event_id, name: row.name, priceCents: row.price_cents,
    capacity: row.capacity, sold: row.sold, seatsLeft: row.capacity - row.sold,
  };
}

function bookingFromRow(row) {
  if (!row) return null;
  return {
    id: row.id, reference: row.reference, userId: row.user_id, eventId: row.event_id,
    tierId: row.tier_id, attendeeName: row.attendee_name, quantity: row.quantity,
    totalCents: row.total_cents, status: row.status, createdAt: row.created_at,
    paidAt: row.paid_at, cancelledAt: row.cancelled_at,
  };
}

export function createSQLiteRepository(database = getDatabase()) {
  const ensureUser = database.prepare(`
    INSERT INTO users (id, name, email, created_at, role) VALUES (?, ?, ?, ?, 'attendee')
    ON CONFLICT(id) DO NOTHING
  `);

  return {
    async createUser(user) {
      database.prepare('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(user.id, user.name, user.email, user.passwordHash, user.role, user.createdAt ?? new Date().toISOString());
      return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
    },
    async getUser(id) {
      const row = database.prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE id = ?').get(id);
      return row ? { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash, role: row.role, createdAt: row.created_at } : null;
    },
    async getUserByEmail(email) {
      const row = database.prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?').get(email);
      return row ? { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash, role: row.role, createdAt: row.created_at } : null;
    },
    async listUsers() { return database.prepare('SELECT id, name, email, role, created_at FROM users').all(); },
    async createEvent(event) {
      const userId = event.organizerUserId ?? 'seed-organizer';
      ensureUser.run(userId, userId, `${userId}@local.test`, new Date().toISOString());
      database.prepare(`
        INSERT INTO events (id, organizer_user_id, title, city, venue, date, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(event.id, userId, event.title ?? event.name, event.city, event.venue, event.date ?? event.startsAt, event.status, event.createdAt);
      return eventFromRow(database.prepare('SELECT * FROM events WHERE id = ?').get(event.id));
    },
    async getEvent(id) { return eventFromRow(database.prepare('SELECT * FROM events WHERE id = ?').get(id)); },
    async listEvents() { return database.prepare('SELECT * FROM events').all().map(eventFromRow); },
    async updateEvent(event) {
      const result = database.prepare('UPDATE events SET status = ?, title = ?, city = ?, venue = ?, date = ? WHERE id = ?')
        .run(event.status, event.title ?? event.name, event.city, event.venue, event.date ?? event.startsAt, event.id);
      return Number(result.changes) ? this.getEvent(event.id) : null;
    },
    async createTier(tier) {
      database.prepare(`
        INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
      return tierFromRow(database.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(tier.id));
    },
    async getTier(id) { return tierFromRow(database.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(id)); },
    async listTiers(eventId) {
      const rows = eventId === undefined
        ? database.prepare('SELECT * FROM ticket_tiers').all()
        : database.prepare('SELECT * FROM ticket_tiers WHERE event_id = ?').all(eventId);
      return rows.map(tierFromRow);
    },
    async updateTier(tier) {
      const result = database.prepare('UPDATE ticket_tiers SET name = ?, price_cents = ?, capacity = ?, sold = ? WHERE id = ?')
        .run(tier.name, tier.priceCents, tier.capacity, tier.sold, tier.id);
      return Number(result.changes) ? this.getTier(tier.id) : null;
    },
    async reserveTickets(tierId, quantity) {
      const result = database.prepare(
        'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity',
      ).run(quantity, tierId, quantity);
      return Number(result.changes) === 1;
    },
    async createBooking(booking) {
      const userId = booking.userId ?? 'seed-attendee';
      ensureUser.run(userId, userId, `${userId}@local.test`, new Date().toISOString());
      database.prepare(`
        INSERT INTO bookings (id, reference, user_id, event_id, tier_id, attendee_name, quantity, total_cents, status, created_at, paid_at, cancelled_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(booking.id, booking.reference, userId, booking.eventId, booking.tierId, booking.attendeeName,
        booking.quantity, booking.totalCents, booking.status, booking.createdAt, booking.paidAt ?? null, booking.cancelledAt ?? null);
      return bookingFromRow(database.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id));
    },
    async getBookingByReference(reference) {
      return bookingFromRow(database.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
    },
    async listBookings(userId) {
      const rows = userId === undefined
        ? database.prepare('SELECT * FROM bookings').all()
        : database.prepare('SELECT * FROM bookings WHERE user_id = ?').all(userId);
      return rows.map(bookingFromRow);
    },
    async updateBooking(booking) {
      const result = database.prepare(`
        UPDATE bookings SET status = ?, paid_at = ?, cancelled_at = ? WHERE id = ?
      `).run(booking.status, booking.paidAt ?? null, booking.cancelledAt ?? null, booking.id);
      return Number(result.changes) ? this.getBookingByReference(booking.reference) : null;
    },
  };
}
