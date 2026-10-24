# ARCHITECTURE.md — Plugo (EV Charging Spot Sharing, College Demo)

> System design for **Plugo**, a peer-to-peer EV charging spot sharing website for India (scooters and cars).
> Read with `PLAYBOOK.md` (rules, build order, token budget). This file = WHAT to build. PLAYBOOK = HOW and IN WHAT ORDER.
> **Status: built (Phases 0–12).** Phase 12 (client feedback) is folded into the sections below. Current verification status: `STATUS.md`.

---

## 0. One-Paragraph Summary

A **single Next.js website** that runs on the student's **laptop**. People who own an EV charger or parking spot (**Charging Providers**) list it with their **UPI ID**. EV drivers (**Users**) find a spot on a map, pick a time slot, and pay the provider **directly by UPI**. Then they enter the **12-digit UTR**. The booking is confirmed in one of two ways: **automatically**, when the server reads the bank's credit-alert email from Gmail over IMAP and finds that UTR and amount, or **manually**, when the provider clicks "Payment received". All messages go by **email only** (Gmail SMTP with an app password). The data lives in **Supabase** (free Postgres + PostGIS + Storage). For the demo, the laptop is exposed to the internet with a **free Cloudflare quick tunnel**. **Total cost: ₹0. No credit card anywhere.**

---

## 1. Scope

### 1.1 In scope (build all of this)
1. Email-OTP login with 3 roles: **User**, **Charging Provider**, **Developer** (hidden).
2. Provider profile: name, **UPI ID**, payee name (exactly as the UPI app shows it), city. (The old optional bank-account last-4 field was removed.)
3. Provider listings: title, **full address** (building name/number, street & area, landmark, city, state, pincode), **exact lat/lng** (pin, typed, or GPS), **car sockets** and **scooter charging points** (0–20 each, ≥ 1 total), car connector types (only if there are car sockets), **total capacity in watts**, **₹3–₹10 per hour**, open hours/days, access instructions, photos: **≥ 1 building + ≥ 1 charging-station photo** (≤ 3 each, short side ≥ 720 px). Listings missing any of these are kept but hidden from search and booking until completed.
4. Map search for nearby listings (PostGIS `ST_DWithin`, **radius up to 50 km**) for the **vehicle type the driver must choose (Scooter / Car)**: a scooter search never shows car-only chargers. Search any city/area, plus a "Travelling? chargers in …" **other-city row**. Location stays approximate until the booking is confirmed.
5. Slot picker in 30-minute steps, bookings of 30–240 minutes. **Each booking holds one socket**; a start is offered while any socket of that vehicle type is free. No double booking per socket (database exclusion constraint).
6. Direct UPI payment: QR code, `upi://pay` button, and a "Copy UPI ID" button.
7. UTR submission (exactly 12 digits; the same UTR can never be used twice).
8. **Auto-verification**: a background worker reads bank alert emails over Gmail IMAP and matches the UTR and amount.
9. **Manual verification**: the provider confirms or rejects from the dashboard, or with one-click links in the email.
10. Every notification sent by email (Gmail SMTP), queued through an outbox table.
11. Automatic jobs: expire unpaid bookings, expire unverified bookings, complete finished bookings.
12. Hidden Developer console: system status, data tables, email log, bank-alert log, parser tester, "simulate bank alert", and seed/reset.
13. A polished, animated, responsive UI that works on a phone browser.
14. Demo hosting: `localhost`, or the laptop exposed through `cloudflared tunnel --url`.
15. **Trust without KYC:** 1–5 star **ratings only from drivers of COMPLETED bookings** (one per booking), provider stats, listing checks, a "Trusted provider" badge, and a "check the UPI name before you pay" warning.
16. **Provider reports:** the booking's driver can report a problem (reason + details); developers review them in `/dev/reports`. 3+ OPEN reports quietly hide the "Trusted provider" badge.
17. **Phone diagnostics page** `/dev/diagnostics` for real-device tests (location, live location, UPI link, camera upload).

### 1.2 Out of scope (do NOT build, do NOT add)
Mobile app (Expo/React Native) · separate backend (NestJS) · KYC / ID checks · admin approval of listings · platform commission / payouts / GST / PDF invoices · phone numbers or SMS · Firebase · Resend or any email provider other than Gmail · Redis/Upstash · Vercel/Render/any cloud hosting · Cloudflare R2 · Sentry · payment gateways · i18n (English only) · open (unverified) reviews · chat · refunds or any money movement inside the app · Storybook/Playwright/Detox.

---

## 2. Zero-Cost Stack (all free, no card)

| Layer | Choice | Free limit that matters | Card? |
|---|---|---|---|
| Runtime | **Node.js 24 LTS** + **pnpm** | — | No |
| Web app (UI + API) | **Next.js 16** (App Router, Route Handlers, Turbopack) + React 19 + TypeScript | Runs on laptop | No |
| Styling / UI | **Tailwind CSS v4** + **shadcn/ui** + **lucide-react** + **sonner** (toasts) | — | No |
| Animation | **Motion** (`motion` package, `import { motion } from "motion/react"`) + **canvas-confetti** | — | No |
| Database | **Supabase Postgres** + **PostGIS** + **btree_gist** (region: Mumbai `ap-south-1`) | 500 MB DB, 2 projects, **pauses after 7 days idle** (restore in dashboard) | No |
| ORM | **Prisma 7** (`prisma-client` generator + `@prisma/adapter-pg`) | — | No |
| File storage | **Supabase Storage** bucket `listing-photos` (public) | 1 GB | No |
| Email send | **Gmail SMTP** via **Nodemailer** (`smtp.gmail.com:465`, app password) | ~500 emails / 24 h | No |
| Email read | **Gmail IMAP** via **imapflow** + **mailparser** (`imap.gmail.com:993`, same app password) | — | No |
| Maps | **Leaflet** + **react-leaflet** + OpenStreetMap tiles | Light use, attribution required | No |
| Geocoding | **Nominatim** (OpenStreetMap), called from our server | Max 1 req/s, **no autocomplete**, send a User-Agent | No |
| QR code | `qrcode` npm | — | No |
| Validation | **Zod 4** | — | No |
| Time | **Luxon** (all slot math in `Asia/Kolkata`) | — | No |
| Background jobs | Separate Node process `src/worker/index.ts` run with **tsx** | — | No |
| Public demo URL | **Cloudflare quick tunnel** (`cloudflared tunnel --url http://localhost:3000`) | 200 in-flight requests, **no SSE**, random URL each run, no account needed | No |
| Tests | **Vitest** (max 2 unit test files + 1 smoke script) | — | No |
| Code hosting | GitHub | Free | No |

**Why the laptop and not Render/Vercel:** Render's free tier blocks outbound ports 465/587, so Gmail SMTP would not work there. Vercel has no always-on process for the IMAP worker. The laptop has neither problem and costs nothing.

