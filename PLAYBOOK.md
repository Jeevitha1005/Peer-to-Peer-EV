# PLAYBOOK.md — How to Build Plugo (Rules for the AI + Step-by-Step Plan)

> **AI assistant: read this whole file first.** Then read ONLY the `ARCHITECTURE.md` sections listed for the current phase.
> If your tool auto-loads `CLAUDE.md` / `AGENTS.md`, put one line in it: `Read PLAYBOOK.md first and follow it.`
> (If create-next-app makes an `AGENTS.md`, keep it and add that line at the top.)
> `ARCHITECTURE.md` decides WHAT to build. This file decides HOW, IN WHAT ORDER, and HOW MUCH TO TEST.

**Project:** Plugo, an EV charging spot sharing website for scooters and cars (college mini project, small demo, not a hackathon).
**Name:** the product is **Plugo** everywhere (UI, emails, docs, booking references `PLG-XXXXXX`, cookie `plugo_session`). Never reintroduce the old internal dev name.
**Status:** Phases 0–12 built (ARCHITECTURE.md v1.1 includes Phase 12). Open items are in the Phase 12 checklist (§3) and `STATUS.md`; real-phone tests (§9) still to do.
**Budget:** ₹0. Every tool is free with no credit card. **Never add a paid service.**

---

## 1. The 10 Things That Must Never Change

1. **Website only.** One Next.js 16 app. No mobile app, no separate backend, no microservices.
2. **Runs on the laptop.** Localhost, or exposed through a Cloudflare quick tunnel for demos. No Vercel/Render/cloud hosting.
3. **Database = Supabase** (Postgres + PostGIS). Photos = Supabase Storage. No local Postgres, no Docker, no Redis.
4. **Email only, through Gmail with an app password** (Nodemailer SMTP to send, imapflow IMAP to read). No Resend/SendGrid/Firebase, **no phone numbers, no SMS**.
5. **Login = email OTP** with three roles: User, Charging Provider, and a hidden Developer.
6. **No KYC, no listing approval, no commission, no payouts, no invoices/GST.**
7. **Users pay the provider's UPI ID directly** and submit a **12-digit UTR**. Never confirm a booking without verification: either a matched bank email (auto) or the provider clicking "Payment received" (manual).
8. **The server computes the amount.** The client never sends a price.
9. **Status changes only through `transition()`** in `src/server/bookings/state-machine.ts`.
10. **No double booking:** the DB exclusion constraint is the final guard.

---

## 2. BUILD FIRST, TEST LATER — Token-Saving Rules (MANDATORY)

The student has a limited token budget. Wasting tokens on repeated testing and checking is the #1 failure. Follow these rules exactly.

### 2.1 Testing budget for the WHOLE project
| When | What | Max |
|---|---|---|
| During Phases 1–4 | **No tests.** Just build. | 0 |
| End of Phase 5 | **Checkpoint test #1**: `tests/pricing-slots.test.ts` (pure functions: price formula, slot generation). Write once, run once, fix, move on. | 1 file, ≤ 8 cases |
| End of Phase 7 | **Checkpoint test #2**: `tests/bank-alert-parser.test.ts` with 4–6 sample alert texts in `tests/fixtures/alerts/`. Write once, run once, fix, move on. | 1 file, ≤ 8 cases |
| Phase 11 (final) | Run both test files once + `scripts/smoke.ts` once + the manual demo checklist (§9). Fix only what fails. | — |

**Total automated tests: 2 small files + 1 smoke script.** Do NOT add more. No component tests, no E2E, no snapshot tests, no coverage targets, no Playwright, no Storybook.

