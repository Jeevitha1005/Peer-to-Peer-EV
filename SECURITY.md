# Plugo — Security (audit 2026-10-25)

## What is protected, and how
| Area | Protection |
|---|---|
| Login | Email OTP only: 6 digits, HMAC-hashed, 10-min expiry, 5 wrong tries per code, 5 codes/hour per email and 20/hour per IP (DB counts), 60 s resend gap. Developer tab only for `DEVELOPER_EMAILS`. |
| Sessions | 32-byte random token, only its SHA-256 stored; cookie `plugo_session` httpOnly, SameSite=Lax, Secure on https, 7-day expiry. Logout deletes the DB row; a role change (seed) deletes the user's sessions. |
| Roles & ownership | Every route checks the role, then ownership in the service (booking's driver, listing's/booking's provider). Someone else's booking, listing, photo, payment or report → 404, never 403. |
| Developer console | `/dev/**` and `/api/dev/**` need role DEVELOPER **and** the email still in `DEVELOPER_EMAILS`, re-checked on every request. Seed, reset, simulate and test-photo also need `DEV_TOOLS_ENABLED=true`. |
| CSRF | Every non-GET goes through `handle()`: Origin host must equal `x-forwarded-host`/`Host`; `Sec-Fetch-Site: cross-site` is refused. |
| Input | Zod on every body and query (string lengths, array sizes, enums, 12-digit UTR, uuid ids); JSON bodies ≤ 128 KB, uploads ≤ 6 MB (413 otherwise). |
| Rate limits | UTR 5/hour per driver (+20/hour per IP, every attempt counts), bookings 10/hour per driver, reports 5/day per driver, address search 1/s to Nominatim with a 3-deep queue (429 beyond). |
| Money | The server computes every amount; nothing is confirmed without a matched trusted bank email or the provider's explicit click (`transition()` only). |
| Email links | 32-byte tokens, SHA-256 stored, 24 h, single use (atomic), bound to the booking's provider; one click also retires the sibling link; reuse shows "This link was already used". |
| Uploads | Real file type from magic bytes (JPEG/PNG/WebP), ≥ 720 px, ≤ 5 MB, EXIF/GPS/XMP stripped on the server (and by the browser resize), random uuid file names. |
| Privacy | Before CONFIRMED: only approximate (~500 m) coordinates, no building/street, no access instructions, no provider email. No internal user ids in public responses; UTRs visible only to that booking's driver, provider and developers. |
| Headers | CSP (self + OSM tiles + Supabase Storage), nosniff, Referrer-Policy strict-origin-when-cross-origin, X-Frame-Options DENY, Permissions-Policy geolocation/camera self only, no X-Powered-By. |
| Logs | Ids only; a central mask rewrites any email (`j***@domain`), 12-digit UTR (`********1234`) or long token (`[token]`) that slips into a log line. OTPs print only with `AUTH_DEV_SHOW_OTP=true`. |
| Secrets & DB | `.env` is gitignored and was never committed (`git log --all -p -- .env` is empty). RLS is enabled on all 14 app tables and on `_prisma_migrations`; the service-role key is server-only. |

## Known limitations (honest)
- **No KYC by design:** a provider is an email + UPI ID. Trust comes from completed-booking ratings, reports and the payee-name check, not identity checks.
- **In-memory rate limits** (UTR, geo queue) reset when the server restarts and assume one web process.
- **CSP allows `'unsafe-inline'` scripts** (Next bootstrap without nonces), so it limits where content loads from but is a weak XSS defence. React escaping is the main defence.
- **Requests without an Origin header are allowed** (scripts such as the smoke test); a browser-based CSRF still needs Origin or Sec-Fetch-Site, which modern browsers send.
- **The size cap uses Content-Length;** a chunked upload without it is parsed before the 5 MB file check.
- **Demo hosting:** the laptop, Cloudflare quick tunnel and a personal Gmail are single points of failure; anyone with the tunnel URL can reach the public pages.
- **Bank-alert trust** relies on Gmail's DMARC result and a sender-domain allow-list; a compromised provider inbox could forward fake alerts.
- **`DATABASE_URL` still uses Supabase's Direct host** (TLS, but IPv6-only); the Session pooler URI is recommended.
- **No audit of PostGIS's `spatial_ref_sys`** (owned by Supabase, not ours; it holds only public reference data).