---

## 3. System Architecture

```
            Phone / Laptop browser
                     │  HTTPS (random *.trycloudflare.com URL)  or  http://localhost:3000
                     ▼
            ┌──────────────────────┐
            │ Cloudflare quick     │  (free, no account; demo only)
            │ tunnel (cloudflared) │
            └──────────┬───────────┘
                       ▼
 ┌──────────────────── STUDENT LAPTOP ─────────────────────────────┐
 │                                                                 │
 │  Process 1: Next.js server  (`next start`, port 3000)           │
 │   ├─ Pages (Server + Client Components)                         │
 │   ├─ Route Handlers  /api/**   (the REST API)                   │
 │   ├─ proxy.ts  (route guard: cookie present? else → /login)     │
 │   └─ src/server/**  (services: auth, listings, bookings,        │
 │                      payments, email-outbox, geo, storage)      │
 │                                                                 │
 │  Process 2: Worker  (`tsx src/worker/index.ts`)                 │
 │   ├─ every 5 s   : send pending emails from email_outbox        │
 │   ├─ every 20 s  : IMAP poll Gmail → bank_alerts → matcher      │
 │   ├─ every 60 s  : expire PENDING_PAYMENT / PENDING_VERIFICATION│
 │   ├─ every 5 min : CONFIRMED → COMPLETED after end_at           │
 │   └─ every 10 s  : heartbeat → app_state                        │
 │                                                                 │
 │  Process 3 (demo only): scripts/tunnel.ts → runs cloudflared,   │
 │   captures public URL → app_state.public_base_url + prints QR   │
 └───────────┬───────────────────────┬─────────────────────────────┘
             │ Postgres (TLS)        │ SMTP 465 / IMAP 993 (TLS)
             ▼                       ▼
   ┌────────────────────┐    ┌──────────────────────┐
   │ Supabase (free)    │    │ Gmail (one project   │
   │ Postgres+PostGIS   │    │ account, app password)│
   │ Storage (photos)   │    └──────────────────────┘
   └────────────────────┘
```

**Both processes share code** from `src/server/**` and `src/lib/**`. Only the worker sends email and reads IMAP. Route handlers only *insert* outbox rows.

---

## 4. Roles & Login

| Role (DB enum `Role`) | UI label | How they get in | Can do |
|---|---|---|---|
| `USER` | "User" (EV driver) | Login page tab 1 | Search, book, pay, submit UTR, cancel unpaid booking |
| `PROVIDER` | "Charging Provider" | Login page tab 2 | Profile + UPI ID, listings, see bookings, confirm/reject payment, cancel confirmed booking |
| `DEVELOPER` | "Developer" | **Hidden** tab: tap the logo 5 times within 3 s, or open `/login?as=developer`. The email **must** be in `DEVELOPER_EMAILS` | `/dev` console, simulate bank alerts, seed/reset |

Rules:
- **One role per account (email).** The first successful OTP login creates the account with the selected role. Logging in with an existing email under a different tab returns `ROLE_MISMATCH` ("This email is registered as a Charging Provider").
- **Demo tip:** Gmail plus-addressing lets one inbox act as many accounts: `you+user@gmail.com`, `you+provider@gmail.com`.
- **No phone numbers are collected anywhere.** Contact = email only.

### 4.1 OTP rules
- 6 digits from `crypto.randomInt(0, 1_000_000)`, zero-padded.
- Stored as `HMAC-SHA256(AUTH_SECRET, email + ":" + code)` and never in plain text.
- Valid for 10 minutes; at most 5 wrong attempts; resend cooldown of 60 s; at most 5 requests per email per hour (checked by counting `otp_codes` rows, so no Redis is needed).
- `AUTH_DEV_SHOW_OTP=true` also prints the OTP to the server terminal (handy if Gmail is slow during the demo).

### 4.2 Sessions
- After a successful OTP: generate 32 random bytes as the token. Store `sha256(token)` in `sessions` with a 7-day expiry, and set cookie `plugo_session` (httpOnly, `SameSite=Lax`, `path=/`, `Secure` only when the request is HTTPS, i.e. `x-forwarded-proto === "https"`).
- `getSession()` (server) reads the cookie and loads the session and user from the DB. `requireRole(...roles)` throws `UNAUTHENTICATED` or `FORBIDDEN`.
- `proxy.ts` (Next 16 replacement for `middleware.ts`, exports `function proxy`) **only** checks that the cookie exists for `/bookings`, `/provider`, `/dev`, `/onboarding`, and redirects to `/login?next=...` if it doesn't. Real role checks happen in layouts and route handlers.
- CSRF: every non-GET `/api/**` handler checks that the `Origin` host equals the `Host` (or `x-forwarded-host`) header.

### 4.3 Onboarding (first login)
- USER → `/onboarding`: full name (required).
- PROVIDER → `/onboarding`: full name, **UPI ID** (regex `^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$`), UPI payee name, city, optional `account_last4` (`^\d{4}$`, last 4 digits of the bank account linked to that UPI ID; used to strengthen auto-verification).
- A provider cannot create listings until the UPI ID is set (`PROFILE_INCOMPLETE`).

---

## 5. Data Model (Supabase Postgres)

Conventions: `snake_case` tables/columns (Prisma `@map`/`@@map`), `uuid` ids (Prisma `@default(uuid(7))`), all times `timestamptz` in UTC, money as **integer paise** (`Int` is enough; max booking = ₹5,000 = 500000 paise), **no floats for money**.

### 5.1 Tables (14)

**users**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| email | text UNIQUE NOT NULL | lower-cased |
| role | enum `USER`/`PROVIDER`/`DEVELOPER` | |
| full_name | text | |
| upi_vpa | text | providers only |
| upi_payee_name | text | providers only |
| city | text | |
| created_at, updated_at | timestamptz | |

**otp_codes** — id, email, role_requested, code_hash, expires_at, attempts int default 0, consumed_at, ip, created_at. Index (email, created_at).

**sessions** — id, user_id FK, token_hash UNIQUE, expires_at, user_agent, ip, created_at, last_seen_at.