### 2.2 Working rules for the AI
1. **Build a whole phase, then check once.** At the end of each phase run `pnpm typecheck` once. Run `pnpm build` only at Phases 9 and 10.
2. **Don't run the dev server or a browser to "verify" every change.** The student checks the UI visually. Start the dev server only when a phase's "Done when" needs it.
3. **Don't re-read files you just wrote.** Don't print whole files in chat. Don't paste long code into explanations.
4. **Install all of a phase's packages in ONE command.** Don't reinstall.
5. **When a command fails:** read the error, make the smallest fix, and retry once. If it fails a second time, STOP and report the error in under 5 lines. Don't loop.
6. **No gold-plating.** Build exactly what ARCHITECTURE.md says. No extra features, no refactors of working code, no extra libraries, no extra markdown or README files.
7. **Don't ask permission for routine steps.** Ask only when this file and ARCHITECTURE.md don't answer the question.
8. **End-of-phase report ≤ 10 lines:** what was built, any command the student must run, anything not done.
9. **Read only the ARCHITECTURE sections named in the phase.** Don't re-read whole docs every turn.
10. **Prefer editing over rewriting files.** Batch related edits.

---

## 3. Phase Plan (do in order; each phase is a vertical slice)

### Phase 0 — Accounts & tools (student does this by hand, no AI tokens)
- [ ] Install **Node.js 24 LTS** (nodejs.org), **Git**, **VS Code**.
- [ ] Enable pnpm: `corepack enable` then `corepack prepare pnpm@latest --activate` (or `npm i -g pnpm`).
- [ ] Install **cloudflared**:
  - Windows: `winget install --id Cloudflare.cloudflared`
  - macOS: `brew install cloudflared`
  - Linux: the .deb from Cloudflare's GitHub releases
- [ ] **Supabase** (supabase.com, sign in with GitHub, no card):
  - New project `plugo`, region **Mumbai (ap-south-1)**. Save the DB password.
  - Database → Extensions: enable **postgis** and **btree_gist**.
  - Click **Connect** → copy the **Session pooler** URI (port 5432; IPv4-safe). Don't use the "Direct" URI; it is IPv6-only and fails on many Wi-Fi networks.
  - Project Settings → API: copy the **Project URL** and the **service_role** key.
  - Storage → New bucket `listing-photos`, **Public** ON.
- [ ] **Gmail:** create a project Gmail (e.g. `plugo.demo.<name>@gmail.com`), or use your own if you want Mode A (auto-verify directly).
  - Google Account → Security → turn ON **2-Step Verification**.
  - Go to `myaccount.google.com/apppasswords` → create app password "Plugo" → copy the 16 characters (no spaces).
  - IMAP is on by default in current Gmail. If it's not, Gmail Settings → Forwarding and POP/IMAP → Enable IMAP.
- [ ] Check that your bank sends **credit alert emails** for UPI (enable email alerts in net banking if needed). If your bank only sends SMS, the manual-confirm path still works.
- [ ] Create a GitHub repo `plugo` (private is fine).

### Phase 1 — Scaffold (ARCH §2, §15)
```bash
pnpm create next-app@latest plugo --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --turbopack --use-pnpm
cd plugo
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button card input label tabs dialog sheet badge skeleton sonner input-otp select checkbox textarea separator dropdown-menu
pnpm add zod luxon motion canvas-confetti lucide-react qrcode nodemailer imapflow mailparser leaflet react-leaflet @supabase/supabase-js dotenv
pnpm add -D tsx concurrently vitest @types/luxon @types/qrcode @types/nodemailer @types/leaflet @types/canvas-confetti qrcode-terminal @types/mailparser
```
- [ ] Add `"type": "module"` to package.json (Prisma 7 needs ESM).
- [ ] Add `.env.example` (§6), copy it to `.env`, and add `.env` and `src/generated` to `.gitignore`.
- [ ] `src/server/env.ts`: parse `process.env` with Zod, export a typed `env`, and fail fast with a clear message if anything is missing.
- [ ] Fonts: Inter (body) + Outfit (headings) via `next/font/google`. Design tokens go in `globals.css` under `@theme` (§7.2).
- [ ] Landing page `/`: hero, how-it-works, and a footer whose **logo is the hidden dev trigger later**.
- [ ] package.json scripts (§5).
- **Done when:** `pnpm dev` shows the styled landing page.

