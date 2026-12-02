# AI log

## Build 1

- **Asked:** Create the terminal-only domain core for events, ticket tiers, bookings, a FIFO waitlist, reference lookup, a demo, and a lookup benchmark using plain JavaScript ES modules and Node built-ins.
- **Returned:** Added the domain modules, demo, benchmark, and npm scripts. Booking validation happens before inventory changes, and references are indexed in a `Map`.
- **Review and changes:** Ran `npm run demo` and `npm run benchmark`. The demo showed the sold-out refusal, cancellation, and next waitlisted attendee; the benchmark found all 500 references and showed `Map.get` faster in this run. No changes were needed after these checks.