**listings**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| provider_id | uuid FK users | |
| title | text (5–80) | |
| description | text (≤ 600) | |
| building_name | text | building name / house number (required to publish) |
| address_line, landmark, city, state, pincode | text | street & area; landmark optional; `pincode` regex `^\d{6}$` |
| lat, lng | double precision | exact pin (private until CONFIRMED) |
| approx_lat, approx_lng | double precision | rounded to 0.005° grid (~500 m), set in app code |
| location | `geography(Point,4326)` | **filled by trigger** from lat/lng; Prisma: `Unsupported("geography(Point, 4326)")?` |
| car_sockets, scooter_points | int | 0–20 each, sum ≥ 1 (`sockets_ck`) |
| connector_types | enum[] `SOCKET_15A`,`TYPE2`,`CCS2`,`BHARAT_AC001`,`CHADEMO` | car connectors; ≥ 1 only when `car_sockets > 0` |
| power_watts | int | **total** electricity capacity in watts, 500–350000 |
| price_per_hour_paise | int | **300–1000 (₹3–₹10)**, `price_ck` |
| open_minute, close_minute | int | minutes from midnight IST, e.g. 480 = 08:00; close > open |
| open_days | int[] | ISO weekdays 1=Mon … 7=Sun |
| access_instructions | text | shown only after CONFIRMED |
| is_active | bool default true | inactive = hidden from search |
| created_at, updated_at | | |

Indexes: GiST on `location`, btree on `provider_id`.

**listing_photos** — id, listing_id FK (cascade), storage_path, **kind** (`BUILDING`/`CHARGER`), alt_text, sort_order, created_at. Max 3 per kind; publishing needs ≥ 1 of each.

A listing is **complete** (searchable and bookable) only with building, street, city, state, 6-digit pincode, lat/lng, and both photo kinds — one shared function, `listingCompleteness()` in `src/lib/listing-completeness.ts`.

**bookings**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| reference | text UNIQUE | `PLG-` + 6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` |
| listing_id, user_id, provider_id | uuid FK | provider_id copied from listing |
| vehicle_type | text `CAR`/`SCOOTER` | chosen by the driver (text, not an enum, so btree_gist can use it) |
| socket_no | int ≥ 1 | the socket/point the server assigned (first free one) |
| start_at, end_at | timestamptz | `end_at > start_at` |
| duration_minutes | int | 30–240, multiple of 30 |
| amount_paise | int | computed on server only |
| payee_vpa, payee_name | text | **snapshot** of the provider's UPI at booking time |
| status | enum (see §6) | |
| payment_expires_at | timestamptz | created_at + `PAYMENT_WINDOW_MIN` |
| verification_expires_at | timestamptz | set at UTR submit = min(now + `VERIFICATION_TTL_HOURS`, end_at) |
| confirmed_at, confirmed_via | | `confirmed_via` enum `AUTO_BANK_EMAIL`/`PROVIDER_DASHBOARD`/`PROVIDER_EMAIL_LINK` |
| cancelled_by, cancel_reason | | `cancelled_by` enum `USER`/`PROVIDER` |
| completed_at | | |
| version | int default 0 | optimistic locking |
| created_at, updated_at | | |

**booking_events** (append-only audit) — id, booking_id, from_status, to_status, actor_type (`USER`/`PROVIDER`/`SYSTEM`/`DEVELOPER`), actor_id, reason, metadata jsonb, created_at. A trigger blocks UPDATE/DELETE.

**payments**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| booking_id | uuid UNIQUE FK | one UTR per booking |
| utr | char(12) UNIQUE | CHECK `utr ~ '^[0-9]{12}$'` |
| amount_paise | int | copied from booking |
| status | enum `PENDING_VERIFICATION`/`VERIFIED`/`REJECTED`/`EXPIRED` | |
| submitted_at, verified_at | | |
| verified_via | same enum as `confirmed_via` | |
| bank_alert_id | uuid FK nullable | which email proved it |

**bank_alerts** (every email the worker reads, plus simulated ones)
| column | notes |
|---|---|
| id, source (`GMAIL_IMAP`/`SIMULATED`), message_id UNIQUE, imap_uid | |
| from_address, subject, received_at | |
| dmarc_pass bool, from_domain | parsed from Gmail's `Authentication-Results` header |
| forwarded_for | text (from the `X-Forwarded-For` header, if any) |
| trust | enum `BANK_DIRECT`/`BANK_FORWARDED`/`PROVIDER_FORWARDED`/`SIMULATED`/`UNTRUSTED` |
| is_credit bool, amount_paise int, utr_candidates text[], account_last4 text | parser output |
| parse_status | `PARSED`/`NOT_CREDIT`/`NO_UTR`/`NO_AMOUNT`/`ERROR` |
| match_result | `MATCHED`/`AMOUNT_MISMATCH`/`NO_PENDING_PAYMENT`/`PROVIDER_MISMATCH`/`ACCOUNT_MISMATCH`/`TOO_OLD`/`UNTRUSTED`/`SKIPPED` |
| matched_payment_id | FK nullable |
| text_excerpt | first 2,000 chars of the plain text (developer console only) |
| created_by | developer user id for SIMULATED |
| created_at | |

**email_outbox** — id, to_email, template (enum, §9), params jsonb, booking_id nullable, status `PENDING`/`SENT`/`FAILED`, attempts, next_attempt_at, last_error, sent_at, created_at. Index (status, next_attempt_at).

**action_tokens** (one-click email links) — id, token_hash UNIQUE, purpose `CONFIRM_PAYMENT`/`REJECT_PAYMENT`, booking_id, user_id (provider), expires_at (24 h), used_at, created_at.

**reviews** — id, booking_id UNIQUE FK, listing_id FK, rating int (`rating_ck` 1–5), comment (≤ 500), created_at. Only the driver of a **COMPLETED** booking, once.

**provider_reports** — id, booking_id FK, reporter_id FK users, provider_id FK users, reason enum (`PAYEE_NAME_MISMATCH`/`CHARGER_NOT_WORKING`/`NOT_AVAILABLE_AT_SLOT`/`PAYMENT_NOT_ACKNOWLEDGED`/`UNSAFE_SETUP`/`OTHER`), details (`report_details_ck` 10–500 chars), status enum (`OPEN`/`REVIEWED`/`DISMISSED`/`ACTION_TAKEN`), developer_note, created_at, reviewed_at. UNIQUE (booking_id, reporter_id). Allowed for the booking's own driver after a UTR (CONFIRMED, COMPLETED, PAYMENT_REJECTED, EXPIRED) or after cancelling because the UPI name didn't match (that reason only), within 7 days of `end_at`.

**app_state** (key/value) — key text PK, value jsonb, updated_at. Keys: `public_base_url`, `imap_last_uid`, `imap_last_poll_at`, `imap_last_error`, `worker_heartbeat_at`, `imap_poll_now`.

### 5.2 Custom SQL (Prisma cannot express these, so add them by hand to the first migration)

```sql
-- extensions (top of migration)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- fill geography from lat/lng
CREATE OR REPLACE FUNCTION listings_set_location() RETURNS trigger AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_listings_location BEFORE INSERT OR UPDATE OF lat, lng
  ON listings FOR EACH ROW EXECUTE FUNCTION listings_set_location();