### Phase 2 — Database (ARCH §5, §6)
```bash
pnpm add @prisma/client @prisma/adapter-pg pg && pnpm add -D prisma @types/pg
pnpm prisma init
```
- [ ] `prisma.config.ts`:
```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: env("DATABASE_URL") },
});
```
- [ ] `schema.prisma`: `generator client { provider = "prisma-client"; output = "../src/generated/prisma" }` and `datasource db { provider = "postgresql" }`. Add all 12 tables from ARCH §5.1 with `@map`/`@@map` to snake_case, plus enums. `location` is `Unsupported("geography(Point, 4326)")?`.
- [ ] `src/server/db.ts`: a singleton `new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL, max: 5 }) })`, cached on `globalThis` in dev.
- [ ] `pnpm prisma migrate dev --create-only --name init`. Open the generated `migration.sql`, put the `CREATE EXTENSION` lines at the **top**, and append the rest of ARCH §5.2 (trigger, exclusion constraint, checks, append-only trigger, **RLS on all 12 tables**). Then run `pnpm prisma migrate dev` and `pnpm prisma generate`.
- [ ] **Rule for later migrations:** always use `--create-only`, then **delete any generated line that drops our hand-written objects** (GiST index, constraints, triggers) before applying.
- [ ] `prisma/seed.ts`:
  - 1 developer (first email in `DEVELOPER_EMAILS`), 1 user (`SEED_USER_EMAIL`), 1 provider (`SEED_PROVIDER_EMAIL`) with UPI ID `SEED_PROVIDER_UPI`.
  - 6 listings scattered 0.5–3 km around `SEED_CENTER_LAT`/`SEED_CENTER_LNG`, with mixed connectors, ₹40–₹150/h, 07:00–22:00, open all days.
  - Make it idempotent (upsert by email/title).
- **Done when:** `pnpm db:seed` works and Supabase Table Editor shows the rows.

### Phase 3 — Email, worker, login (ARCH §4, §9)
- [ ] `src/server/email/mailer.ts` (Gmail transport), `templates.ts` (all 9 templates, one shared layout), and `outbox.ts` (`enqueueEmail(tx, …)`).
- [ ] `src/server/app-state.ts`: get/set helpers.
- [ ] `src/worker/index.ts`: loops with an `isRunning` guard per loop (no overlap). For now only the outbox sender + heartbeat. Log one line per action.
- [ ] OTP request/verify routes, sessions, `getSession`, `requireRole`, `proxy.ts`, logout.
- [ ] `/login`: tabs **User** | **Charging Provider**. The hidden **Developer** tab appears after 5 logo taps within 3 s or with `?as=developer`. Then `/login/verify` (shadcn input-otp), and `/onboarding`.
- **Done when:** you can log in as all three roles with an OTP received in Gmail (`you+user@gmail.com` etc.).

### Phase 4 — Provider listings (ARCH §4.3, §5.1, §10, §11)
- [ ] `/provider/profile` (UPI ID required).
- [ ] Listing wizard (5 steps, with an animated step indicator):
  1. Details (title, description, connectors, power).
  2. Location: Leaflet map, draggable pin, "Search address" → `/api/geo/search`, reverse-geocode to prefill the address.
  3. Hours & price.
  4. Photos (≤ 3, ≤ 2 MB, uploaded via the server with the service-role key to `listing-photos/<listingId>/<uuid>.<ext>`).
  5. Review → Publish.
- [ ] `/provider/listings` (cards, active toggle, edit).
- [ ] Leaflet must be client-only: `const Map = dynamic(() => import("@/components/map/map-view"), { ssr: false })` inside a `"use client"` file. Import `leaflet/dist/leaflet.css`. Fix the default marker icons. Show the attribution "© OpenStreetMap contributors".
- [ ] Nominatim calls go only from the server, with header `User-Agent: Plugo-College-Demo/1.0 (<GMAIL_USER>)`, ≤ 1 req/s, and search on submit only (no autocomplete).
- **Done when:** a provider can create a listing with photos and see it in their list.

