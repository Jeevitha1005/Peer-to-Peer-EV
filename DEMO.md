# Plugo — Demo day

## 30 minutes before
1. Laptop on charge, sleep off; phone hotspot on (college Wi-Fi often blocks the tunnel or Gmail ports).
2. Open the Supabase dashboard so the project is awake. Run `pnpm prisma migrate deploy` once if `doctor` says migrations are pending.
3. `pnpm demo:reset --yes` → fresh data: 10 complete listings (8 in Bengaluru, 2 in Mysuru), 7 rated past bookings, 1 payment to check.
4. `pnpm demo` → wait for "Plugo is public at https://….trycloudflare.com" and the QR.
5. In a second terminal, run `pnpm demo:check` and expect **READY**. Fix every FAIL line using its hint.
6. Open three browser profiles on the tunnel URL and log in to each (codes arrive in Gmail):
   **User** `SEED_USER_EMAIL` (Asha) · **Provider** `SEED_PROVIDER_EMAIL` (Meera) · **Developer** (5 taps on the footer logo).
7. Phone: open the tunnel URL, log in as the second user (`SEED_USER2_EMAIL`, Vikram), and allow location.

## The 7-minute script
| Min | Account → page | Do | Say (one line) |
|---|---|---|---|
| 0:00 | — → `/` | Show hero, live counters, recent listings | "Plugo lets scooter and car drivers book a neighbour's charger and pay the owner directly by UPI." |
| 0:40 | Provider → `/provider` | Point at **Payments to check** (PLG-DEMOPV) and the stats | "Providers confirm payments here, or Plugo matches the bank's credit email automatically." |
| 1:20 | Provider → `/provider/listings/new` | Sockets, capacity in W, ₹3–₹10/h, "I'm at the charger", Take photo → Publish | "Every listing needs a full address, an exact pin, and building and charger photos before it goes live." |
| 2:20 | Phone (Vikram) → `/search` | Choose **Scooter** → car-only chargers vanish → tap "Travelling? Mysuru" | "Drivers must pick a vehicle, so a scooter rider never sees car-only sockets." |
| 3:00 | Phone → a listing | Trust panel (Trusted provider, ratings) → slot → **Book for ₹X** | "Ratings only come from drivers whose booking was completed." |
| 3:40 | User (Asha) → same slot | Book the same time → gets the **other socket**; a third try says "just taken" | "Double booking is blocked per socket by a Postgres exclusion constraint." |
| 4:20 | Phone → pay panel | Show the QR, "Pay ₹X with UPI" and the name check → pay ₹1.50 **or** enter any 12 digits | "The server computes the amount; the driver pays the provider's UPI ID and enters the UTR." |
| 5:00 | Developer → `/dev/simulate` | **Simulate matching alert** → phone turns CONFIRMED (confetti, address, directions) | "With real money, the bank's email does this. Here we simulate the same email." |
| 5:40 | Provider → `/provider` | Confirm PLG-DEMOPV with "Payment received — allow booking" | "The manual path always works, even for banks that only send SMS." |
| 6:10 | User → a new booking | "Name doesn't match? Don't pay — report it" → send → `/dev/reports` | "No KYC: trust comes from verified ratings, reports and the payee-name check." |
| 6:40 | Developer → `/dev` | Green cards for database, worker, Gmail and outbox | "One laptop, a free tunnel, Supabase and Gmail: ₹0 to run." |

## If the internet fails
Run `pnpm build && pnpm start:all`, open `http://localhost:3000` on the laptop only, and skip the phone. Pay with any 12-digit UTR, then use **Developer → Simulate bank alert** to confirm. Geolocation works on localhost; the map tiles need the internet, so search by city name.

## If Gmail fails (no OTP emails)
Set `AUTH_DEV_SHOW_OTP=true` in `.env`, restart, and read the 6-digit code from the terminal. Confirm payments with the provider dashboard button (manual path), not email links. Check `/dev` → outbox for the error (`535` = app password).

## Likely evaluator questions
1. **Why no payment gateway?** Gateways charge fees and need KYC; direct UPI plus a verified UTR costs ₹0.
2. **How do you know the payment is real?** A trusted bank email with the same UTR and amount, or the provider's explicit confirmation.
3. **What stops double booking?** A Postgres exclusion constraint on (listing, vehicle type, socket, time range); the app only adds friendly errors.
4. **Can a driver fake a UTR?** A fake UTR never matches a bank email, so the booking stays unconfirmed and then expires. UTRs are unique and rate-limited.
5. **Why is the address hidden?** Privacy: only an approximate area shows until payment is verified.
6. **How is the price decided?** The provider sets ₹3–₹10/h; the server computes paise for 30-minute steps (minimum ₹1.50).
7. **Why email OTP instead of passwords or SMS?** It's free, there are no passwords to leak, and SMS costs money.
8. **What if the provider lies about not receiving payment?** The driver reports it, a developer reviews it, and repeated reports hide the Trusted badge.
9. **How does it scale?** One Next.js app plus a worker; the database and storage are managed by Supabase. For real use it would move to a host with a fixed URL.
10. **What would you add next?** UPI intent verification through a bank API, refunds handled in the app, and provider payouts once KYC is allowed.
