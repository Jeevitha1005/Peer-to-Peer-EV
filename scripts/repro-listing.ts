// Listing-creation reproduction (Phase 12, item 8) against a RUNNING server (pnpm start:all).
// Needs a Charging Provider session (the Developer role can't create listings):
//   PowerShell: $env:SMOKE_PROVIDER_COOKIE="…"; pnpm tsx scripts/repro-listing.ts
// Creates 3 hidden test listings titled "Repro test …":
//   1. valid listing + 2 valid photos + publish (then hidden again)  → 201/201/201/200
//   2. a 500 px photo                                               → 400 PHOTO_TOO_SMALL
//   3. missing pincode                                              → 400 LISTING_VALIDATION (field "pincode")
// Then read the server terminal for listing.create.step / listing.create.failed lines.
import "dotenv/config";
import { PLACEHOLDER_COLORS, placeholderPng } from "@/server/dev/placeholder-image";

const BASE = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const raw = process.env.SMOKE_PROVIDER_COOKIE;
const cookie = raw ? (raw.includes("=") ? raw : `plugo_session=${raw}`) : "";

type Res = { status: number; ms: number; data: Record<string, unknown> & { id?: string; error?: { code?: string; message?: string; field?: string } } };

async function call(method: string, path: string, body?: unknown, form?: FormData): Promise<Res> {
  const started = Date.now();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { cookie, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  return { status: res.status, ms: Date.now() - started, data: (await res.json().catch(() => ({}))) as Res["data"] };
}

const photo = (kind: "BUILDING" | "CHARGER", w: number, h: number) => {
  const form = new FormData();
  const { top, bottom } = PLACEHOLDER_COLORS[kind];
  form.set("file", new Blob([new Uint8Array(placeholderPng(w, h, top, bottom))], { type: "image/png" }), `${kind}.png`);
  form.set("kind", kind);
  return form;
};

let failed = false;
function check(name: string, r: Res, status: number, code?: string, field?: string) {
  const ok = r.status === status && (!code || r.data.error?.code === code) && (!field || r.data.error?.field === field);
  if (!ok) failed = true;
  const got = r.data.error ? `${r.data.error.code}${r.data.error.field ? `/${r.data.error.field}` : ""}: ${r.data.error.message}` : "ok";
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(34)} HTTP ${r.status} ${String(r.ms).padStart(5)} ms  ${got}`);
  return ok;
}

const listing = (title: string) => ({
  title,
  description: "Created by scripts/repro-listing.ts",
  carSockets: 1,
  scooterPoints: 1,
  connectorTypes: ["TYPE2"],
  powerWatts: 7400,
  lat: Number(process.env.SEED_CENTER_LAT ?? 12.9784),
  lng: Number(process.env.SEED_CENTER_LNG ?? 77.6408),
  buildingName: "No. 1, Repro House",
  addressLine: "1st Cross Road",
  landmark: "",
  city: "Bengaluru",
  state: "Karnataka",
  pincode: "560038",
  accessInstructions: "",
  openMinute: 480,
  closeMinute: 1200,
  openDays: [1, 2, 3, 4, 5, 6, 7],
  pricePerHourPaise: 500,
  isActive: false,
});

async function main() {
  if (!cookie) {
    console.error("Set SMOKE_PROVIDER_COOKIE (the plugo_session cookie of a Charging Provider). The Developer role can't create listings.");
    process.exit(1);
  }
  const me = await call("GET", "/api/me");
  if (me.data.role !== "PROVIDER") {
    console.error(`SMOKE_PROVIDER_COOKIE is not a Provider session (HTTP ${me.status}, role ${String(me.data.role)}).`);
    process.exit(1);
  }

  // 1. Valid listing, 2 valid photos, publish.
  const a = await call("POST", "/api/provider/listings", listing(`Repro test valid ${Date.now()}`));
  if (check("1. create valid listing", a, 201) && a.data.id) {
    check("1. building photo 1280×960", await call("POST", `/api/provider/listings/${a.data.id}/photos`, undefined, photo("BUILDING", 1280, 960)), 201);
    check("1. charger photo 1280×960", await call("POST", `/api/provider/listings/${a.data.id}/photos`, undefined, photo("CHARGER", 1280, 960)), 201);
    check("1. publish", await call("PATCH", `/api/provider/listings/${a.data.id}`, { isActive: true }), 200);
    await call("PATCH", `/api/provider/listings/${a.data.id}`, { isActive: false }); // keep test data out of search
  }

  // 2. A 500 px photo.
  const b = await call("POST", "/api/provider/listings", listing(`Repro test small photo ${Date.now()}`));
  if (check("2. create listing", b, 201) && b.data.id) {
    check("2. 500×400 photo rejected", await call("POST", `/api/provider/listings/${b.data.id}/photos`, undefined, photo("CHARGER", 500, 400)), 400, "PHOTO_TOO_SMALL");
  }

  // 3. Missing pincode.
  const noPincode: Partial<ReturnType<typeof listing>> = listing(`Repro test no pincode ${Date.now()}`);
  delete noPincode.pincode;
  check("3. missing pincode rejected", await call("POST", "/api/provider/listings", noPincode), 400, "LISTING_VALIDATION", "pincode");

  console.log(failed ? "\nSome steps FAILED — see listing.create.failed in the server log." : "\nAll steps behaved as expected.");
  process.exitCode = failed ? 1 : 0;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
