const events = [
  {
    id: 'evt-lagos-jazz', title: 'Lagos After Hours: Live Jazz', city: 'Lagos', venue: 'The Palm Courtyard',
    date: '2027-01-16T18:30:00.000Z', status: 'published', category: 'MUSIC',
    description: 'An easygoing evening of live jazz, good food and the city after dark.',
    imageLabel: 'Jazz night', tiers: [
      { id: 'tier-jazz-general', name: 'General entry', priceCents: 250000, capacity: 80, sold: 34 },
      { id: 'tier-jazz-front', name: 'Front row', priceCents: 450000, capacity: 24, sold: 24 },
    ],
  },
  {
    id: 'evt-abuja-design', title: 'Make Things: Design Meetup', city: 'Abuja', venue: 'The Workshop, Wuse 2',
    date: '2027-01-22T09:00:00.000Z', status: 'published', category: 'IDEAS',
    description: 'A hands-on morning for curious makers, designers and people who like solving problems.',
    imageLabel: 'Creative workshop', tiers: [
      { id: 'tier-design-standard', name: 'Standard pass', priceCents: 120000, capacity: 60, sold: 18 },
      { id: 'tier-design-student', name: 'Student pass', priceCents: 60000, capacity: 20, sold: 8 },
    ],
  },
  {
    id: 'evt-lagos-food', title: 'Small Plates, Big Stories', city: 'Lagos', venue: 'Lekki Arts Kitchen',
    date: '2027-02-06T15:00:00.000Z', status: 'published', category: 'FOOD',
    description: 'Meet the cooks behind Lagos kitchens and taste the stories behind their favourite dishes.',
    imageLabel: 'Food stories', tiers: [
      { id: 'tier-food-tasting', name: 'Tasting seat', priceCents: 380000, capacity: 32, sold: 10 },
    ],
  },
  {
    id: 'evt-ibadan-comedy', title: 'Laugh Lines: A Comedy Night', city: 'Ibadan', venue: 'Cocoa House Studio',
    date: '2027-02-13T19:00:00.000Z', status: 'published', category: 'COMEDY',
    description: 'Fresh sets from sharp local comics and a few stories you will repeat tomorrow.',
    imageLabel: 'Comedy night', tiers: [
      { id: 'tier-comedy-general', name: 'General entry', priceCents: 180000, capacity: 90, sold: 42 },
    ],
  },
];

export function readEvents() {
  return structuredClone(events);
}

export function readEvent(id) {
  const event = events.find((item) => item.id === id);
  return event ? structuredClone(event) : null;
}

export function updateTierSold(tierId, amount) {
  const tier = events.flatMap((event) => event.tiers).find((item) => item.id === tierId);
  if (tier) tier.sold += amount;
}
