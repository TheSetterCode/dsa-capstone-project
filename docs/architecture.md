# Build 3 architecture

## Layers

```mermaid
flowchart TD
  Client --> Routes
  Routes --> Services
  Services --> DomainRules
  Services --> Repositories
  Repositories --> Database
```

- **Routes/HTTP** may translate HTTP requests and responses; they may not contain business rules or access the database directly.
- **Services** may coordinate domain rules and repositories; they may not depend on HTTP request/response details.
- **Domain rules** may validate and enforce business behavior; they may not perform I/O or depend on services, repositories, or HTTP.
- **Repositories** may read and write stored data; they may not decide business policy or depend on routes.

## Data model

```mermaid
erDiagram
  USERS ||--o{ BOOKINGS : makes
  EVENTS ||--|{ TICKET_TIERS : offers
  EVENTS ||--o{ BOOKINGS : receives
  TICKET_TIERS ||--o{ BOOKINGS : reserves
  USERS {
    string id
    string name
    string email
  }
  EVENTS {
    string id
    string title
    string city
    string venue
    string date
    string status
  }
  TICKET_TIERS {
    string id
    string event_id
    string name
    integer price_cents
    integer capacity
    integer sold
  }
  BOOKINGS {
    string id
    string user_id
    string event_id
    string tier_id
    integer quantity
    integer total_cents
    string status
  }
```

## Booking life cycle

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> paid
  pending --> cancelled
  paid --> checked_in
  paid --> refunded
  paid --> cancelled
  cancelled --> [*]
  refunded --> [*]
  checked_in --> [*]
```
