// "Demo-perfect" data (PLAYBOOK §9, DEMO.md): used by `pnpm db:seed`, `pnpm demo:reset` and the console's "Seed demo data".
// Idempotent: users upsert by email, listings by (provider, title), demo bookings by their fixed PLG-DEMO… reference.
// No "server-only": tsx runs it. No SIMULATED bank alerts are ever created here.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { ConnectorType, Role, type VerifiedVia } from "@/generated/prisma/client";
import { approxCoord } from "@/lib/geo";
import { IST } from "@/lib/time";
import { setAppState } from "@/server/app-state";
import { computeAmountPaise } from "@/server/bookings/pricing";
import { transition } from "@/server/bookings/state-machine";
import { db } from "@/server/db";
import { PLACEHOLDER_COLORS, placeholderPng } from "@/server/dev/placeholder-image";
import { env } from "@/server/env";
import { sniffImageType, stripImageMetadata } from "@/server/storage/image-size";

type ProviderNo = 1 | 2 | 3;
type SeedListing = {
  key: string;
  provider: ProviderNo;
  title: string;
  description: string;
  connectorTypes: ConnectorType[];
  powerWatts: number;
  carSockets: number;
  scooterPoints: number;
  pricePerHourPaise: number;
  buildingName: string;
  addressLine: string;
  landmark: string;
  /** km (north, east) from SEED_CENTER, or a fixed spot in another city (the "travelling" demo). */
  at: { offsetKm: [number, number] } | { lat: number; lng: number; city: string; state: string; pincode: string };
};