### Phase 5 — Search, slots, booking (ARCH §5.3, §7, §10)
- [ ] `src/server/bookings/pricing.ts`, `slots.ts`: **pure functions** (inputs → outputs, no DB inside) so test #1 is easy.
- [ ] `/search`: map + list, filters, "Use my location". Geolocation needs HTTPS or localhost; on a phone, use the tunnel URL.
- [ ] `/listings/[id]`: date tabs, slot grid, duration chips, live price, then "Book for ₹X".
- [ ] `POST /api/bookings` with server re-validation, the `23P01` → `SLOT_UNAVAILABLE` mapping, and the double-click rule.
- [ ] ✅ **Checkpoint test #1**: write `tests/pricing-slots.test.ts` (≤ 8 cases: price example ₹120 × 90 min = 18000 paise, rounding, closed day → [], lead time, a booked slot removed, maxDuration capped by the next booking/close/240). Run `pnpm test` once.
- **Done when:** a user can book a slot, and a second user cannot book an overlapping one.

### Phase 6 — Pay, UTR, manual verification, jobs (ARCH §6, §8.1, §8.2, §8.4)
- [ ] `transition()` state machine (one transaction: guarded update + event + outbox).
- [ ] `/bookings/[id]`:
  - Pay panel: QR (`qrcode` → data URL), `upi://pay` button, copy UPI ID, countdown ring.
  - UTR form: 12 boxes or a numeric input with live "12/12".
  - Polling every 5 s; "Verifying payment…" animation; confirmed view with confetti and the revealed address.
- [ ] Provider dashboard **Payments to check** (Confirm / Not received), `/provider/bookings`, and provider cancel.
- [ ] Email action links `/a/[token]` + `POST /api/actions/:token`.
- [ ] Worker jobs: expire payment (60 s), expire verification (60 s), complete (5 min).
- **Done when:** the full flow works manually: book → pay (or pretend) → enter UTR → provider gets an email → clicks "Payment received" → user sees CONFIRMED and gets an email.

### Phase 7 — Auto-verify from bank emails (ARCH §8.3)
- [ ] `parser.ts` (pure), `trust.ts`, `matcher.ts` (runs on new alert and on new UTR), and `imap.ts` (imapflow loop with `imap_last_uid`).
- [ ] `/provider/auto-verify` setup page (Modes A/B/C).
- [ ] `/dev/alerts`, `/dev/parser`, `/dev/simulate`.
- [ ] ✅ **Checkpoint test #2**: `tests/bank-alert-parser.test.ts` with 4–6 fixtures:
  - 3 credit alerts in different styles ("Rs.", "INR", "₹"; "UPI Ref No", "UPI/…/", "RRN").
  - 1 debit alert → NOT_CREDIT.
  - 1 with no 12-digit number → NO_UTR.
  - 1 forwarded email (with a "---------- Forwarded message ----------" block).
  - Fixtures are **made-up sample texts** (fake UTRs like `400000000001`), never real ones.
  - Run once.
- [ ] Real check (student): pay ₹1 to your own UPI from another account, submit the UTR, and watch `/dev/alerts`. If your bank's format isn't parsed, paste it into `/dev/parser`, adjust the regex, and done.
- **Done when:** a SIMULATED alert auto-confirms a booking, and a real bank email is at least parsed correctly.

### Phase 8 — Developer console (ARCH §12)
- [ ] `/dev` status page, table views, email log, actions (poll now, test email, seed, reset).
- **Done when:** every item in ARCH §12 works.

### Phase 9 — UI polish pass (§7 below)
- [ ] Apply every item in §7.4. Skeletons, empty and error states on every page. Dark mode. Check at 375 px width. `prefers-reduced-motion`.
- [ ] Run `pnpm build` once and fix errors.

### Phase 10 — Demo hosting (ARCH §14)
- [ ] `scripts/tunnel.ts` (spawn cloudflared, capture the URL, `app_state.public_base_url`, terminal QR, clear on exit).
- [ ] Scripts `start:all` and `demo` (§5).
- [ ] If server actions or form posts are blocked behind the tunnel, make sure the Origin check in `src/server/http.ts` uses `x-forwarded-host`.
- **Done when:** a phone on mobile data opens the tunnel URL and completes a booking.