-- no double booking (the core DB rule), per socket since Phase 12 (migration 20261024120000_plugo_feedback):
-- two drivers can't hold the same socket of the same vehicle type at overlapping times
ALTER TABLE bookings ADD CONSTRAINT no_overlapping_active_bookings
  EXCLUDE USING gist (listing_id WITH =, vehicle_type WITH =, socket_no WITH =, tstzrange(start_at, end_at, '[)') WITH &&)
  WHERE (status IN ('PENDING_PAYMENT','PENDING_VERIFICATION','CONFIRMED'));

ALTER TABLE bookings ADD CONSTRAINT bookings_time_ck CHECK (end_at > start_at);
ALTER TABLE bookings ADD CONSTRAINT bookings_amount_ck CHECK (amount_paise > 0);
ALTER TABLE bookings ADD CONSTRAINT vehicle_type_ck CHECK (vehicle_type IN ('CAR', 'SCOOTER'));
ALTER TABLE bookings ADD CONSTRAINT socket_no_ck CHECK (socket_no >= 1);
ALTER TABLE payments ADD CONSTRAINT utr_format_ck CHECK (utr ~ '^[0-9]{12}$');
ALTER TABLE listings ADD CONSTRAINT hours_ck CHECK (close_minute > open_minute);
ALTER TABLE listings ADD CONSTRAINT price_ck CHECK (price_per_hour_paise BETWEEN 300 AND 1000);
ALTER TABLE listings ADD CONSTRAINT sockets_ck
  CHECK (car_sockets BETWEEN 0 AND 20 AND scooter_points BETWEEN 0 AND 20 AND car_sockets + scooter_points >= 1);
ALTER TABLE listings ADD CONSTRAINT connectors_ck CHECK (car_sockets = 0 OR cardinality(connector_types) >= 1);
ALTER TABLE reviews ADD CONSTRAINT rating_ck CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE provider_reports ADD CONSTRAINT report_details_ck CHECK (char_length(details) BETWEEN 10 AND 500);

-- append-only audit
CREATE OR REPLACE FUNCTION forbid_change() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'append-only table'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_booking_events_ro BEFORE UPDATE OR DELETE ON booking_events
  FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- block Supabase's public Data API from reading our tables (Prisma connects as owner → bypasses RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;  -- repeat for ALL 14 tables (incl. reviews, provider_reports)
```

Later migrations are created with `--create-only` and reviewed so they never drop these hand-written objects.

`'[)'` means the end time is excluded, so 10:00–11:00 and 11:00–12:00 do **not** overlap.

### 5.3 Search query (raw SQL via `prisma.$queryRaw`)
```sql
SELECT l.id, l.title, l.approx_lat, l.approx_lng, l.price_per_hour_paise,
       l.connector_types, l.power_watts,
       ST_Distance(l.location, ST_MakePoint(${lng}, ${lat})::geography) AS distance_m
FROM listings l
WHERE l.is_active = TRUE
  AND ST_DWithin(l.location, ST_MakePoint(${lng}, ${lat})::geography, ${radiusM})
  AND (${connector}::text IS NULL OR ${connector} = ANY(l.connector_types::text[]))
ORDER BY distance_m
LIMIT 50;
```
Return `distanceKm` **rounded to the nearest 0.5 km** and only the `approx_*` coordinates, so the exact spot cannot be worked out from distances.
Phase 12: the query also takes `vehicle` (`car_sockets > 0` / `scooter_points > 0`; the connector filter applies to cars only), joins the average rating, and drops incomplete listings via `listingCompleteness()`.

---

## 6. Booking State Machine

```
                ┌── user cancels ─────────────────────────► CANCELLED
                │
 create ──► PENDING_PAYMENT ── UTR submitted ──► PENDING_VERIFICATION
                │                                   │   │   │
                └─ 15 min, no UTR ──► EXPIRED ◄─────┘   │   └─ provider "Not received" ──► PAYMENT_REJECTED
                                     (TTL passed)       │
                     bank email matched / provider confirms
                                                        ▼
                                                    CONFIRMED ── end_at passed ──► COMPLETED
                                                        │
                                                        └─ provider cancels ──► CANCELLED
```

| From | To | Trigger | Actor | Side effects |
|---|---|---|---|---|
| — | PENDING_PAYMENT | `POST /api/bookings` | USER | email `BOOKING_CREATED_USER` |
| PENDING_PAYMENT | PENDING_VERIFICATION | `POST /api/bookings/:id/utr` | USER | insert payment; email `PAYMENT_CLAIMED_PROVIDER` (with confirm/reject links); run matcher against existing alerts |
| PENDING_PAYMENT | EXPIRED | `payment_expires_at` passed | SYSTEM | email `BOOKING_EXPIRED_USER` |
| PENDING_PAYMENT | CANCELLED | user cancel | USER | none |
| PENDING_VERIFICATION | CONFIRMED | bank alert matched | SYSTEM | payment VERIFIED; emails `BOOKING_CONFIRMED_USER` + `BOOKING_CONFIRMED_PROVIDER` |
| PENDING_VERIFICATION | CONFIRMED | provider confirm (dashboard / email link) | PROVIDER | same as above |
| PENDING_VERIFICATION | PAYMENT_REJECTED | provider "Not received" | PROVIDER | payment REJECTED; email `PAYMENT_REJECTED_USER` |
| PENDING_VERIFICATION | EXPIRED | `verification_expires_at` passed | SYSTEM | payment EXPIRED; email `BOOKING_EXPIRED_USER` |
| CONFIRMED | COMPLETED | `end_at` passed | SYSTEM | email `BOOKING_COMPLETED_USER` |
| CONFIRMED | CANCELLED | provider cancel (reason required) | PROVIDER | email `BOOKING_CANCELLED_USER` ("the provider will refund you directly on UPI") |

**Implementation rule:** exactly one function changes status, `transition(bookingId, from, to, actor, extra)` in `src/server/bookings/state-machine.ts`. It runs in **one Prisma transaction**:
1. `UPDATE bookings SET status=$to, version=version+1, ... WHERE id=$id AND status=$from`, and if 0 rows changed, throw `INVALID_TRANSITION`.
2. Insert a `booking_events` row.
3. Insert the `email_outbox` rows.

It must also reject any (from, to) pair that is not in the table above.

---

## 7. Pricing & Slots

### 7.1 Price (server only — the client never sends an amount)
```
amount_paise = round_half_up(price_per_hour_paise × duration_minutes / 60)
             = Math.floor((price_per_hour_paise * duration_minutes + 30) / 60)
