// Smoke test (PLAYBOOK Phase 11) against a RUNNING server (pnpm dev / pnpm start:all).
// Log in in the browser as a User and as the Developer, copy each `plugo_session` cookie
// (DevTools → Application → Cookies), then:
//
//   PowerShell: $env:SMOKE_USER_COOKIE="…"; $env:SMOKE_DEV_COOKIE="…"; pnpm smoke
//   bash:       SMOKE_USER_COOKIE=… SMOKE_DEV_COOKIE=… pnpm smoke
//
// Optional: SMOKE_BASE_URL (default http://localhost:3000). Uses SEED_CENTER_LAT/LNG from .env.
// Steps: nearby search → slots → book → submit UTR 499999999999 → simulate bank alert → expect CONFIRMED.
import "dotenv/config";

const BASE = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const UTR = "499999999999";
const asCookie = (v: string | undefined) => (v ? (v.includes("=") ? v : `plugo_session=${v}`) : "");
const userCookie = asCookie(process.env.SMOKE_USER_COOKIE);
const devCookie = asCookie(process.env.SMOKE_DEV_COOKIE);

type Json = Record<string, unknown> & { error?: { code?: string; message?: string } };

async function call(method: string, path: string, cookie: string, body?: unknown): Promise<{ status: number; data: Json }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Json;
  return { status: res.status, data };
}

let failed = false;
function step(name: string, ok: boolean, detail: string): boolean {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(28)} ${detail}`);
  if (!ok) failed = true;
  return ok;
}
const why = (r: { status: number; data: Json }) => `HTTP ${r.status} ${r.data.error?.code ?? ""} ${r.data.error?.message ?? ""}`.trim();

async function main() {
  if (!userCookie || !devCookie) {
    console.error("Set SMOKE_USER_COOKIE and SMOKE_DEV_COOKIE (the plugo_session cookie of a User and of the Developer).");
    process.exit(1);
  }
  const lat = process.env.SEED_CENTER_LAT ?? "12.9784";
  const lng = process.env.SEED_CENTER_LNG ?? "77.6408";

  const me = await call("GET", "/api/me", userCookie);
  const dev = await call("GET", "/api/dev/status", devCookie);
  if (!step("sessions", me.data.role === "USER" && dev.status === 200, me.data.role === "USER" ? `user ${String(me.data.email)}, developer ok` : `user cookie: ${why(me)} · dev cookie: ${why(dev)}`)) return;

  const near = await call("GET", `/api/listings/nearby?lat=${lat}&lng=${lng}&radiusKm=25&vehicle=CAR`, "");
  const listings = Array.isArray(near.data) ? (near.data as { id: string; title: string }[]) : [];
  if (!step("nearby search", listings.length > 0, listings.length ? `${listings.length} listings, using "${listings[0]!.title}"` : why(near) || "no listings — run pnpm db:seed")) return;
  const listingId = listings[0]!.id;

  const today = await call("GET", `/api/listings/${listingId}/slots?vehicle=CAR`, "");
  const days = (today.data.days as { date: string; open: boolean }[] | undefined) ?? [];
  const day = days.slice(1).find((d) => d.open);
  const slotsRes = day ? await call("GET", `/api/listings/${listingId}/slots?vehicle=CAR&date=${day.date}`, "") : today;
  const slots = (slotsRes.data.slots as { startAt: string; label: string; maxDurationMinutes: number }[] | undefined) ?? [];
  const slot = slots.find((s) => s.maxDurationMinutes >= 60);
  if (!step("slots", Boolean(slot), slot ? `${day?.date} ${slot.label} (${slots.length} free)` : why(slotsRes) || "no free 1-hour slot")) return;

  const book = await call("POST", "/api/bookings", userCookie, { listingId, vehicleType: "CAR", startAt: slot!.startAt, durationMinutes: 60 });
  if (!step("book", book.status === 201 && book.data.status === "PENDING_PAYMENT", book.status === 201 ? `${String(book.data.reference)} PENDING_PAYMENT` : why(book))) return;
  const bookingId = String(book.data.id);

  const utr = await call("POST", `/api/bookings/${bookingId}/utr`, userCookie, { utr: UTR });
  const utrHint = utr.data.error?.code === "UTR_ALREADY_USED" ? " — an earlier smoke run used it: press 'Reset demo data' in /dev, then run again" : "";
  if (!step("submit UTR", utr.data.status === "PENDING_VERIFICATION", utr.status === 200 ? `UTR ${UTR} → PENDING_VERIFICATION` : why(utr) + utrHint)) return;

  const booking = await call("GET", `/api/bookings/${bookingId}`, userCookie);
  const rows = await call("GET", "/api/dev/bookings?limit=50", devCookie);
  const providerId = (Array.isArray(rows.data) ? (rows.data as { id: string; providerId: string }[]) : []).find((b) => b.id === bookingId)?.providerId;
  const amountPaise = Number(booking.data.amountPaise);
  const sim = await call("POST", "/api/dev/simulate-alert", devCookie, { utr: UTR, amountRupees: amountPaise / 100, providerId });
  if (!step("simulate bank alert", sim.data.matchResult === "MATCHED", sim.status === 200 ? `match result: ${String(sim.data.matchResult)}` : why(sim))) return;

  const final = await call("GET", `/api/bookings/${bookingId}`, userCookie);
  step("booking CONFIRMED", final.data.status === "CONFIRMED", `status ${String(final.data.status)}${final.data.location ? ", address revealed" : ""}`);
}

main()
  .catch((err: unknown) => {
    step("run", false, err instanceof Error ? err.message : String(err));
  })
  .finally(() => {
    console.log(failed ? "\nSMOKE FAILED" : "\nSMOKE PASSED");
    process.exit(failed ? 1 : 0);
  });
