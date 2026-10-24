# PROMPTS.md — Copy-Paste Prompts for Building Plugo

> For you (the student), not the AI. Paste one prompt per phase, in order. Start a **new chat** for each phase to save tokens.

---

### Phase 0 — Accounts & tools
**Prompt:** none. Do it yourself.
*Install Node, pnpm, Git and cloudflared, then set up Supabase, a Gmail app password and a GitHub repo, following PLAYBOOK §3 Phase 0. This uses no AI tokens.*

### Phase 1 — Scaffold
```
Read PLAYBOOK.md and do Phase 1.
```
*Creates the Next.js project, installs all packages, sets up env validation, fonts, colours and a styled landing page.*

### Phase 2 — Database
```
Read PLAYBOOK.md and do Phase 2.
```
*Connects Prisma to Supabase, creates all 12 tables plus the no-double-booking rule, and seeds demo data near your city.*

### Phase 3 — Email, worker, login
```
Read PLAYBOOK.md and do Phase 3.
```
*Builds Gmail sending, the background worker, email-OTP login with User/Provider tabs, the hidden Developer tab, and onboarding.*

### Phase 4 — Provider listings
```
Read PLAYBOOK.md and do Phase 4.
```
*Provider profile with UPI ID and a 5-step listing wizard: details, map pin, hours and price, photos, publish.*

### Phase 5 — Search, slots, booking (+ test #1)
```
Read PLAYBOOK.md and do Phase 5, including checkpoint test #1.
```
*Map search, slot picker and booking with price calculation, plus the first small test of pricing and slots.*

### Phase 6 — Payment & manual verification
```
Read PLAYBOOK.md and do Phase 6.
```
*UPI QR and pay button, UTR entry, the provider's "Payment received" button and email links, the confirmation animation, and auto-expiry jobs.*

### Phase 7 — Auto-verify from bank emails (+ test #2)
```
Read PLAYBOOK.md and do Phase 7, including checkpoint test #2.
```
*Worker reads bank alert emails from Gmail, finds the UTR and amount, and auto-confirms the booking. Adds the second small test.*

### Phase 8 — Developer console
```
Read PLAYBOOK.md and do Phase 8.
```
*Hidden /dev console: system status, data tables, email log, bank-alert log, simulate payment, seed and reset.*

### Phase 9 — UI polish
```
Read PLAYBOOK.md and do Phase 9.
```
*Adds all animations, skeletons, empty and error states, dark mode and phone-width fixes, then runs one production build.*

### Phase 10 — Demo hosting
```
Read PLAYBOOK.md and do Phase 10.
```
*Adds `pnpm demo`, which starts the site, the worker and a Cloudflare tunnel, and prints a public link and QR code for phones.*

### Phase 11 — Final testing
```
Read PLAYBOOK.md and do Phase 11. Fix only what fails.
```
*Runs both tests and the smoke script once, then fixes failures only. You then do the manual demo checklist yourself.*

---

## Helper prompts (use only when needed)

**Error appeared**
```
This error came up: <paste error>. Fix it with the smallest change. Don't re-test everything.
```
*Gets a quick, minimal fix without wasting tokens on re-running everything.*

**AI stopped midway**
```
Continue Phase <N> from where you stopped. Don't redo finished steps.
```
*Resumes an unfinished phase without repeating completed work.*

**Check a phase is complete**
```
List what is still missing from Phase <N> in PLAYBOOK.md. Max 5 lines, don't build yet.
```
*A cheap check of what's left before moving to the next phase.*

**Bank email not matching**
```
Here is my bank alert email text: <paste, hide account number>. Update parser.ts so it extracts the UTR and amount.
```
*Teaches the parser your bank's email format so auto-verify works.*