```
Providers set **₹3–₹10 per hour** (300–1000 paise; Zod + `price_ck`), one price for every socket.
Example: ₹8/h × 90 min → (800 × 90 + 30) / 60 → **1200 paise = ₹12.00**. The **minimum booking** is 30 min at ₹3/h → (300 × 30 + 30) / 60 → **150 paise = ₹1.50**. The platform takes no fee: all of it goes to the provider.

### 7.2 Slots (`GET /api/listings/:id/slots?vehicle=CAR|SCOOTER&date=YYYY-MM-DD`)
Since Phase 12 the steps below run **per socket** of the chosen vehicle type: a start is offered while at least one socket is free (`freeSockets` is returned), and `maxDurationMinutes` is the longest run any single free socket allows. On create, the server tries the free sockets in order and moves to the next one on `23P01`.
1. Treat `date` as a date in IST. If its ISO weekday is not in `open_days`, return `[]`.
2. Build 30-minute starts from `open_minute` up to `close_minute − 30`.
3. Remove starts earlier than `now + BOOKING_LEAD_MIN` (10 min) or later than `now + BOOKING_HORIZON_DAYS` (7 days).
4. Remove starts that fall inside an existing booking whose status is PENDING_PAYMENT, PENDING_VERIFICATION, or CONFIRMED.
5. For each remaining start, compute `maxDurationMinutes`: keep adding 30-minute steps until you hit the close time, the next booking, or `MAX_DURATION_MIN` (240).
6. Return `[{ startAt: ISO, label: "14:30", maxDurationMinutes }]`.

**On create**, re-validate everything on the server: the slot is on the grid, inside open hours, on an open day, within the lead time and horizon, and the duration is valid. Then rely on the **exclusion constraint** as the final guard: catch Postgres error `23P01` and return `409 SLOT_UNAVAILABLE`. If the same user double-clicks, return their existing PENDING_PAYMENT booking for the same listing and start instead of creating a second one.

---

## 8. Payment & Verification (the heart of the project)

### 8.1 Pay
The booking page `/bookings/[id]` in PENDING_PAYMENT shows:
- The amount, the provider's payee name and UPI ID, and a countdown to `payment_expires_at`.
- **QR code** of `upi://pay?pa=<payee_vpa>&pn=<encodeURIComponent(payee_name)>&am=<rupees with 2 decimals>&cu=INR&tn=<reference>` (shown on desktop; scan it with a phone).
- A **"Pay ₹180 with UPI app"** button (the same link; on Android it opens GPay, PhonePe, or Paytm).
- A **"Copy UPI ID"** button. Some UPI apps block payment links to personal UPI IDs. When that happens, the user pays by hand to the copied ID, and the rest of the flow is the same.
- A **payee-name warning**: "Before you pay, check the name. Your UPI app should show <payee_name> for <payee_vpa>. If it shows a different name, don't pay." with the link **"Name doesn't match? Don't pay — report it"**, which cancels the PENDING_PAYMENT booking (cancel reason recorded) and opens the report sheet with `PAYEE_NAME_MISMATCH` preselected.
- Help text: "Find the 12-digit UTR / UPI Ref No. in your UPI app → transaction details (GPay: 'UPI transaction ID')."

### 8.2 Submit UTR
`POST /api/bookings/:id/utr { utr }` does the following:
1. Strip spaces, then check the format against `^[0-9]{12}$` (`UTR_INVALID_FORMAT`).
2. Check that the booking is the caller's and is in PENDING_PAYMENT, and that `now ≤ payment_expires_at` (otherwise `PAYMENT_WINDOW_EXPIRED`).
3. In one transaction: insert the payment (a unique-constraint violation returns `409 UTR_ALREADY_USED`), then transition to PENDING_VERIFICATION.
4. Call `matchPendingPayment(paymentId)` to check whether a matching alert has already arrived.

The page then **polls** `GET /api/bookings/:id` every 5 s. It uses polling and not SSE because quick tunnels don't support SSE. When the status becomes CONFIRMED, it plays the checkmark draw-in and confetti and reveals the address.

### 8.3 Auto-verify from bank alert emails (main path)

**How bank emails reach the project inbox** (`GMAIL_USER`). There are 3 supported ways:

| Mode | Setup | Trust value |
|---|---|---|
| **A. Direct** (simplest demo) | The project Gmail *is* the provider's Gmail that already gets bank alerts. Set `INBOX_OWNER_PROVIDER_EMAIL` to that provider's login email | `BANK_DIRECT` |
| **B. Auto-forward** (recommended for multiple providers) | The provider adds a Gmail filter: `from:(<bank alert address>)` → Forward to the project Gmail. Gmail adds an `X-Forwarded-For` header containing the provider's address and keeps the bank's DKIM signature | `BANK_FORWARDED` |
| **C. Manual forward** | The provider clicks Forward on one alert and sends it to the project Gmail | `PROVIDER_FORWARDED` |

The `/provider/auto-verify` page shows the project inbox address and these steps. Verify the exact `X-Forwarded-For` format once with a real forwarded email in the developer console, then adjust the parser if needed.

**Worker IMAP loop** (`src/worker/imap.ts`, every `IMAP_POLL_SECONDS`=20, skipped if `BANK_ALERT_AUTOVERIFY=false`):
1. Connect with imapflow to `imap.gmail.com:993` (secure), log in as `GMAIL_USER` / `GMAIL_APP_PASSWORD`, and lock `INBOX`.
2. Fetch messages with `uid > app_state.imap_last_uid` (on the very first run, only the last 2 days). Download the source and parse it with `mailparser.simpleParser`.
3. For each message, skip it if its `message_id` already exists. Otherwise:
   - `from_domain` = the domain of the From address. `dmarc_pass` = Gmail's `Authentication-Results` header (from `mx.google.com`) contains `dmarc=pass`.
   - **Trust**:
     - `BANK_DIRECT` / `BANK_FORWARDED`: `dmarc_pass` is true, `from_domain` (or its parent) is in `BANK_SENDER_DOMAINS`, and `X-Forwarded-For` is absent (direct) or present (forwarded).
     - `PROVIDER_FORWARDED`: `dmarc_pass` is true and the From address equals a PROVIDER's email.
     - Anything else is `UNTRUSTED`.
   - **Parse** (`src/server/bank-alerts/parser.ts`, a pure function so it is testable):
     - `text` = plain text, or the HTML with tags stripped; collapse whitespace.
     - `is_credit` = matches `/credited|received|deposited|has been added/i`, and does **not** only match `/debited|spent|sent|paid to/i`.
     - `amount` = first `/(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i` near the credit word, converted to paise.
     - `utr_candidates` = every `/(?<!\d)\d{12}(?!\d)/g`, ordered with candidates within 40 characters after `UPI|Ref|RRN|UTR|reference|txn` first.
     - `account_last4` = `/(?:a\/c|acct|account)[^0-9]{0,15}[Xx*]+(\d{3,4})/i`.
     - If no UTR, `NO_UTR`; if no amount, `NO_AMOUNT`; if it is not a credit, `NOT_CREDIT`.
   - Insert the `bank_alerts` row, then run `matchAlert(alertId)`.
