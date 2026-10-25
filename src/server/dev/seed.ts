// Demo data (PLAYBOOK Phase 2, updated in Phase 12): used by `pnpm db:seed` and the developer console's "Seed demo data".
// Idempotent: upserts users by email and listings by (provider, title). No "server-only": tsx runs it.
import { createClient } from "@supabase/supabase-js";
import { ConnectorType, Role } from "@/generated/prisma/client";
import { approxCoord } from "@/lib/geo";
import { db } from "@/server/db";
import { PLACEHOLDER_COLORS, placeholderPng } from "@/server/dev/placeholder-image";
import { env } from "@/server/env";

type SeedListing = {
  title: string;
  description: string;
  connectorTypes: ConnectorType[];
  powerWatts: number;
  carSockets: number;
  scooterPoints: number;
  pricePerHourPaise: number;
  landmark: string;
  /** km (north, east) from SEED_CENTER, or a fixed spot in another city (the "travelling" demo). */
  at: { offsetKm: [number, number] } | { lat: number; lng: number; city: string; state: string; pincode: string };
};

const LISTINGS: SeedListing[] = [
  {
    title: "Green Villa Home Charger",
    description: "Wall-mounted Type 2 charger in a covered driveway, plus a plug point for scooters. Quiet lane, easy to reverse in.",
    connectorTypes: [ConnectorType.TYPE2],
    powerWatts: 7400,
    carSockets: 1,
    scooterPoints: 1,
    pricePerHourPaise: 800,
    landmark: "Opposite the park gate",
    at: { offsetKm: [0.4, 0.3] },
  },
  {
    title: "Corner Bakery Scooter Point",
    description: "Two 5A/15A plug points next to the bakery's two-wheeler parking. Grab a coffee while you charge.",
    connectorTypes: [],
    powerWatts: 2000,
    carSockets: 0,
    scooterPoints: 2,
    pricePerHourPaise: 300,
    landmark: "Next to the bakery",
    at: { offsetKm: [-0.8, 0.6] },
  },
  {
    title: "Tech Park Fast Charger",
    description: "CCS2 DC fast charger and a Type 2 point in the visitor parking of a tech park. Security will guide you.",
    connectorTypes: [ConnectorType.CCS2, ConnectorType.TYPE2],
    powerWatts: 30000,
    carSockets: 2,
    scooterPoints: 0,
    pricePerHourPaise: 1000,
    landmark: "Visitor parking, gate 2",
    at: { offsetKm: [1.6, -1.2] },
  },
  {
    title: "Apartment Basement Spot",
    description: "Reserved basement parking with a Bharat AC001 point and three scooter plug points. Covered and well lit.",
    connectorTypes: [ConnectorType.BHARAT_AC001, ConnectorType.SOCKET_15A],
    powerWatts: 6600,
    carSockets: 1,
    scooterPoints: 3,
    pricePerHourPaise: 500,
    landmark: "Block B basement",
    at: { offsetKm: [-1.9, -1.4] },
  },
  {
    title: "Lake View Garage Charger",
    description: "Private garage with a 7,400 W Type 2 wallbox. Five minutes' walk from the lake.",
    connectorTypes: [ConnectorType.TYPE2],
    powerWatts: 7400,
    carSockets: 1,
    scooterPoints: 0,
    pricePerHourPaise: 700,
    landmark: "Near the lake walking path",
    at: { offsetKm: [2.4, 1.5] },
  },
  {
    title: "Clinic Car Park CHAdeMO",
    description: "CHAdeMO and CCS2 charger in a clinic's car park. Available all day, every day.",
    connectorTypes: [ConnectorType.CHADEMO, ConnectorType.CCS2],
    powerWatts: 25000,
    carSockets: 2,
    scooterPoints: 2,
    pricePerHourPaise: 900,
    landmark: "Behind the clinic",
    at: { offsetKm: [-0.6, -2.8] },
  },
  {
    title: "Mysuru Palace Road Charger",
    description: "Type 2 wallbox and scooter points in a guest-house courtyard, 10 minutes from the palace. Handy on a Bengaluru–Mysuru trip.",
    connectorTypes: [ConnectorType.TYPE2],
    powerWatts: 7400,
    carSockets: 1,
    scooterPoints: 2,
    pricePerHourPaise: 600,
    landmark: "Behind the guest house reception",
    at: { lat: 12.3086, lng: 76.6499, city: "Mysuru", state: "Karnataka", pincode: "570001" },
  },
  {
    title: "Mysuru Ring Road Scooter Stop",
    description: "Four scooter plug points at a tea stall on the ring road. Shade and seating while you wait.",
    connectorTypes: [],
    powerWatts: 3000,
    carSockets: 0,
    scooterPoints: 4,
    pricePerHourPaise: 400,
    landmark: "Next to the tea stall",
    at: { lat: 12.3262, lng: 76.6203, city: "Mysuru", state: "Karnataka", pincode: "570017" },
  },
];