### Phase 11 — Final testing (ONE pass)
- [ ] `pnpm test` (the 2 files).
- [ ] `pnpm smoke`: `scripts/smoke.ts` calls the running server using two session cookies the student copies from the browser after logging in (`SMOKE_USER_COOKIE`, `SMOKE_DEV_COOKIE` env vars). Steps: nearby search → slots → book → submit UTR `499999999999` → `/api/dev/simulate-alert` → expect status CONFIRMED. Print PASS/FAIL per step.
- [ ] The manual demo checklist (§9). Fix only failures. Done.

### Phase 12 — Client feedback (folded into ARCHITECTURE.md v1.1; verification detail in `STATUS.md`)
Code (all committed, typecheck/lint/build pass):
- [x] **Branding:** Plugo everywhere (UI, emails, docs); references `PLG-`; session cookie `plugo_session`.
- [x] **Vehicle type:** drivers must pick **Scooter** or **Car** (search + booking panel; never defaulted). Verified via API: scooter search hides car-only chargers.
- [x] **Inventory:** `car_sockets`, `scooter_points` (0–20, ≥1 total), total capacity `power_watts` in watts; car connectors only when there are car sockets.
- [x] **Double booking per socket:** `(listing_id, vehicle_type, socket_no)` exclusion constraint (verified in DB); free sockets tried in order on `23P01`.
- [x] **Location:** building, street & area, landmark (optional), city, state, pincode, exact lat/lng (pin, typed, or GPS); revealed with directions after CONFIRMED.
- [x] **Photos:** `BUILDING` + `CHARGER`, ≥1 each to publish, ≤3 each, short side ≥720 px, resized to ≤1920 px JPEG; "Take photo" / "Choose from gallery".
- [x] **Price:** ₹3–₹10 per hour (verified: all prices in range, schema rejects ₹2 and ₹11).
- [x] **Trust (no KYC):** COMPLETED-only ratings, provider stats, listing checks, "Trusted provider" badge, payee-name warning.
- [x] **Provider reports:** report sheet, "Name doesn't match? Don't pay — report it", `/dev/reports`, 3 emails; 3+ OPEN reports hide the badge.
- [x] **Travel:** search any city/area (≤ 50 km) + other-city row (verified via API with the Mysuru listings).
- [x] **Incomplete listings** hidden from search/booking (one `listingCompleteness()`), provider banner, `/dev` count.
- [x] **Listing errors:** specific codes with `field`, per-step logs, inline wizard errors; startup warning for the IPv6-only Direct DB host.
- [x] **Removed:** the bank-account last-4 field and the ACCOUNT_MISMATCH check.
- [x] **Phone diagnostics** page `/dev/diagnostics`.
Not done yet (honest):
- [ ] Apply migration `20261024172612_provider_reports` (`pnpm prisma migrate deploy`) — booking pages fail until it runs.
- [ ] Re-run `pnpm db:seed` (placeholder photos) — until then 0 live listings are complete, so search is empty.
- [ ] Switch `DATABASE_URL` to the Supabase **Session pooler** URI (Direct host is IPv6-only).
- [ ] Logged-in checks: concurrent booking of the last socket, address reveal after CONFIRMED, ₹2/₹11 via the API, `scripts/repro-listing.ts`, `pnpm smoke` (need session cookies).
- [ ] Real-phone tests (item 9): location allow/deny/GPS-off, live dot, UPI in GPay/PhonePe/Paytm, camera photo.
- Migrations: `20261024120000_plugo_feedback`, `20261024172612_provider_reports` (hand-written constraints; keep them in any later migration).

---

