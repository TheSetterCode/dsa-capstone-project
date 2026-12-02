# AI log

## Build 1

- **Asked:** Create the terminal-only domain core for events, ticket tiers, bookings, a FIFO waitlist, reference lookup, a demo, and a lookup benchmark using plain JavaScript ES modules and Node built-ins.
- **Returned:** Added the domain modules, demo, benchmark, and npm scripts. Booking validation happens before inventory changes, and references are indexed in a `Map`.
- **Review and changes:** Ran `npm run demo` and `npm run benchmark`. The demo showed the sold-out refusal, cancellation, and next waitlisted attendee; the benchmark found all 500 references and showed `Map.get` faster in this run. No changes were needed after these checks.

## Build 2

- **Asked:** Add stable merge sort, event publishing and summaries, pure event search/filter/sort functions, and acceptance-criteria tests with `node:test`.
- **S04 criteria used:** (1) Publishing an event with a ticket tier makes it public. (2) Publishing without a tier fails with `INVALID_STATE` and leaves it a draft. (3) Unpublishing returns it to draft and hides it from the public list while keeping it in the organizer list.
- **Returned:** Added merge sort, event search, publishing/unpublishing and event summaries, plus tests for S02, S03, S04, S05 and S06. Booking now requires a published event and creates a pending booking, so the demo publishes before booking.
- **Review and changes:** The first test run exposed incorrect expected results in tests for events without tiers; corrected those expectations and made price filters exclude no-tier events. `npm test` then passed all tests.