4. Save `imap_last_uid`, `imap_last_poll_at`, and `imap_last_error`, and log out. On error, record it and retry next cycle (never crash the worker).

**Matcher** (`src/server/bank-alerts/matcher.ts`). It runs from both directions: on a new alert, and on a new UTR submission. Every condition must hold:
1. The alert's `trust` is not `UNTRUSTED` (else `UNTRUSTED`) and `is_credit` is true.
2. A payment in `PENDING_VERIFICATION` exists whose `utr` is in `utr_candidates` (else `NO_PENDING_PAYMENT`; the alert is kept so a later UTR submission can still match it).
3. The provider binding holds (else `PROVIDER_MISMATCH`). This stops a user from replaying a genuine credit alert from *their own* bank account:
   - `BANK_DIRECT`: the booking's provider email equals `INBOX_OWNER_PROVIDER_EMAIL`.
   - `BANK_FORWARDED`: `forwarded_for` contains the booking's provider email.
   - `PROVIDER_FORWARDED`: the From address equals the booking's provider email.
   - `SIMULATED`: always passes, but only when `DEV_TOOLS_ENABLED=true`.
4. If both the provider's `account_last4` and the alert's `account_last4` exist, they are equal (else `ACCOUNT_MISMATCH`).
5. `alert.amount_paise === payment.amount_paise` (else `AMOUNT_MISMATCH`, and the booking stays waiting for the provider to confirm by hand).
6. `alert.received_at >= booking.created_at − 10 min` (else `TOO_OLD`).
7. If everything passes: in a transaction, set payment to VERIFIED with `verified_via=AUTO_BANK_EMAIL` and the alert id, set the alert to `MATCHED`, and call `transition(PENDING_VERIFICATION → CONFIRMED, SYSTEM)`.

### 8.4 Manual verify (always available, fallback path)
- **Dashboard:** `/provider` shows a "Payments to check" card with the user's name, amount, UTR, time, and a hint: "Check your bank SMS or app for UTR 412345678901". It has two buttons: **"Payment received — allow booking"** and **"Not received"** (the second asks for a reason).
- **Email link:** `PAYMENT_CLAIMED_PROVIDER` contains two links `/a/<token>`. GET shows a confirm page with a button, and POST `/api/actions/<token>` performs the action. GET never changes data, because email scanners sometimes open links. The token is single-use, valid for 24 h, stored as `sha256(token)`, and no login is needed.

---

## 9. Email (Gmail only)

- Transport: `nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } })`. From: `"${MAIL_FROM_NAME}" <${GMAIL_USER}>`.
- **Request handlers never send mail.** They insert `email_outbox` rows inside the same transaction. The worker sends up to 10 per tick, retrying with backoff of 30 s, 2 min, and 10 min, and gives up after 5 attempts (`FAILED`).
- Templates (`src/server/email/templates.ts`) are plain TS functions returning `{ subject, html, text }`, sharing one HTML layout: green header, white card, button. Links use `getPublicBaseUrl()` = `app_state.public_base_url` ?? `APP_BASE_URL`.

| Template | To | Content |
|---|---|---|
| `LOGIN_OTP` | anyone | 6-digit code, valid 10 min |
| `BOOKING_CREATED_USER` | user | Pay ₹X to UPI ID within 15 min, reference, link |
| `PAYMENT_CLAIMED_PROVIDER` | provider | User says they paid ₹X, UTR ..., **[Payment received] [Not received]** links |
| `BOOKING_CONFIRMED_USER` | user | Confirmed; **exact address, map link, access instructions, provider email** |
| `BOOKING_CONFIRMED_PROVIDER` | provider | Confirmed (auto from bank email / by you), slot, user name |
| `PAYMENT_REJECTED_USER` | user | Provider did not receive the payment; contact them by email |
| `BOOKING_EXPIRED_USER` | user | Expired; slot released |
| `BOOKING_CANCELLED_USER` | user | Provider cancelled + reason; refund will come directly from the provider |
| `BOOKING_COMPLETED_USER` | user | Thanks; receipt summary with UTR |
| `REPORT_RECEIVED_USER` | user | Report received; for refunds contact the provider by email (Plugo holds no money) |
| `REPORT_FILED_PROVIDER` | provider | A driver reported a problem: **reason only, never the details text** |
| `REPORT_FILED_DEVELOPER` | every `DEVELOPER_EMAILS` | Reason, provider, open-report count, link to `/dev/reports` |

---

## 10. API (Next.js Route Handlers under `src/app/api/**`)

All JSON. Errors are always `{ "error": { "code": "SLOT_UNAVAILABLE", "message": "That slot was just taken. Pick another time." } }`, plus an optional `field` (e.g. `"pincode"`) so forms can show the message on the right step. Every input is parsed with a Zod schema from `src/lib/schemas.ts`.