const LISTINGS: SeedListing[] = [
  { key: "green-leaf", provider: 1, title: "Green Leaf Apartments – Basement B2", description: "Covered basement bay with a 7.4 kW Type 2 wallbox and three scooter plug points. Security lets you in after you show the booking.", connectorTypes: [ConnectorType.TYPE2], powerWatts: 9000, carSockets: 2, scooterPoints: 3, pricePerHourPaise: 600, buildingName: "Green Leaf Apartments, Block B", addressLine: "12, 5th Cross Road, HAL 2nd Stage", landmark: "Opposite the park gate", at: { offsetKm: [0.4, 0.3] } },
  { key: "sri-ganesh", provider: 2, title: "Sri Ganesh Stores – Front Parking", description: "Two 5A/15A plug points next to the shop's two-wheeler parking. Grab a filter coffee while you charge.", connectorTypes: [], powerWatts: 2000, carSockets: 0, scooterPoints: 2, pricePerHourPaise: 300, buildingName: "Sri Ganesh Stores, No. 48", addressLine: "100 Feet Road, Indiranagar", landmark: "Next to the bus stop", at: { offsetKm: [-0.8, 0.6] } },
  { key: "lakeview", provider: 1, title: "Lakeview Villa – Covered Driveway", description: "Private covered driveway with a Type 2 wallbox and one scooter socket. Five minutes' walk from the lake.", connectorTypes: [ConnectorType.TYPE2], powerWatts: 7400, carSockets: 1, scooterPoints: 1, pricePerHourPaise: 800, buildingName: "Lakeview Villa, No. 7", addressLine: "Lake Road, Domlur Layout", landmark: "Near the lake walking path", at: { offsetKm: [2.4, 1.5] } },
  { key: "technest", provider: 3, title: "TechNest Co-working – Visitor Bay", description: "CCS2 DC fast charger and a Type 2 point in the visitor parking. Reception will guide you to the bay.", connectorTypes: [ConnectorType.CCS2, ConnectorType.TYPE2], powerWatts: 30000, carSockets: 2, scooterPoints: 0, pricePerHourPaise: 1000, buildingName: "TechNest Co-working, 3rd Floor", addressLine: "Old Airport Road, Murugeshpalya", landmark: "Visitor parking, gate 2", at: { offsetKm: [1.6, -1.2] } },
  { key: "annapoorna", provider: 2, title: "Annapoorna Mess – Side Lane", description: "Four scooter plug points under a shade in the side lane. Meals and chai available.", connectorTypes: [], powerWatts: 3000, carSockets: 0, scooterPoints: 4, pricePerHourPaise: 400, buildingName: "Annapoorna Mess, No. 21", addressLine: "8th Main Road, Jeevan Bhima Nagar", landmark: "Behind the temple", at: { offsetKm: [-1.9, -1.4] } },
  { key: "prestige", provider: 1, title: "Prestige Meadows – Tower C Parking", description: "Reserved bay with a Bharat AC-001 point plus two scooter sockets. Well lit, CCTV covered.", connectorTypes: [ConnectorType.BHARAT_AC001, ConnectorType.SOCKET_15A], powerWatts: 6600, carSockets: 1, scooterPoints: 2, pricePerHourPaise: 500, buildingName: "Prestige Meadows, Tower C", addressLine: "Airport Road, Kodihalli", landmark: "Tower C basement entry", at: { offsetKm: [1.1, 2.1] } },
  { key: "dr-rao", provider: 3, title: "Dr. Rao's Clinic – Rear Car Park", description: "CHAdeMO and CCS2 charger in the clinic's rear car park. Open all day, every day.", connectorTypes: [ConnectorType.CHADEMO, ConnectorType.CCS2], powerWatts: 25000, carSockets: 2, scooterPoints: 0, pricePerHourPaise: 900, buildingName: "Dr. Rao's Family Clinic", addressLine: "17th Cross Road, Defence Colony", landmark: "Rear gate on the service lane", at: { offsetKm: [-0.6, -2.8] } },
  { key: "chai-point", provider: 2, title: "Chai Point Corner – Two-wheeler Bay", description: "Three scooter plug points at the corner tea shop. Ideal for a quick top-up on the way.", connectorTypes: [], powerWatts: 2200, carSockets: 0, scooterPoints: 3, pricePerHourPaise: 350, buildingName: "Chai Point Corner, Shop 3", addressLine: "CMH Road, Indiranagar", landmark: "Opposite the metro exit", at: { offsetKm: [0.2, -0.9] } },
  { key: "mysuru-palace", provider: 1, title: "Palace Road Guest House – Courtyard", description: "Type 2 wallbox and two scooter points in a guest-house courtyard, 10 minutes from Mysuru Palace. Handy on a Bengaluru–Mysuru trip.", connectorTypes: [ConnectorType.TYPE2], powerWatts: 7400, carSockets: 1, scooterPoints: 2, pricePerHourPaise: 600, buildingName: "Palace Road Guest House", addressLine: "Sayyaji Rao Road, Devaraja Mohalla", landmark: "Behind the reception", at: { lat: 12.3086, lng: 76.6499, city: "Mysuru", state: "Karnataka", pincode: "570001" } },
  { key: "kaveri", provider: 2, title: "Kaveri Tea Stall – Ring Road", description: "Four scooter plug points at a tea stall on the ring road. Shade and seating while you wait.", connectorTypes: [], powerWatts: 3000, carSockets: 0, scooterPoints: 4, pricePerHourPaise: 400, buildingName: "Kaveri Tea Stall", addressLine: "Outer Ring Road, Vijayanagar 4th Stage", landmark: "Next to the petrol pump", at: { lat: 12.3262, lng: 76.6203, city: "Mysuru", state: "Karnataka", pincode: "570017" } },
];

