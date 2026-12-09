export function createMemoryRepository() {
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const users = new Map();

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
  };
}