| Method & path | Auth | Body / query | Returns |
|---|---|---|---|
| POST `/api/auth/otp/request` | — | `{ email, role }` | `{ ok, resendAfterSec }` |
| POST `/api/auth/otp/verify` | — | `{ email, role, code }` | sets cookie; `{ user, next }` |
| POST `/api/auth/logout` | any | — | `{ ok }` |
| GET `/api/me` · PATCH `/api/me` | any | `{ fullName, upiVpa?, upiPayeeName?, city? }` | user |
| GET `/api/listings/nearby` | — | `lat,lng,radiusKm(1–50, default 5),vehicle(CAR\|SCOOTER, required),connector?` | `[{ id,title,city,approxLat,approxLng,distanceKm,pricePerHourPaise,connectorTypes,powerWatts,sockets,ratingAvg,ratingCount,photoUrl }]` (complete listings only) |
| GET `/api/listings/cities` | — | `vehicle` | `[{ city, listings, lat, lng }]` for the other-city row |
| GET `/api/listings/:id` | — | — | public detail (approx location only) |
| GET `/api/listings/:id/slots` | — | `vehicle` (required), `date?` | slots (§7.2) + `sockets` |
| GET `/api/geo/search` | any | `q` | Nominatim results (server-side, 1 req/s throttle, 10-min memory cache, `countrycodes=in`) |
| GET `/api/geo/reverse` | PROVIDER | `lat,lng` | suggested address |
| GET/POST `/api/provider/listings` | PROVIDER | create body | list / created |
| PATCH `/api/provider/listings/:id` | PROVIDER (owner) | partial | updated |
| POST `/api/provider/listings/:id/photos` | PROVIDER | multipart `file` (jpeg/png/webp ≤ 5 MB, short side ≥ 720 px) + `kind` (`BUILDING`\|`CHARGER`) | photo |
| DELETE `/api/provider/listings/:id/photos/:photoId` | PROVIDER | — | ok |
| POST `/api/bookings` | USER | `{ listingId, vehicleType, startAt, durationMinutes }` | booking (PENDING_PAYMENT, socket assigned by the server) |
| GET `/api/bookings` · GET `/api/bookings/:id` | USER (owner) / PROVIDER (own listing) / DEVELOPER | — | booking; address, lat/lng, access instructions, provider email **only if status ∈ CONFIRMED, COMPLETED** |
| POST `/api/bookings/:id/utr` | USER (owner) | `{ utr }` | booking |
| POST `/api/bookings/:id/cancel` | USER (PENDING_PAYMENT, optional `{reason}`) / PROVIDER (CONFIRMED, `{reason}`) | | booking |
| POST `/api/bookings/:id/review` | USER (owner, COMPLETED) | `{ rating 1–5, comment? }` | booking |
| POST `/api/bookings/:id/report` | USER (owner, see §5.1 provider_reports) | `{ reason, details (10–500) }` | booking |
| GET `/api/provider/bookings` | PROVIDER | `status?` | list |
| GET `/api/provider/summary` | PROVIDER | — | counts + total confirmed ₹ this month |
| POST `/api/provider/bookings/:id/confirm-payment` | PROVIDER (owner) | — | booking |
| POST `/api/provider/bookings/:id/reject-payment` | PROVIDER (owner) | `{ reason }` | booking |
| POST `/api/actions/:token` | token | — | `{ ok, bookingReference, result }` |
| GET `/api/health` | — | — | `{ db, workerHeartbeatAgeSec, imapLastPollAt }` |
| GET `/api/dev/status` | DEVELOPER | — | env flags (no secrets), heartbeat, IMAP status, counts |
| GET `/api/dev/{users,listings,bookings,payments,alerts,emails}` | DEVELOPER | `limit` | latest rows |
| POST `/api/dev/simulate-alert` | DEVELOPER + `DEV_TOOLS_ENABLED` | `{ utr, amountRupees, providerId }` | alert + match result |
| GET `/api/dev/reports` · POST `/api/dev/reports/:id` | DEVELOPER | `status?, reason?` · `{ status, developerNote? }` | reports · updated report |
| POST `/api/dev/test-photo` | DEVELOPER + `DEV_TOOLS_ENABLED` | multipart `file` | `{ url, bytes, ms }` (same checks + Storage upload as listing photos) |
| POST `/api/dev/parse-test` | DEVELOPER | `{ rawText }` | parser output (not saved) |
| POST `/api/dev/imap-poll-now` · POST `/api/dev/test-email` | DEVELOPER | `{ to }` for test email | ok |
| POST `/api/dev/seed` · POST `/api/dev/reset` | DEVELOPER + `DEV_TOOLS_ENABLED` | — | ok |

**Error codes:** `VALIDATION_ERROR` 400 · `UNAUTHENTICATED` 401 · `FORBIDDEN` 403 · `NOT_FOUND` 404 · `OTP_INVALID` 400 · `OTP_EXPIRED` 400 · `OTP_TOO_MANY_ATTEMPTS` 429 · `OTP_RATE_LIMITED` 429 · `ROLE_MISMATCH` 409 · `PROFILE_INCOMPLETE` 409 · `SLOT_UNAVAILABLE` 409 · `OUTSIDE_OPEN_HOURS` 400 · `PAYMENT_WINDOW_EXPIRED` 409 · `UTR_INVALID_FORMAT` 400 · `UTR_ALREADY_USED` 409 · `INVALID_TRANSITION` 409 · `TOKEN_INVALID` 400 · `DEV_TOOLS_DISABLED` 403 · `LISTING_VALIDATION` 400 (with `field`) · `LISTING_INCOMPLETE` 409 · `LISTING_DB_TIMEOUT` 503 · `PHOTO_TOO_SMALL` 400 · `PHOTO_TOO_LARGE` 413 · `PHOTO_UPLOAD_FAILED` 502 · `STORAGE_UNAVAILABLE` 503 · `REPORT_NOT_ALLOWED` 409 · `ALREADY_REPORTED` 409 · `INTERNAL` 500 (never leak stack traces).

---

## 11. Pages (Next.js App Router)

| Route | Who | Content |
|---|---|---|
| `/` | public | Hero with gradient + CTA, "How it works" (3 steps), recently added listings marquee |
| `/login` | public | Tabs **User** / **Charging Provider** (+ hidden **Developer**), email field → "Send code" |
| `/login/verify` | public | 6-box OTP input, resend timer, auto-submit on 6th digit |
| `/onboarding` | logged in | Role-specific profile form |
| `/search` | public | **Vehicle chooser first (Scooter / Car)**, then Leaflet map (pulsing live "you" pin, staggered pins) + list cards with sockets and rating; filters sheet (radius up to 50 km, connector for cars); "Use my location" (needs HTTPS or localhost, then live updates) or search any city/area; "Travelling? chargers in …" city row |
| `/listings/[id]` | public | Labelled building/charger photos, sockets, capacity, locality, "About the provider" trust panel + recent reviews, approx area circle, vehicle choice, date tabs (7 days), slot grid, duration chips, price → "Book for ₹X"; incomplete listings show "Not taking bookings right now" |
| `/bookings` | USER | My bookings with status chips and spot |
| `/bookings/[id]` | USER | Status timeline; pay panel (QR, button, copy, countdown, payee-name warning + "Name doesn't match? Don't pay — report it"); UTR form; "Verifying…" animation; confirmed view (full address, coordinates, directions, instructions); review form when COMPLETED; subtle "Report a problem" sheet |
| `/provider` | PROVIDER | Summary counters, **Payments to check**, upcoming bookings |
| `/provider/profile` | PROVIDER | UPI ID etc. |
| `/provider/listings`, `/new`, `/[id]/edit?step=N` | PROVIDER | 5-step wizard: Details (sockets, capacity) → Location (pin / GPS / lat-lng + full address) → Hours & price → Photos (building + charger; "Take photo" / "Choose from gallery") → Review. Incomplete listings get an amber "Add address and photos to go live again" banner linking to the first missing step |
| `/provider/bookings` | PROVIDER | All bookings, filter by status |
| `/provider/auto-verify` | PROVIDER | Inbox address + Mode A/B/C setup steps + last 5 alerts matched for them |
| `/a/[token]` | token | Confirm/Reject payment page |
| `/dev` (+ `/dev/alerts`, `/dev/emails`, `/dev/bookings`, `/dev/simulate`, `/dev/parser`) | DEVELOPER | Console (§12) |
| `/dev/reports` | DEVELOPER | Provider reports table: status/reason filters, status change, developer note, open-report count per provider |
| `/dev/diagnostics` | DEVELOPER (hidden, not in the nav) | Phone tests: secure context, UA, viewport, location permission, one-shot fix with exact error code + fix, watchPosition counter, ₹1.00 UPI link test, camera upload through the real photo pipeline, "Copy all results" |

