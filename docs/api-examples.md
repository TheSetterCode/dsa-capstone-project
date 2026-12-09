# Ticketly API examples

Start the server after choosing a private JWT secret of at least 32 characters. In PowerShell:

```powershell
$env:JWT_SECRET = "replace-this-with-your-own-long-random-secret-value"
npm start
```

These examples use `curl` in a Bash-like terminal. First create accounts and copy the returned tokens and IDs into `ORGANIZER_TOKEN`, `ATTENDEE_TOKEN`, `EVENT_ID`, `TIER_ID`, and `BOOKING_REFERENCE` as each step directs.

## 1. Create an organizer account

```sh
curl -i -X POST http://localhost:3000/api/auth/signup \
  -H 'content-type: application/json' \
  -d '{"name":"Event Host","email":"host@example.com","password":"change-this-password","role":"organizer"}'
```

Copy `token` from the response into `ORGANIZER_TOKEN`.

## 2. Create an attendee account

```sh
curl -i -X POST http://localhost:3000/api/auth/signup \
  -H 'content-type: application/json' \
  -d '{"name":"Ticket Buyer","email":"buyer@example.com","password":"change-this-password","role":"attendee"}'
```

Copy its `token` into `ATTENDEE_TOKEN`.

## 3. Check the signed-in account

```sh
curl -i http://localhost:3000/api/auth/me -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

## 4. Create an event

```sh
curl -i -X POST http://localhost:3000/api/events \
  -H 'content-type: application/json' -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Main Hall","date":"2026-12-12T17:00:00.000Z"}'
```

Copy the returned event `id` into `EVENT_ID`.

## 5. Add a ticket tier

```sh
curl -i -X POST "http://localhost:3000/api/events/$EVENT_ID/tiers" \
  -H 'content-type: application/json' -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"name":"General","priceCents":500000,"capacity":100}'
```

Copy the returned tier `id` into `TIER_ID`.

## 6. Publish the event

```sh
curl -i -X POST "http://localhost:3000/api/events/$EVENT_ID/publish" \
  -H "Authorization: Bearer $ORGANIZER_TOKEN"
```

## 7. Search events

```sh
curl -i 'http://localhost:3000/api/events?q=tech&city=lagos&sortBy=price&maxPriceCents=600000'
```

## 8. Book tickets

```sh
curl -i -X POST http://localhost:3000/api/bookings \
  -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"tierId":"'"$TIER_ID"'","quantity":2}'
```

Copy the returned booking `reference` into `BOOKING_REFERENCE`.

## 9. Pay for the booking

```sh
curl -i -X POST "http://localhost:3000/api/bookings/$BOOKING_REFERENCE/pay" \
  -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"paymentToken":"tok_success"}'
```

Use `tok_declined` to simulate a declined payment. No card number is sent to or handled by the mock gateway.

## 10. View your bookings

```sh
curl -i http://localhost:3000/api/bookings -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

## 11. Cancel an unpaid booking

```sh
curl -i -X POST "http://localhost:3000/api/bookings/$BOOKING_REFERENCE/cancel" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

For a paid booking, ask for its refund amount first, then confirm cancellation:

```sh
curl -i "http://localhost:3000/api/bookings/$BOOKING_REFERENCE/refund-preview" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
curl -i -X POST "http://localhost:3000/api/bookings/$BOOKING_REFERENCE/cancel" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

Join a waitlist after a ticket tier sells out, list your live offers, and accept an offer before its deadline:

```sh
curl -i -X POST http://localhost:3000/api/waitlist \
  -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"tierId":"'"$TIER_ID"'","quantity":1}'
curl -i http://localhost:3000/api/waitlist/offers \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
curl -i -X POST "http://localhost:3000/api/waitlist/$OFFER_ID/accept" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

Accepting an offer creates a pending booking; its seats remain reserved and it can be paid using the normal payment endpoint.