/** Paid, finished bookings with ratings: providers 1 and 2 earn "Trusted provider" (≥3 completed, avg ≥4); provider 3 stays new. */
const COMPLETED = [
  { ref: "PLG-DEMOAA", listing: "green-leaf", user: 1, vehicle: "CAR", daysAgo: 9, hour: 10, minutes: 60, rating: 5, comment: "Easy to find with the directions. Security was helpful." },
  { ref: "PLG-DEMOAB", listing: "lakeview", user: 2, vehicle: "CAR", daysAgo: 7, hour: 17, minutes: 90, rating: 5, comment: "Clean driveway, charger worked first time." },
  { ref: "PLG-DEMOAC", listing: "green-leaf", user: 2, vehicle: "SCOOTER", daysAgo: 5, hour: 9, minutes: 60, rating: 4, comment: "Good spot, a little dark in the basement." },
  { ref: "PLG-DEMOAD", listing: "prestige", user: 1, vehicle: "CAR", daysAgo: 3, hour: 14, minutes: 120, rating: 5, comment: "Exactly as in the photos. Will book again." },
  { ref: "PLG-DEMOAE", listing: "sri-ganesh", user: 1, vehicle: "SCOOTER", daysAgo: 8, hour: 11, minutes: 60, rating: 4, comment: "Quick top-up while shopping." },
  { ref: "PLG-DEMOAF", listing: "annapoorna", user: 2, vehicle: "SCOOTER", daysAgo: 6, hour: 13, minutes: 90, rating: 5, comment: "Charged during lunch. Very friendly owner." },
  { ref: "PLG-DEMOAG", listing: "chai-point", user: 1, vehicle: "SCOOTER", daysAgo: 2, hour: 8, minutes: 30, rating: 4, comment: "" },
] as const;

/** One payment for the provider to check on the dashboard (created through the real transition()). */
const PENDING = { ref: "PLG-DEMOPV", listing: "green-leaf", user: 1, vehicle: "CAR", hour: 11, minutes: 60, utr: "400000000099" } as const;

const KM_PER_DEG_LAT = 111.32;
const PHOTO_DIR = path.join(process.cwd(), "public", "demo-photos");
const EXT_TYPE: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

export type SeedResult = {
  developerId: string;
  userId: string | null;
  providerId: string;
  listings: number;
  completedBookings: number;
  pendingVerification: number;
  warnings: string[];
};

async function upsertUser(email: string, role: Role, data: { fullName: string; city?: string; upiVpa?: string; upiPayeeName?: string }) {
  const lower = email.toLowerCase();
  const before = await db.user.findUnique({ where: { email: lower }, select: { id: true, role: true } });
  const user = await db.user.upsert({ where: { email: lower }, update: { role, ...data }, create: { email: lower, role, ...data } });
  // A role change must never keep old logins alive: delete that user's sessions (SECURITY.md).
  if (before && before.role !== role) await db.session.deleteMany({ where: { userId: user.id } });
  return user;
}

/** Real photos from public/demo-photos (building-*.jpg, charger-*.jpg …) if present; otherwise labelled placeholders. */
function photoPool(kind: "building" | "charger"): string[] {
  try {
    return readdirSync(PHOTO_DIR)
      .filter((f) => f.toLowerCase().startsWith(kind) && EXT_TYPE[path.extname(f).toLowerCase()])
      .sort();
  } catch {
    return [];
  }
}