## 4. Coding Conventions
- **TypeScript strict.** No `any` (use `unknown` + Zod). Files `kebab-case.ts`, components `PascalCase`, DB `snake_case` via `@map`.
- **Server-only code** lives in `src/server/**`; add `import "server-only"` at the top of files that hold secrets. `src/lib/**` must be safe for the browser.
- **Route handler pattern** (`src/server/http.ts`): `handle(async (req) => { const body = schema.parse(await req.json()); … return json(data) })`. It catches `AppError(code, status, message)` and ZodError and returns the standard error JSON. Next 16: dynamic `params` is a Promise, so use `const { id } = await params`. `cookies()` is async.
- **Money:** integer paise everywhere. Display with `formatINR(paise)` = `new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100)`.
- **Time:** store UTC; display and slot math in `Asia/Kolkata` with Luxon. Never trust the browser clock for rules.
- **IDs in URLs:** uuid. Human code = `booking.reference` (PLG-XXXXXX).
- **Logging:** `log.info("booking.confirmed", { bookingId })`. Never log emails' bodies, OTPs, passwords, or tokens.
- **Copy:** buttons say what they do ("Pay ₹180 with UPI", "Payment received — allow booking"). Errors are human ("That UTR must be exactly 12 digits."). Loading text is specific ("Finding chargers near you…").

---

## 5. Commands (package.json scripts)
```json
{
  "dev": "concurrently -n web,worker -c green,yellow \"next dev\" \"tsx watch src/worker/index.ts\"",
  "build": "prisma generate && next build",
  "start": "next start -p 3000",
  "worker": "tsx src/worker/index.ts",
  "start:all": "concurrently -n web,worker \"pnpm start\" \"pnpm worker\"",
  "tunnel": "tsx scripts/tunnel.ts",
  "demo": "pnpm build && concurrently -n web,worker,tunnel \"pnpm start\" \"pnpm worker\" \"pnpm tunnel\"",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "smoke": "tsx scripts/smoke.ts",
  "db:migrate": "prisma migrate dev && prisma generate",
  "db:generate": "prisma generate",
  "db:seed": "prisma db seed",
  "db:studio": "prisma studio"
}
```
(Prisma 7: `migrate dev` no longer runs `generate` or the seed, so they are separate scripts.)

---

## 6. Environment Variables (`.env.example`)
```bash
# ── App ──
APP_BASE_URL=http://localhost:3000          # overridden at runtime by the tunnel URL (app_state)
AUTH_SECRET=change-me-to-64-random-chars    # node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
DEVELOPER_EMAILS=you@gmail.com              # comma-separated; only these can use the Developer tab
DEV_TOOLS_ENABLED=true                      # simulate alerts, seed/reset
AUTH_DEV_SHOW_OTP=false                     # true = also print the OTP in the terminal

# ── Supabase ── (Connect → Session pooler; copy the host exactly as shown)
DATABASE_URL=postgresql://postgres.<project-ref>:<db-password>@<pooler-host>.pooler.supabase.com:5432/postgres
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>   # server only, never NEXT_PUBLIC_
SUPABASE_PHOTO_BUCKET=listing-photos

# ── Gmail (one account sends AND reads) ──
GMAIL_USER=plugo.demo.yourname@gmail.com
GMAIL_APP_PASSWORD=abcdefghijklmnop          # 16 chars, no spaces
MAIL_FROM_NAME=Plugo EV

# ── Auto-verify from bank emails ──
BANK_ALERT_AUTOVERIFY=true
IMAP_POLL_SECONDS=20
BANK_SENDER_DOMAINS=hdfcbank.net,hdfcbank.bank.in,sbi.co.in,icicibank.com,axisbank.com,kotak.com
# ^ examples only: open one real alert in your inbox and add its sender domain (many banks now use *.bank.in)
INBOX_OWNER_PROVIDER_EMAIL=                 # Mode A: the provider whose bank alerts land directly in GMAIL_USER

# ── Booking rules ──
PAYMENT_WINDOW_MIN=15
VERIFICATION_TTL_HOURS=4
SLOT_STEP_MIN=30
MAX_DURATION_MIN=240
BOOKING_LEAD_MIN=10
BOOKING_HORIZON_DAYS=7

# ── Seed ──
SEED_CENTER_LAT=12.9784                     # set to your college/city so the demo map opens near you
SEED_CENTER_LNG=77.6408
SEED_USER_EMAIL=you+user@gmail.com
SEED_PROVIDER_EMAIL=you+provider@gmail.com
SEED_PROVIDER_UPI=yourname@okaxis
```
New variable? Add it to `.env.example` **and** `src/server/env.ts` in the same change.

