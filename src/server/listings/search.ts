import "server-only";
import { idSchema } from "@/lib/schemas";
import { db } from "@/server/db";
import { toPhotoDto, type PhotoDto } from "@/server/listings/service";
import { photoUrl } from "@/server/storage/photos";

export type NearbyListingDto = {
  id: string;
  title: string;
  approxLat: number;
  approxLng: number;
  distanceKm: number;
  pricePerHourPaise: number;
  connectorTypes: string[];
  powerWatts: number;
  photoUrl: string | null;
};

type NearbyRow = {
  id: string;
  title: string;
  approx_lat: number;
  approx_lng: number;
  price_per_hour_paise: number;
  connector_types: string[];
  power_watts: number;
  distance_m: number;
};

/** ARCHITECTURE §5.3. Only approximate coordinates and a distance rounded to 0.5 km leave the server. */
export async function searchNearby(q: { lat: number; lng: number; radiusKm: number; connector?: string }): Promise<NearbyListingDto[]> {
  const connector = q.connector ?? null;
  const rows = await db.$queryRaw<NearbyRow[]>`
    SELECT l.id, l.title, l.approx_lat, l.approx_lng, l.price_per_hour_paise,
           l.connector_types::text[] AS connector_types, l.power_watts,
           ST_Distance(l.location, ST_MakePoint(${q.lng}::float8, ${q.lat}::float8)::geography) AS distance_m
    FROM listings l
    WHERE l.is_active = TRUE
      AND ST_DWithin(l.location, ST_MakePoint(${q.lng}::float8, ${q.lat}::float8)::geography, ${q.radiusKm * 1000}::float8)
      AND (${connector}::text IS NULL OR ${connector}::text = ANY(l.connector_types::text[]))
    ORDER BY distance_m
    LIMIT 50`;

  const photos = rows.length
    ? await db.listingPhoto.findMany({ where: { listingId: { in: rows.map((r) => r.id) } }, orderBy: { sortOrder: "asc" } })
    : [];
  const cover = new Map<string, string>();
  for (const p of photos) if (!cover.has(p.listingId)) cover.set(p.listingId, photoUrl(p.storagePath));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    approxLat: r.approx_lat,
    approxLng: r.approx_lng,
    distanceKm: Math.round(Number(r.distance_m) / 500) / 2,
    pricePerHourPaise: r.price_per_hour_paise,
    connectorTypes: r.connector_types,
    powerWatts: r.power_watts,
    photoUrl: cover.get(r.id) ?? null,
  }));
}

export type RecentListingDto = { id: string; title: string; city: string; pricePerHourPaise: number; powerWatts: number; photoUrl: string | null };

/** Landing-page marquee: newest live listings, public fields only. */
export async function listRecentListings(limit = 10): Promise<RecentListingDto[]> {
  const rows = await db.listing.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, title: true, city: true, pricePerHourPaise: true, powerWatts: true, photos: { orderBy: { sortOrder: "asc" }, take: 1 } },
  });
  return rows.map((l) => ({
    id: l.id,
    title: l.title,
    city: l.city,
    pricePerHourPaise: l.pricePerHourPaise,
    powerWatts: l.powerWatts,
    photoUrl: l.photos[0] ? photoUrl(l.photos[0].storagePath) : null,
  }));
}

export type PublicListingDto = {
  id: string;
  title: string;
  description: string;
  city: string;
  approxLat: number;
  approxLng: number;
  connectorTypes: string[];
  powerWatts: number;
  pricePerHourPaise: number;
  openMinute: number;
  closeMinute: number;
  openDays: number[];
  photos: PhotoDto[];
};

/** Public view: no exact pin, street address or access instructions (those unlock at CONFIRMED). */
export async function getPublicListing(id: string): Promise<PublicListingDto | null> {
  if (!idSchema.safeParse(id).success) return null;
  const l = await db.listing.findFirst({ where: { id, isActive: true }, include: { photos: { orderBy: { sortOrder: "asc" } } } });
  if (!l) return null;
  return {
    id: l.id,
    title: l.title,
    description: l.description,
    city: l.city,
    approxLat: l.approxLat,
    approxLng: l.approxLng,
    connectorTypes: l.connectorTypes,
    powerWatts: l.powerWatts,
    pricePerHourPaise: l.pricePerHourPaise,
    openMinute: l.openMinute,
    closeMinute: l.closeMinute,
    openDays: l.openDays,
    photos: l.photos.map(toPhotoDto),
  };
}