async function ensurePhotos(listingId: string, title: string, index: number) {
  const storage = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage.from(env.SUPABASE_PHOTO_BUCKET);
  const existing = await db.listingPhoto.findMany({ where: { listingId }, select: { id: true, kind: true, storagePath: true } });
  for (const [order, kind] of (["BUILDING", "CHARGER"] as const).entries()) {
    const pool = photoPool(kind === "BUILDING" ? "building" : "charger");
    const ofKind = existing.filter((p) => p.kind === kind);
    const placeholderOnly = ofKind.length > 0 && ofKind.every((p) => p.storagePath.endsWith(`demo-${kind.toLowerCase()}.png`));
    if (ofKind.length > 0 && !(placeholderOnly && pool.length > 0)) continue; // already has photos: upload once only

    let bytes: Buffer;
    let contentType: string;
    let file: string;
    if (pool.length > 0) {
      file = pool[index % pool.length]!;
      const raw = readFileSync(path.join(PHOTO_DIR, file));
      const sniffed = sniffImageType(raw);
      if (!sniffed) throw new Error(`public/demo-photos/${file} is not a JPEG, PNG or WebP image`);
      bytes = stripImageMetadata(raw, sniffed); // never publish the camera's GPS position
      contentType = sniffed;
    } else {
      const { top, bottom } = PLACEHOLDER_COLORS[kind];
      bytes = placeholderPng(1280, 960, top, bottom);
      contentType = "image/png";
      file = `demo-${kind.toLowerCase()}.png`;
    }
    const storagePath = pool.length > 0 ? `${listingId}/demo-${kind.toLowerCase()}-${file}` : `${listingId}/${file}`;
    const { error } = await storage.upload(storagePath, bytes, { contentType, upsert: true });
    if (error) throw new Error(error.message);
    if (placeholderOnly) await db.listingPhoto.deleteMany({ where: { id: { in: ofKind.map((p) => p.id) } } });
    await db.listingPhoto.create({
      data: {
        listingId,
        storagePath,
        kind,
        sortOrder: order,
        altText: `${title}: ${kind === "BUILDING" ? "building and entrance" : "charging station"}${pool.length ? "" : " (demo placeholder)"}`,
      },
    });
  }
}

