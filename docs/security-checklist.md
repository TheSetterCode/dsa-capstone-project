# Security checklist

- Login tokens and ticket QR tokens use separate HMAC secrets; both secrets stay in environment variables and are excluded from Git.
- A ticket QR contains only a booking reference and issue time. The signature detects edited or invented codes.
- Check-in is available to staff roles only. The database changes a paid booking to checked in with one conditional `UPDATE`, so simultaneous scans have one winner.
- Cancelled, refunded, wrong-event, and already-used tickets are rejected. Duplicate responses include the first check-in time.
- Login and check-in attempts are limited by the connecting IP address. Security response headers set a same-origin script policy, block MIME sniffing, and control referrers.
- User supplied text is rendered as text, not HTML; public files are served only from the `public/` directory.
