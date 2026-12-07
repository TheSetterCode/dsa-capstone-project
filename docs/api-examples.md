# Build 4 API examples

Start the server with `npm start`. These examples use `curl` from a Bash-like terminal. The `x-user-id` header temporarily identifies the caller until login is added in Build 7.

## 1. Create an event

```sh
curl -i -X POST http://localhost:3000/api/events \
  -H 'content-type: application/json' -H 'x-user-id: organizer-1' \
  -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Main Hall","date":"2026-12-12T17:00:00.000Z"}'
```

Copy the returned event `id` into `EVENT_ID` below.

## 2. Add a ticket tier

```sh
curl -i -X POST "http://localhost:3000/api/events/$EVENT_ID/tiers" \
  -H 'content-type: application/json' -H 'x-user-id: organizer-1' \
  -d '{"name":"General","priceCents":500000,"capacity":100}'
```

Copy the returned tier `id` into `TIER_ID`.

## 3. Publish the event

```sh
curl -i -X POST "http://localhost:3000/api/events/$EVENT_ID/publish" \
  -H 'x-user-id: organizer-1'
```

## 4. Search events

```sh
curl -i 'http://localhost:3000/api/events?q=tech&city=lagos&sortBy=price&maxPriceCents=600000'
```

## 5. Create a booking

```sh
curl -i -X POST http://localhost:3000/api/bookings \
  -H 'content-type: application/json' -H 'x-user-id: attendee-1' \
  -d '{"tierId":"'"$TIER_ID"'","quantity":2}'
```

Copy the returned booking `reference` into `BOOKING_REFERENCE`.

## 6. Pay for the booking

```sh
curl -i -X POST "http://localhost:3000/api/bookings/$BOOKING_REFERENCE/pay" \
  -H 'content-type: application/json' -H 'x-user-id: attendee-1' \
  -d '{"decline":false}'
```

To simulate a decline, set `decline` to `true`. No card number is sent to or handled by the mock gateway.

## 7. Cancel an unpaid booking

Create another booking, then cancel its reference before paying:

```sh
curl -i -X POST "http://localhost:3000/api/bookings/$BOOKING_REFERENCE/cancel" \
  -H 'x-user-id: attendee-1'
```