---

## 7. UI/UX — "Calm Electric" (must look premium)

### 7.1 Look
- Rounded: cards 20px, buttons 12px, pills full. Generous whitespace. Light mode default + intentional dark mode.
- Glass top nav (backdrop-blur + 10% tint). Gradient on primary CTAs and the hero only.
- Text `#0F172A` (never pure black). Fonts: Inter (UI), Outfit (headings). Icons: lucide (stroke 1.75).
- Max **two** accent colours: emerald (primary) + amber (in-progress/countdown).

### 7.2 Tokens (`globals.css` `@theme`; never hard-code hex in components)
```
--color-primary:#10B981  --color-primary-dark:#059669  (gradient 135° primary → primary-dark)
--color-accent:#F59E0B   --color-bg:#FAFAF9 / dark #0B0F14   --color-surface:#FFFFFF / dark #161E28
--color-text:#0F172A  --color-muted:#64748B  --color-subtle:#94A3B8
--color-success:#10B981 --color-warning:#F59E0B --color-error:#F43F5E
```

### 7.3 Motion rules
- Micro (press/hover): 150–200 ms ease-out. Page/sheet: 250–350 ms, `cubic-bezier(0.22,1,0.36,1)` or spring. Success morph: 400–600 ms. **Never more than 600 ms.**
- `prefers-reduced-motion` → replace all motion with opacity fades (`useReducedMotion()` from motion/react).

### 7.4 Required interactions (the "wow")
- Page transition: fade + 16 px rise (`app/template.tsx` + motion).
- Card hover: lift −4 px + shadow + scale 1.02. Button press: scale 0.97.
- Skeleton shimmer for every list/card (never a spinner for lists).
- Toasts (sonner) top-right, 4 s.
- Map: pulsing "you" pin; staggered drop-in of listing pins.
- Slot grid: selected range animates with a layout transition; price counter animates.
- Pay panel: countdown ring (amber); UTR input shows a green check at 12 digits.
- "Verifying payment…": breathing pulse + rotating hint text ("Checking bank email…", "Waiting for the provider…").
- **Confirmed:** SVG checkmark stroke draw-in + canvas-confetti burst + address card slides up.
- Provider dashboard numbers count up. Wizard step indicator animates.
- Login: tab underline slides; the hidden Developer tab fades in.
- Form error: message fades in, border pulses red once (no repeated shaking).

### 7.5 Checklist before calling a page done
Works at 375 px with no sideways scroll · loading + empty + error states exist · dark mode looks intentional · keyboard focus rings visible · images have alt text · touch targets ≥ 44 px · reduced-motion respected.

---

## 8. Glossary (use these exact words in code and UI)
| Term | Meaning |
|---|---|
| User | EV driver who books (role `USER`) |
| Provider | Charging Provider who lists a spot and receives UPI money (role `PROVIDER`) |
| Developer | Hidden role for the console (role `DEVELOPER`) |
| Listing | One bookable charger / parking spot |
| Slot | A 30-minute start time on a listing; a booking spans 1–8 slots |
| Booking | A reservation; status follows the state machine (ARCH §6) |
| Payment | The UTR the user submitted for a booking |
| UTR | 12-digit UPI transaction reference (`^[0-9]{12}$`) |
| Bank alert | An email read from Gmail (or simulated) that may prove a payment |
| Auto-verify / Manual verify | Confirmation by bank email match / by the provider's click |

---

