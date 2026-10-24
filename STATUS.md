# Plugo — Status (2026-10-24)

"Code done" = written, committed, and passing typecheck, lint and `pnpm build` (unit tests 16/16 at the last run).
"Verified" = seen working against the real database or app. Percentages are honest estimates.

| Feature area | Code done | Verified | Evidence |
|---|---|---|---|
| Core app, Phases 0–11 (OTP login, listings, search, booking, UPI + UTR, auto/manual verify, dev console, tunnel) | 100% | 85% | Phase 11: tests 16/16, smoke 7/7 (before Phase 12); smoke not re-run since |
| Branding: Plugo | 100% | 70% | `git grep -i jeev` = 0 hits outside old migrations; not yet seen on a phone |
| Vehicle choice (scooter/car) | 100% | 85% | API: scooter search hides car-only chargers; no vehicle → 400; scooter slots on car-only → 400 |
| Car sockets, scooter points, capacity (W) | 100% | 70% | DB columns present; search returns the seeded socket counts |
| Per-socket double booking | 100% | 50% | Exclusion constraint present in DB; slot unit tests pass; concurrent API booking not run (no sessions) |
| Pricing ₹3–₹10/h | 100% | 75% | DB: 9/9 prices in 300–1000; schema rejects ₹2 and ₹11; API path not run (needs login) |
| Full address, exact coordinates, building + charger photos | 100% | 15% | Builds; wizard flow not run end to end |
| Incomplete listings hidden (one shared rule) | 100% | 40% | Read-only check: 0 of 8 live listings complete → all hidden, consistent; banner not seen yet |
| Travel search (≤ 50 km, other-city row) | 100% | 90% | Mysuru 50 km search returned both Mysuru listings |
| Ratings + trust panel + payee-name warning | 100% | 5% | Code only |
| Provider reports (sheet, emails, /dev/reports, badge rule) | 100% | 0% | Migration `20261024172612_provider_reports` not applied yet |
| Listing-creation errors (item 8) | 90% | 10% | Codes, step logs, inline errors built; repro needs a provider cookie; root cause not confirmed |
| Phone diagnostics page + camera capture | 100% | 0% | Built; not opened on a phone |
| Real-phone tests (location, live dot, GPay/PhonePe/Paytm, camera) | — | 0% | Not started |
| Docs (ARCHITECTURE v1.1, PLAYBOOK, this file) | 100% | — | |

**Overall:** code ≈ 98%, verified ≈ 43%.

## Known limitations
- `DATABASE_URL` uses Supabase's **Direct** host, which is IPv6-only; on IPv4-only Wi-Fi every DB call fails. Most likely cause of the "page didn't load" error (item 8), but not reproduced. The Session pooler URI must be copied from Supabase (the project is not in ap-south-1).
- Booking pages fail until the provider_reports migration is applied.
- Search shows nothing until `pnpm db:seed` is re-run; the seeded listings then get **placeholder** images, not real photos.
- The seed provider's UPI name is "Demo Provider"; GPay shows the real registered name, so the name check will look like a mismatch unless the profile is updated.
- Emails still come from the personal Gmail until a Plugo Gmail is set up (PLAYBOOK §10).
- Some UPI apps block `upi://pay` links to personal UPI IDs; "Copy UPI ID" is the fallback.
- Trust is signals, not verification: no KYC by design; reports are reviewed by hand; refunds happen outside the app.
- Gallery HEIC photos are rejected (camera photos are JPEG); search filters incomplete listings after a 100-row SQL limit (fine at demo scale).
- Logged-in checks (smoke, listing repro, concurrent last-socket booking, address reveal) need session cookies and have not run since Phase 12.

## Next 3 steps
1. Run `pnpm prisma migrate deploy` and `pnpm db:seed`, and put the Session pooler URI in `.env`.
2. Log in as User, a second User, Provider and Developer; set the cookies; run `pnpm smoke`, `scripts/repro-listing.ts` and the concurrent last-socket booking.
3. Run `pnpm demo` and do the Android checklist over mobile data using `/dev/diagnostics`; paste back "Copy all results".