export async function seedDemoData(): Promise<SeedResult> {
  const warnings: string[] = [];
  const city = "Bengaluru";
  const emails = {
    developer: env.DEVELOPER_EMAILS[0]!,
    user1: env.SEED_USER_EMAIL.toLowerCase(),
    user2: env.SEED_USER2_EMAIL.toLowerCase(),
    provider1: env.SEED_PROVIDER_EMAIL.toLowerCase(),
    provider2: env.SEED_PROVIDER2_EMAIL.toLowerCase(),
    provider3: env.SEED_PROVIDER3_EMAIL.toLowerCase(),
  };
  // One role per email (ARCHITECTURE §4): never let a later upsert silently flip an account's role.
  const seen = new Map<string, string>();
  for (const [who, email] of Object.entries(emails)) {
    if (seen.has(email)) throw new Error(`${who} and ${seen.get(email)} use the same email (${email}); give each demo account its own +alias.`);
    seen.set(email, who);
  }

  const upi = { upiVpa: env.SEED_PROVIDER_UPI, upiPayeeName: env.SEED_PROVIDER_UPI_NAME };
  const developer = await upsertUser(emails.developer, Role.DEVELOPER, { fullName: "Plugo Developer" });
  const users = {
    1: await upsertUser(emails.user1, Role.USER, { fullName: "Asha Rao", city }),
    2: await upsertUser(emails.user2, Role.USER, { fullName: "Vikram Shetty", city }),
  } as const;
  const providers = {
    1: await upsertUser(emails.provider1, Role.PROVIDER, { fullName: "Meera Iyer", city, ...upi }),
    2: await upsertUser(emails.provider2, Role.PROVIDER, { fullName: "Ganesh Kumar", city, ...upi }),
    3: await upsertUser(emails.provider3, Role.PROVIDER, { fullName: "Kiran Rao", city, ...upi }),
  } as const;

  // ── Listings (all complete: full address, exact pin, building + charger photos) ──
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((env.SEED_CENTER_LAT * Math.PI) / 180);
  const listingIds = new Map<string, { id: string; providerId: string; pricePerHourPaise: number; title: string }>();
  for (const [i, l] of LISTINGS.entries()) {
    const { at, key, provider, ...fields } = l;
    const place =
      "offsetKm" in at
        ? { lat: env.SEED_CENTER_LAT + at.offsetKm[0] / KM_PER_DEG_LAT, lng: env.SEED_CENTER_LNG + at.offsetKm[1] / kmPerDegLng, city, state: "Karnataka", pincode: "560008" }
        : at;
    const providerId = providers[provider].id;
    const data = {
      ...fields,
      providerId,
      city: place.city,
      state: place.state,
      pincode: place.pincode,
      lat: place.lat,
      lng: place.lng,
      approxLat: approxCoord(place.lat),
      approxLng: approxCoord(place.lng),
      openMinute: 7 * 60,
      closeMinute: 22 * 60,
      openDays: [1, 2, 3, 4, 5, 6, 7],
      accessInstructions: "Show your Plugo booking reference at the gate. The charger is marked with a green Plugo sticker.",
      isActive: true,
    };
    const existing = await db.listing.findFirst({ where: { providerId, title: l.title }, select: { id: true } });
    const saved = existing ? await db.listing.update({ where: { id: existing.id }, data }) : await db.listing.create({ data });
    listingIds.set(key, { id: saved.id, providerId, pricePerHourPaise: saved.pricePerHourPaise, title: saved.title });
    try {
      await ensurePhotos(saved.id, l.title, i);
    } catch (err) {
      warnings.push(`Photos for "${l.title}" failed (${err instanceof Error ? err.message : String(err)}); it stays hidden from search until it has photos.`);
    }
  }
  // Older demo listings from earlier seeds are hidden (not deleted: past bookings may point at them).
  const keep = LISTINGS.map((l) => l.title);
  await db.listing.updateMany({
    where: { providerId: { in: Object.values(providers).map((p) => p.id) }, title: { notIn: keep }, isActive: true },
    data: { isActive: false },
  });

  // ── Past COMPLETED bookings with ratings (history only: inserted with their full audit trail) ──
  const todayIst = DateTime.now().setZone(IST).startOf("day");
  let completedBookings = 0;
  for (const [i, b] of COMPLETED.entries()) {
    if (await db.booking.findUnique({ where: { reference: b.ref }, select: { id: true } })) {
      completedBookings++;
      continue;
    }
    const l = listingIds.get(b.listing)!;
    const user = users[b.user];
    const startAt = todayIst.minus({ days: b.daysAgo }).plus({ hours: b.hour }).toJSDate();
    const endAt = new Date(startAt.getTime() + b.minutes * 60_000);
    const createdAt = new Date(startAt.getTime() - 26 * 60 * 60_000);
    const paidAt = new Date(createdAt.getTime() + 5 * 60_000);
    const confirmedAt = new Date(createdAt.getTime() + 12 * 60_000);
    const completedAt = new Date(endAt.getTime() + 5 * 60_000);
    const amountPaise = computeAmountPaise(l.pricePerHourPaise, b.minutes);
    const via: VerifiedVia = i % 2 === 0 ? "PROVIDER_DASHBOARD" : "PROVIDER_EMAIL_LINK";
    await db.$transaction(async (tx) => {
      const booking = await tx.booking.create({
        data: {
          reference: b.ref,
          listingId: l.id,
          userId: user.id,
          providerId: l.providerId,
          vehicleType: b.vehicle,
          socketNo: 1,
          startAt,
          endAt,
          durationMinutes: b.minutes,
          amountPaise,
          payeeVpa: env.SEED_PROVIDER_UPI,
          payeeName: env.SEED_PROVIDER_UPI_NAME,
          status: "COMPLETED",
          paymentExpiresAt: new Date(createdAt.getTime() + env.PAYMENT_WINDOW_MIN * 60_000),
          verificationExpiresAt: new Date(paidAt.getTime() + env.VERIFICATION_TTL_HOURS * 60 * 60_000),
          confirmedAt,
          confirmedVia: via,
          completedAt,
          createdAt,
        },
      });
      await tx.payment.create({
        data: { bookingId: booking.id, utr: `40000000${String(10 + i).padStart(4, "0")}`, amountPaise, status: "VERIFIED", submittedAt: paidAt, verifiedAt: confirmedAt, verifiedVia: via },
      });
      await tx.bookingEvent.createMany({
        data: [
          { bookingId: booking.id, fromStatus: null, toStatus: "PENDING_PAYMENT", actorType: "USER", actorId: user.id, createdAt },
          { bookingId: booking.id, fromStatus: "PENDING_PAYMENT", toStatus: "PENDING_VERIFICATION", actorType: "USER", actorId: user.id, createdAt: paidAt },
          { bookingId: booking.id, fromStatus: "PENDING_VERIFICATION", toStatus: "CONFIRMED", actorType: "PROVIDER", actorId: l.providerId, createdAt: confirmedAt },
          { bookingId: booking.id, fromStatus: "CONFIRMED", toStatus: "COMPLETED", actorType: "SYSTEM", createdAt: completedAt },
        ],
      });
      await tx.review.create({
        data: { bookingId: booking.id, listingId: l.id, rating: b.rating, comment: b.comment, createdAt: new Date(completedAt.getTime() + 60 * 60_000) },
      });
    });
    completedBookings++;
  }

  // ── One payment waiting for the provider (tomorrow 11:00 IST), through the real UTR → transition() path ──
  let pendingVerification = 0;
  const pending = await db.booking.findUnique({ where: { reference: PENDING.ref }, select: { status: true } });
  if (pending) {
    if (pending.status === "PENDING_VERIFICATION") pendingVerification = 1;
    else warnings.push(`${PENDING.ref} is now ${pending.status}; run pnpm demo:reset for a fresh payment to check.`);
  } else {
    const l = listingIds.get(PENDING.listing)!;
    const user = users[PENDING.user];
    const startAt = todayIst.plus({ days: 1, hours: PENDING.hour }).toJSDate();
    const amountPaise = computeAmountPaise(l.pricePerHourPaise, PENDING.minutes);
    const now = new Date();
    const booking = await db.booking.create({
      data: {
        reference: PENDING.ref,
        listingId: l.id,
        userId: user.id,
        providerId: l.providerId,
        vehicleType: PENDING.vehicle,
        socketNo: 1,
        startAt,
        endAt: new Date(startAt.getTime() + PENDING.minutes * 60_000),
        durationMinutes: PENDING.minutes,
        amountPaise,
        payeeVpa: env.SEED_PROVIDER_UPI,
        payeeName: env.SEED_PROVIDER_UPI_NAME,
        paymentExpiresAt: new Date(now.getTime() + env.PAYMENT_WINDOW_MIN * 60_000),
      },
    });
    await db.bookingEvent.create({ data: { bookingId: booking.id, fromStatus: null, toStatus: "PENDING_PAYMENT", actorType: "USER", actorId: user.id } });
    // Same as submitUtr: payment row + transition() (sets the verification deadline, emails the provider the confirm/reject links).
    await db.$transaction(async (tx) => {
      await tx.payment.create({ data: { bookingId: booking.id, utr: PENDING.utr, amountPaise } });
      await transition({ tx, bookingId: booking.id, from: "PENDING_PAYMENT", to: "PENDING_VERIFICATION", actor: { type: "USER", id: user.id } });
    });
    pendingVerification = 1;
  }

  await setAppState("demo_seeded_at", new Date().toISOString());
  if (photoPool("building").length === 0 || photoPool("charger").length === 0) {
    warnings.push("No real photos in public/demo-photos (building-*.jpg, charger-*.jpg), so listings use labelled placeholders.");
  }
  return {
    developerId: developer.id,
    userId: users[1].id,
    providerId: providers[1].id,
    listings: LISTINGS.length,
    completedBookings,
    pendingVerification,
    warnings,
  };
}

/** What a correct seed looks like (pnpm demo:check). */
export const DEMO_EXPECTED = {
  listings: LISTINGS.length,
  titles: LISTINGS.map((l) => l.title),
  completedRefs: COMPLETED.map((b) => b.ref),
  pendingRef: PENDING.ref,
} as const;