const KM_PER_DEG_LAT = 111.32;

/** Search only shows complete listings (address + a building and a charger photo), so demo listings get labelled placeholders. */
async function ensurePlaceholderPhotos(listingId: string, title: string) {
  const have = new Set((await db.listingPhoto.findMany({ where: { listingId }, select: { kind: true } })).map((p) => p.kind));
  const storage = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage.from(env.SUPABASE_PHOTO_BUCKET);
  for (const [i, kind] of (["BUILDING", "CHARGER"] as const).entries()) {
    if (have.has(kind)) continue;
    const { top, bottom } = PLACEHOLDER_COLORS[kind];
    const path = `${listingId}/demo-${kind.toLowerCase()}.png`;
    const { error } = await storage.upload(path, placeholderPng(1280, 960, top, bottom), { contentType: "image/png", upsert: true });
    if (error) throw new Error(error.message);
    await db.listingPhoto.create({
      data: { listingId, storagePath: path, kind, sortOrder: i, altText: `${title}: demo placeholder (${kind === "BUILDING" ? "building" : "charging station"})` },
    });
  }
}

export type SeedResult = { developerId: string; userId: string | null; providerId: string; listings: number; warnings: string[] };

async function upsertUser(email: string, role: Role, data: { fullName: string; city?: string; upiVpa?: string; upiPayeeName?: string }) {
  const lower = email.toLowerCase();
  const before = await db.user.findUnique({ where: { email: lower }, select: { id: true, role: true } });
  const user = await db.user.upsert({ where: { email: lower }, update: { role, ...data }, create: { email: lower, role, ...data } });
  // A role change must never keep old logins alive: delete that user's sessions (security rule, SECURITY.md).
  if (before && before.role !== role) await db.session.deleteMany({ where: { userId: user.id } });
  return user;
}

export async function seedDemoData(): Promise<SeedResult> {
  const city = "Bengaluru";
  const warnings: string[] = [];
  const developerEmail = env.DEVELOPER_EMAILS[0]!;
  const userEmail = env.SEED_USER_EMAIL.toLowerCase();
  const providerEmail = env.SEED_PROVIDER_EMAIL.toLowerCase();

  // One role per email (ARCHITECTURE §4): never let a later upsert silently flip an account's role.
  const taken = new Set([developerEmail]);
  if (taken.has(providerEmail)) throw new Error("SEED_PROVIDER_EMAIL must differ from the developer email (one role per email).");
  taken.add(providerEmail);

  const developer = await upsertUser(developerEmail, Role.DEVELOPER, { fullName: "Plugo Developer" });
  const provider = await upsertUser(providerEmail, Role.PROVIDER, {
    fullName: "Demo Provider",
    city,
    upiVpa: env.SEED_PROVIDER_UPI,
    upiPayeeName: "Demo Provider",
  });
  let userId: string | null = null;
  if (taken.has(userEmail)) {
    warnings.push(
      "SEED_USER_EMAIL is the same as another seeded account, so no driver account was seeded. Log in as a User with another address (e.g. you+user@gmail.com) — it is created on first login.",
    );
  } else {
    userId = (await upsertUser(userEmail, Role.USER, { fullName: "Demo Driver", city })).id;
  }

  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((env.SEED_CENTER_LAT * Math.PI) / 180);
  for (const [i, l] of LISTINGS.entries()) {
    const { at, ...fields } = l;
    const place =
      "offsetKm" in at
        ? {
            lat: env.SEED_CENTER_LAT + at.offsetKm[0] / KM_PER_DEG_LAT,
            lng: env.SEED_CENTER_LNG + at.offsetKm[1] / kmPerDegLng,
            city,
            state: "Karnataka",
            pincode: "560038",
          }
        : at;
    const data = {
      ...fields,
      providerId: provider.id,
      buildingName: `No. ${12 + i * 7}, ${l.title.split(" ")[0]} House`,
      addressLine: `${i + 3}th Cross Road`,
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
      accessInstructions: "Ring the bell at the gate and mention your Plugo booking reference.",
      isActive: true,
    };
    const existing = await db.listing.findFirst({ where: { providerId: provider.id, title: l.title }, select: { id: true } });
    const saved = existing ? await db.listing.update({ where: { id: existing.id }, data }) : await db.listing.create({ data });
    try {
      await ensurePlaceholderPhotos(saved.id, l.title);
    } catch (err) {
      warnings.push(`Couldn't add demo photos to "${l.title}" (${err instanceof Error ? err.message : String(err)}); it stays hidden from search until it has photos.`);
    }
  }
  // The old "Corner Bakery 15A Socket" demo listing became a scooter point; hide the stale copy if it exists.
  await db.listing.updateMany({ where: { providerId: provider.id, title: "Corner Bakery 15A Socket" }, data: { isActive: false } });

  return { developerId: developer.id, userId, providerId: provider.id, listings: LISTINGS.length, warnings };
}