Every page has **loading (skeleton), empty, and error states**.

---

## 12. Developer Console (`/dev`)
- **Status:** DB ok, worker heartbeat age (green < 30 s), IMAP last poll/error, public URL, outbox counts, row counts including **incomplete listings**, flags.
- **Reports:** `/dev/reports` (§11). **Diagnostics:** `/dev/diagnostics` (§11).
- **Tables:** latest 50 rows of users, listings, bookings, payments, bank_alerts, email_outbox (read-only, with JSON viewer).
- **Bank alerts:** each alert with trust, parse result, match result, and text excerpt. This is where you debug your bank's email format.
- **Parser tester:** paste an alert's text and see the extracted amount, UTRs, last4, and credit flag.
- **Simulate bank alert:** UTR + amount + provider, which runs the real matcher. The row is labelled **SIMULATED**. Use it to demo auto-verify without spending real money.
- **Actions:** IMAP poll now, send test email, seed demo data, reset demo data (deletes bookings, payments, alerts, outbox; keeps users).

---

## 13. Security Rules (short list)
1. The amount is computed on the server only; the client sends `listingId`, `startAt`, and `durationMinutes`.
2. A booking never becomes CONFIRMED without a verified payment, either from a matched trusted bank email or from the provider's explicit confirmation.
3. UTR format is checked in Zod **and** by a DB CHECK constraint; UTR is UNIQUE.
4. The exact address, pin, and access instructions are hidden until CONFIRMED.
5. OTPs, session tokens, and action tokens are stored only as hashes.
6. Never log OTP codes (except with `AUTH_DEV_SHOW_OTP=true`), app passwords, or full email bodies; log ids only.
7. `.env` is never committed; `.env.example` holds placeholders.
8. `SUPABASE_SERVICE_ROLE_KEY` and `GMAIL_APP_PASSWORD` are server-only, so never use a `NEXT_PUBLIC_` prefix for them.
9. RLS is enabled on all tables, so Supabase's public API exposes nothing.

---

## 14. Hosting & Demo Modes

| Mode | Command | URL | Use |
|---|---|---|---|
| Dev | `pnpm dev` (Next dev + worker watch) | http://localhost:3000 | building |
| Local demo | `pnpm build && pnpm start:all` | http://localhost:3000 | offline demo on the laptop |
| Public demo | `pnpm demo` (build → start + worker + tunnel) | `https://<random>.trycloudflare.com` (printed + QR in terminal) | show on phones, emails link to it |

`scripts/tunnel.ts` spawns `cloudflared tunnel --url http://localhost:3000`, finds the first `https://[a-z0-9-]+\.trycloudflare\.com` in its output, stores it in `app_state.public_base_url`, and prints a terminal QR (`qrcode-terminal`). On exit it clears the value.

**Demo-day gotchas:**
- Supabase pauses after 7 idle days, so open the dashboard the day before.
- College Wi-Fi may block ports 993/465 or the tunnel (port 7844). Keep a **mobile hotspot** ready; `--protocol http2` can also help.
- Keep the laptop plugged in and sleep disabled.
- The tunnel URL changes every run, so start `pnpm demo` **before** sending any emails.

---

## 15. Folder Structure
```
plugo/
├── PLAYBOOK.md · ARCHITECTURE.md · .env.example · package.json · prisma.config.ts · next.config.ts · tsconfig.json
├── prisma/  schema.prisma · migrations/ · seed.ts
├── scripts/ tunnel.ts · smoke.ts
├── tests/   pricing-slots.test.ts · bank-alert-parser.test.ts · fixtures/alerts/*.txt
└── src/
    ├── proxy.ts
    ├── generated/prisma/            (Prisma client output — gitignored)
    ├── app/                         (pages from §11 + api/** from §10)
    ├── components/ ui/ (shadcn) · map/ · booking/ · provider/ · dev/ · motion/
    ├── lib/        money.ts · time.ts · upi.ts · schemas.ts · constants.ts   (safe for client)
    ├── server/     env.ts · db.ts · errors.ts · http.ts · log.ts
    │               auth/ (otp.ts, session.ts, guards.ts)
    │               listings/ · bookings/ (state-machine.ts, slots.ts, pricing.ts, service.ts)
    │               payments/ · bank-alerts/ (imap.ts, parser.ts, trust.ts, matcher.ts)
    │               email/ (mailer.ts, outbox.ts, templates.ts) · geo/ · storage/ · app-state.ts
    └── worker/     index.ts (loops from §3)
```

---

## 16. Key Decisions (for the viva)
| # | Decision | Why |
|---|---|---|
| 1 | One Next.js app with Route Handlers, not a separate backend | Small demo; one codebase, one port, one tunnel |
| 2 | Laptop + Cloudflare quick tunnel | ₹0, no card; Gmail SMTP/IMAP ports work (Render free blocks SMTP) |
| 3 | Supabase Postgres + PostGIS | Free managed DB with real geo search |
| 4 | DB exclusion constraint for slots | Double booking becomes impossible even under race conditions |
| 5 | Direct UPI to provider + 12-digit UTR | No gateway fees; the UTR is the bank's unique transaction ID |
| 6 | Auto-verify by reading bank alert emails over IMAP + manual fallback | Free "bank integration"; works for every bank through the manual path |
| 7 | Provider binding + DMARC check in matcher | Stops a user replaying a real alert from their own account |
| 8 | Outbox table + worker for email | Requests stay fast; no lost emails if Gmail is slow |
| 9 | Email OTP, no passwords, no phone | Free, simple, no SMS cost |
| 10 | Polling instead of SSE/WebSockets | Quick tunnels don't support SSE; polling is simple |
| 11 | **Per-socket booking** (`vehicle_type` + `socket_no` in the exclusion constraint) | A spot with 2 car sockets and 4 scooter points serves 6 drivers at once, and the DB still makes double booking of one socket impossible; the server picks the first free socket and retries the next on `23P01` |
| 12 | **Price cap ₹3–₹10/h** (Zod + `price_ck`) | Client requirement: home electricity costs a few rupees per kWh, so caps keep prices fair and predictable for drivers |
| 13 | **Ratings only from COMPLETED bookings**, one per booking | Every rating comes from a driver who actually booked and paid; fake reviews would need fake paid bookings |
| 14 | Reports + payee-name check instead of KYC | Trust signals without collecting IDs or handling money; repeated OPEN reports quietly remove the trusted badge |
| 15 | Incomplete listings hidden, not deleted | Old listings keep their data; one `listingCompleteness()` rule decides what drivers can find and book |

*v1.1 — Phase 12 (client feedback) folded in: Plugo name, scooter/car sockets, full address + photos, ₹3–₹10 pricing, ratings, provider reports, travel search, phone diagnostics.*
