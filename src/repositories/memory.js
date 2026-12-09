export function createMemoryRepository() {
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const users = new Map();
  const waitlistEntries = new Map();

  return {
    async createUser(user) {
      if ([...users.values()].some((saved) => saved.email === user.email)) return null;
      users.set(user.id, structuredClone(user));
      return structuredClone({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt });
    },
    async getUser(id) { const value = users.get(id); return value ? structuredClone(value) : null; },
    async getUserByEmail(email) { const value = [...users.values()].find((user) => user.email === email); return value ? structuredClone(value) : null; },
    async createEvent(event) { events.set(event.id, structuredClone(event)); return structuredClone(event); },
    async getEvent(id) { const value = events.get(id); return value ? structuredClone(value) : null; },
    async listEvents() { return [...events.values()].map((value) => structuredClone(value)); },
    async updateEvent(event) { if (!events.has(event.id)) return null; events.set(event.id, structuredClone(event)); return structuredClone(event); },
    async createTier(tier) { tiers.set(tier.id, structuredClone(tier)); return structuredClone(tier); },
    async getTier(id) { const value = tiers.get(id); return value ? structuredClone(value) : null; },
    async listTiers(eventId) { return [...tiers.values()].filter((tier) => eventId === undefined || tier.eventId === eventId).map((value) => structuredClone(value)); },
    async updateTier(tier) { if (!tiers.has(tier.id)) return null; tiers.set(tier.id, structuredClone(tier)); return structuredClone(tier); },
    async reserveTickets(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold + quantity > tier.capacity) return false;
      tier.sold += quantity;
      return true;
    },
    async createBooking(booking) { bookings.set(booking.id, structuredClone(booking)); return structuredClone(booking); },
    async getBookingByReference(reference) { const value = [...bookings.values()].find((booking) => booking.reference === reference); return value ? structuredClone(value) : null; },
    async listBookings(userId) { return [...bookings.values()].filter((booking) => userId === undefined || booking.userId === userId).map((value) => structuredClone(value)); },
    async updateBooking(booking) { if (!bookings.has(booking.id)) return null; bookings.set(booking.id, structuredClone(booking)); return structuredClone(booking); },
    async transitionBookingAndReleaseSeats({ bookingId, expectedStatus, status, refundCents = 0, cancelledAt }) {
      const booking = bookings.get(bookingId);
      if (!booking || booking.status !== expectedStatus) return null;
      const tier = tiers.get(booking.tierId);
      if (!tier || tier.sold < booking.quantity) throw new Error('Inventory is inconsistent while releasing booking seats');
      // Both mutations happen synchronously: the compare-and-set winner frees seats once.
      tier.sold -= booking.quantity;
      booking.status = status;
      booking.refundCents = refundCents;
      booking.cancelledAt = cancelledAt;
      return structuredClone(booking);
    },
    async createWaitlistEntry(entry) {
      const tier = tiers.get(entry.tierId);
      if (!tier || tier.sold < tier.capacity) return { error: 'NOT_SOLD_OUT' };
      const duplicate = [...waitlistEntries.values()].some((saved) => saved.userId === entry.userId && saved.tierId === entry.tierId && ['WAITING', 'OFFERED'].includes(saved.status));
      if (duplicate) return null;
      waitlistEntries.set(entry.id, structuredClone(entry));
      return structuredClone(entry);
    },
    async getWaitlistEntry(id) { const value = waitlistEntries.get(id); return value ? structuredClone(value) : null; },
    async listWaitlistEntries(tierId, statuses = ['WAITING', 'OFFERED']) {
      return [...waitlistEntries.values()]
        .filter((entry) => (tierId === undefined || entry.tierId === tierId) && statuses.includes(entry.status))
        .sort((left, right) => left.joinedAt.localeCompare(right.joinedAt))
        .map((value) => structuredClone(value));
    },
    async listWaitlistOffersForUser(userId) {
      return [...waitlistEntries.values()].filter((entry) => entry.userId === userId && entry.status === 'OFFERED').map((value) => structuredClone(value));
    },
    async offerNextWaitlistEntry(tierId, now, expiresAt) {
      const entry = [...waitlistEntries.values()]
        .filter((saved) => saved.tierId === tierId && saved.status === 'WAITING')
        .sort((left, right) => left.joinedAt.localeCompare(right.joinedAt))[0];
      const tier = tiers.get(tierId);
      if (!entry || !tier || tier.capacity - tier.sold < entry.quantity) return null;
      tier.sold += entry.quantity;
      entry.status = 'OFFERED';
      entry.offeredAt = now;
      entry.offerExpiresAt = expiresAt;
      return structuredClone(entry);
    },
    async expireWaitlistOffer(id, now) {
      const entry = waitlistEntries.get(id);
      if (!entry || entry.status !== 'OFFERED' || Date.parse(entry.offerExpiresAt) > Date.parse(now)) return null;
      const tier = tiers.get(entry.tierId);
      if (!tier || tier.sold < entry.quantity) throw new Error('Inventory is inconsistent while expiring a waitlist offer');
      tier.sold -= entry.quantity;
      entry.status = 'EXPIRED';
      return structuredClone(entry);
    },
    async acceptWaitlistOffer(id, userId, now, booking) {
      const entry = waitlistEntries.get(id);
      if (!entry || entry.userId !== userId) return { kind: 'NOT_FOUND' };
      if (entry.status !== 'OFFERED') return { kind: 'INVALID_STATE' };
      if (Date.parse(entry.offerExpiresAt) <= Date.parse(now)) return { kind: 'OFFER_EXPIRED' };
      entry.status = 'ACCEPTED';
      bookings.set(booking.id, structuredClone(booking));
      return { kind: 'ACCEPTED', booking: structuredClone(booking), entry: structuredClone(entry) };
    },
    async checkInBooking(reference, eventId, checkedInAt) {
      const booking = [...bookings.values()].find((value) => value.reference === reference);
      if (!booking || booking.status !== 'PAID' || booking.eventId !== eventId) return null;
      booking.status = 'CHECKED_IN';
      booking.checkedInAt = checkedInAt;
      return structuredClone(booking);
    },
  };
}
