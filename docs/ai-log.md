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

## Build 3

- **Asked:** Document the layers/data/state flow, add the booking state machine, and build a small Node HTTP router/server with static files and consistent errors.
- **Returned:** Added architecture diagrams, the explicit booking transition map, route matching, health and API error responses, safe static-file resolution, server configuration, and HTTP/state-machine tests.
- **Review and changes:** A traversal test initially expected a 403, but WHATWG URL parsing normalized the encoded traversal before routing and safely returned 404. Updated the assertion to require that traversal never returns a file successfully. No stack traces are returned to clients.

## Build 4

- **Asked:** Add an in-memory repository, event and booking services, a mock payment gateway, REST routes, curl examples, and real-server API tests.
- **Returned:** Added async repository methods, services that reuse domain inventory/search/state rules, routes for events and bookings, a card-number-free mock gateway, examples and API tests.
- **Review and changes:** `npm test` passed all 48 tests, including real HTTP requests covering event setup, search, booking, payment decline/retry, ownership, repeat payment rejection, cancellation and returned seats. No unresolved rule from the prompt.

## Build 5, phase 1

- **Asked:** Move the existing API repository to SQLite, add the constrained schema, persistent server database, seed script, and a simultaneous 50-person last-seat demo. Keep the known race unfixed in this phase.
- **Returned:** Added `node:sqlite` connection/schema, a SQLite repository implementing the existing repository methods, production server wiring, an idempotent seed script, and a fresh-database oversell demonstration.
- **Review and changes:** `npm run seed` created the sample event. `npm run oversell` reproduced the race: 50 bookings succeeded for one seat while the stored sold counter remained 1. Added `data/` to `.gitignore` so the local database file is not committed. The atomic inventory fix remains for phase 2.

## Build 5, phase 2

- **Asked:** Fix overselling inside SQLite with one conditional seat-reservation statement, test 50 simultaneous bookings, and show results before and after.
- **Returned:** Added `reserveTickets` to both repository implementations. SQLite uses one `UPDATE ... SET sold = sold + ? ... AND sold + ? <= capacity`; the service uses the affected-row result before saving the booking.
- **Review and changes:** `npm test` passed all 49 tests. The new oversell test gets exactly one success and 49 `SOLD_OUT` responses. The demo now compares the unsafe flow (50 successes for 1 seat) with the fixed flow (1 success, 49 rejected). No unresolved rules.

## Build 6

- **Asked:** Add an accessible no-framework event browsing and checkout website backed by mock data through a small API module.
- **Returned:** Added home and event pages, safe DOM helpers, mock events/API, responsive styling, ticket selection, a two-minute countdown and retryable mock payment decline.
- **Review and changes:** Kept all event-provided values as text nodes/textContent; the page modules call `api.js` and do not call `fetch`. Prices are formatted in one shared function. No unresolved rules.

## Build 7

- **Asked:** Add password-based signup/login, signed bearer tokens, role and ownership checks, and real browser pages for login, ticket history, and organizer event creation.
- **Returned:** Added scrypt password hashing, HS256 token verification, auth routes and guards, repository user methods, SQLite user migration, organizer ownership checks, attendee-only booking access, and browser pages that call the API module.
- **Review and changes:** Replaced the old `x-user-id` examples and API tests with bearer-token flows. Public signup is limited to attendee and organizer roles so an unauthenticated visitor cannot make a staff account. `npm test` passed all 52 tests, including the new signup/login, invalid and expired token, role authorization, and cross-user privacy tests.

## Build 8

- **Asked:** Add a controllable clock, refund rules, safe paid cancellation, timed FIFO waitlist offers, unpaid booking expiry, and matching browser controls.
- **Returned:** Added the refund policy, clock, repository compare-and-set transactions, persisted waitlist entries and seat-holding offers, waitlist API routes, a directly testable maintenance job and a server interval, and refund/waitlist controls in the website.
- **Review and changes:** Added tests for refund boundaries, repeated cancellation, FIFO order, offer expiry and pass-on, unpaid hold expiry, paid-booking maintenance safety, and SQLite's concurrent cancellation and seat-hold behavior. `npm test` passed all 65 tests after the final API and UI changes. The prompt did not specify durations, so the implementation uses a 15-minute unpaid hold and a 5-minute waitlist offer. The course brief mentions a debugging exercise, but its separate exercise file was not supplied.