## 9. Demo Script (viva, about 8 minutes)
1. `pnpm demo` → show the terminal QR, then open the tunnel URL on the projector **and** a phone.
2. Landing page → login as **Charging Provider** (`you+provider@gmail.com`) → OTP arrives in Gmail → show the profile with UPI ID and the exact UPI name.
3. Create a listing: 1 car socket + 2 scooter points, capacity in watts, ₹3–₹10/h, full address, "I'm at the charger" GPS pin, then **Take photo** of the building and the charger → publish → it appears on `/search`.
4. On the phone, login as **User** → `/search` → **choose Scooter** (car-only chargers disappear) → tap "Travelling? Mysuru" to show other cities → open a listing (trust panel, labelled photos).
5. Pick a slot → "Book for ₹X" (₹1.50 minimum: 30 min at ₹3/h). A second phone books the same time: it gets the **other free socket**; a third gets "That slot was just taken" (explain the per-socket exclusion constraint).
6. Pay: show the QR, the UPI button and the **"check the name"** warning → pay ₹1.50–₹10 for real **or** skip → enter the UTR.
7. **Auto path:** a real bank email arrives → booking turns CONFIRMED with confetti. Or open the hidden **Developer** tab (5 logo taps) → Simulate alert → CONFIRMED → show the full address, coordinates and "Get directions".
8. **Manual path:** a second booking → the provider's email "Payment received" button → CONFIRMED.
9. **Report flow:** on a third booking tap "Name doesn't match? Don't pay — report it" → booking cancelled, report sheet preselected → send → show the 3 emails (provider gets the reason only) and `/dev/reports` (change status, add a note).
10. Show `/dev/diagnostics` on the phone (secure context, location, UPI link, camera upload), `/dev/alerts`, and the Supabase tables.
11. Explain the key decisions (ARCH §16, incl. per-socket booking, price cap, COMPLETED-only ratings).

**Day before:** open the Supabase dashboard (un-pause), send a test email from `/dev`, run `/dev/diagnostics` on the demo phone, charge the laptop, keep a hotspot ready.

---

## 10. Troubleshooting
| Problem | Fix |
|---|---|
| `P1001` / can't reach DB | Use the **Session pooler** URL (not Direct); check the password; un-pause the project |
| Prisma error about TLS/certificate | Add `?sslmode=require` to the URL; if still failing, pass `ssl: { rejectUnauthorized: false }` to `PrismaPg` (demo only) |
| Shadow database error on `migrate dev` | Re-check that postgis/btree_gist are created **inside** the migration (top lines) |
| Gmail `535 Username and Password not accepted` | Use the app password (not your normal password); 2-Step must be on |
| SMTP/IMAP timeout | Network blocks ports 465/993; switch to a mobile hotspot |
| Tunnel won't start | Delete or rename `~/.cloudflared/config.yaml`; try `--protocol http2`; try a hotspot |
| "Use my location" does nothing on a phone | Open the HTTPS tunnel URL, not `http://192.168.x.x` |
| Map is blank / markers missing | Leaflet CSS not imported or the component rendered on the server; use `dynamic(..., { ssr:false })` |
| UPI button says the payment is not allowed | Some apps block links to personal UPI IDs; scan the QR from another phone or copy the UPI ID |
| Bank email not matched | Look at `/dev/alerts` → match_result tells why (UNTRUSTED → add the domain to `BANK_SENDER_DOMAINS`; PROVIDER_MISMATCH → set `INBOX_OWNER_PROVIDER_EMAIL` or use forwarding) |
| Switching to a new Gmail (e.g. a Plugo account) | 1. On the new account turn on 2-Step Verification, then create an app password at `myaccount.google.com/apppasswords`. 2. In `.env` set `GMAIL_USER=<new address>` and `GMAIL_APP_PASSWORD=<16 chars, no spaces>` (and `INBOX_OWNER_PROVIDER_EMAIL` if you use Mode A). 3. Restart `pnpm demo` (or `pnpm start:all`) so the web server **and** the worker reload `.env`. 4. Open `/dev` → "Send test email" → check it arrives and the outbox shows SENT (FAILED + `535` = wrong app password). |

---

*v1.0 — rewritten for a free, laptop-hosted college demo: build first, test last, 2 small test files only.*
