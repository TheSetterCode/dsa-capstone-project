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
    paidAt: row.paid_at, cancelledAt: row.cancelled_at, refundCents: row.refund_cents ?? 0,
    checkedInAt: row.checked_in_at ?? null,
  };
}

function waitlistFromRow(row) {
  if (!row) return null;
  return { id: row.id, userId: row.user_id, tierId: row.tier_id, quantity: row.quantity,
    status: row.status, joinedAt: row.joined_at, offeredAt: row.offered_at ?? null,
    offerExpiresAt: row.offer_expires_at };
}

export function createSQLiteRepository(database = getDatabase()) {
  const ensureUser = database.prepare(`
    INSERT INTO users (id, name, email, created_at, role) VALUES (?, ?, ?, ?, 'attendee')
    ON CONFLICT(id) DO NOTHING
  `);

  function withTransaction(work) {
    database.exec('BEGIN IMMEDIATE');
    try { const value = work(); database.exec('COMMIT'); return value; }
    catch (error) { database.exec('ROLLBACK'); throw error; }
  }

  function insertBooking(booking) {
    const userId = booking.userId ?? 'seed-attendee';
    ensureUser.run(userId, userId, `${userId}@local.test`, new Date().toISOString());
    database.prepare(`INSERT INTO bookings (id, reference, user_id, event_id, tier_id, attendee_name, quantity, total_cents, status, created_at, paid_at, cancelled_at, refund_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(booking.id, booking.reference, userId, booking.eventId, booking.tierId, booking.attendeeName,
        booking.quantity, booking.totalCents, booking.status, booking.createdAt, booking.paidAt ?? null,
        booking.cancelledAt ?? null, booking.refundCents ?? 0);
  }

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
      insertBooking(booking);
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
    async transitionBookingAndReleaseSeats({ bookingId, expectedStatus, status, refundCents = 0, cancelledAt }) {
      return withTransaction(() => {
        const changed = database.prepare('UPDATE bookings SET status = ?, refund_cents = ?, cancelled_at = ? WHERE id = ? AND status = ?')
          .run(status, refundCents, cancelledAt, bookingId, expectedStatus);
        if (Number(changed.changes) !== 1) return null;
        const booking = database.prepare('SELECT tier_id, quantity FROM bookings WHERE id = ?').get(bookingId);
        const released = database.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?')
          .run(booking.quantity, booking.tier_id, booking.quantity);
        if (Number(released.changes) !== 1) throw new Error('Inventory is inconsistent while releasing booking seats');
        return bookingFromRow(database.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId));
      });
    },
    async createWaitlistEntry(entry) {
      try {
        return withTransaction(() => {
          const tier = database.prepare('SELECT sold, capacity FROM ticket_tiers WHERE id = ?').get(entry.tierId);
          if (!tier || tier.sold < tier.capacity) return { error: 'NOT_SOLD_OUT' };
          database.prepare("INSERT INTO waitlist_entries (id, user_id, tier_id, quantity, status, joined_at, offer_expires_at) VALUES (?, ?, ?, ?, 'WAITING', ?, NULL)")
            .run(entry.id, entry.userId, entry.tierId, entry.quantity, entry.joinedAt);
          return waitlistFromRow(database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(entry.id));
        });
      } catch (error) {
        if (String(error.code).startsWith('SQLITE_CONSTRAINT')) return null;
        throw error;
      }
    },
    async getWaitlistEntry(id) { return waitlistFromRow(database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id)); },
    async listWaitlistEntries(tierId, statuses = ['WAITING', 'OFFERED']) {
      const rows = tierId === undefined
        ? database.prepare('SELECT * FROM waitlist_entries ORDER BY joined_at, rowid').all()
        : database.prepare('SELECT * FROM waitlist_entries WHERE tier_id = ? ORDER BY joined_at, rowid').all(tierId);
      return rows.map(waitlistFromRow).filter((entry) => statuses.includes(entry.status));
    },
    async listWaitlistOffersForUser(userId) {
      return database.prepare("SELECT * FROM waitlist_entries WHERE user_id = ? AND status = 'OFFERED' ORDER BY joined_at, rowid")
        .all(userId).map(waitlistFromRow);
    },
    async offerNextWaitlistEntry(tierId, now, expiresAt) {
      return withTransaction(() => {
        const row = database.prepare("SELECT * FROM waitlist_entries WHERE tier_id = ? AND status = 'WAITING' ORDER BY joined_at, rowid LIMIT 1").get(tierId);
        if (!row) return null;
        const reserved = database.prepare('UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity')
          .run(row.quantity, tierId, row.quantity);
        if (Number(reserved.changes) !== 1) return null;
        const changed = database.prepare("UPDATE waitlist_entries SET status = 'OFFERED', offered_at = ?, offer_expires_at = ? WHERE id = ? AND status = 'WAITING'")
          .run(now, expiresAt, row.id);
        if (Number(changed.changes) !== 1) throw new Error('Waitlist entry changed while creating an offer');
        return waitlistFromRow(database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(row.id));
      });
    },
    async expireWaitlistOffer(id, now) {
      return withTransaction(() => {
        const row = database.prepare("SELECT * FROM waitlist_entries WHERE id = ? AND status = 'OFFERED' AND offer_expires_at <= ?").get(id, now);
        if (!row) return null;
        const changed = database.prepare("UPDATE waitlist_entries SET status = 'EXPIRED' WHERE id = ? AND status = 'OFFERED' AND offer_expires_at <= ?").run(id, now);
        if (Number(changed.changes) !== 1) return null;
        const released = database.prepare('UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?')
          .run(row.quantity, row.tier_id, row.quantity);
        if (Number(released.changes) !== 1) throw new Error('Inventory is inconsistent while expiring a waitlist offer');
        return waitlistFromRow(database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id));
      });
    },
    async acceptWaitlistOffer(id, userId, now, booking) {
      return withTransaction(() => {
        const row = database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id);
        if (!row || row.user_id !== userId) return { kind: 'NOT_FOUND' };
        if (row.status !== 'OFFERED') return { kind: 'INVALID_STATE' };
        if (row.offer_expires_at <= now) return { kind: 'OFFER_EXPIRED' };
        const changed = database.prepare("UPDATE waitlist_entries SET status = 'ACCEPTED' WHERE id = ? AND user_id = ? AND status = 'OFFERED' AND offer_expires_at > ?")
          .run(id, userId, now);
        if (Number(changed.changes) !== 1) return { kind: 'OFFER_EXPIRED' };
        insertBooking(booking);
        return { kind: 'ACCEPTED', booking: bookingFromRow(database.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id)) };
      });
    },
    async checkInBooking(reference, eventId, checkedInAt) {
      const changed = database.prepare("UPDATE bookings SET status = 'CHECKED_IN', checked_in_at = ? WHERE reference = ? AND event_id = ? AND status = 'PAID'")
        .run(checkedInAt, reference, eventId);
      if (Number(changed.changes) !== 1) return null;
      return bookingFromRow(database.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
    },
  };
}
