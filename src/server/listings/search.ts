import "server-only";
import { socketCount, type VehicleType } from "@/lib/constants";
import { idSchema } from "@/lib/schemas";
import { db } from "@/server/db";
import { toPhotoDto, type PhotoDto } from "@/server/listings/service";
import { photoUrl } from "@/server/storage/photos";

export type NearbyListingDto = {
  id: string;
  title: string;
  city: string;
  approxLat: number;
  approxLng: number;
  distanceKm: number;
  pricePerHourPaise: number;
  connectorTypes: string[];
  powerWatts: number;
  /** Sockets for the vehicle type that was searched. */
  sockets: number;
  ratingAvg: number | null;
  ratingCount: number;
  photoUrl: string | null;
};

type NearbyRow = {
  id: string;
  title: string;
  city: string;
  approx_lat: number;
  approx_lng: number;
  price_per_hour_paise: number;
  connector_types: string[];
  power_watts: number;
  car_sockets: number;
  scooter_points: number;
  rating_avg: number | null;
  rating_count: number;
  distance_m: number;
};

/**
 * ARCHITECTURE §5.3. Only approximate coordinates and a distance rounded to 0.5 km leave the server.
 * A scooter search never returns car-only chargers (and vice versa); the connector filter applies to cars only.
 */
export async function searchNearby(q: { lat: number; lng: number; radiusKm: number; vehicle: VehicleType; connector?: string }): Promise<NearbyListingDto[]> {
  const connector = q.vehicle === "CAR" ? (q.connector ?? null) : null;
  const rows = await db.$queryRaw<NearbyRow[]>`
    SELECT l.id, l.title, l.city, l.approx_lat, l.approx_lng, l.price_per_hour_paise,
           l.connector_types::text[] AS connector_types, l.power_watts, l.car_sockets, l.scooter_points,
           r.rating_avg, COALESCE(r.rating_count, 0)::int AS rating_count,
           ST_Distance(l.location, ST_MakePoint(${q.lng}::float8, ${q.lat}::float8)::geography) AS distance_m
    FROM listings l
    LEFT JOIN (SELECT listing_id, AVG(rating)::float8 AS rating_avg, COUNT(*) AS rating_count FROM reviews GROUP BY listing_id) r
      ON r.listing_id = l.id
    WHERE l.is_active = TRUE
      AND ST_DWithin(l.location, ST_MakePoint(${q.lng}::float8, ${q.lat}::float8)::geography, ${q.radiusKm * 1000}::float8)
      AND (CASE WHEN ${q.vehicle}::text = 'CAR' THEN l.car_sockets ELSE l.scooter_points END) > 0
      AND (${connector}::text IS NULL OR ${connector}::text = ANY(l.connector_types::text[]))
    ORDER BY distance_m
    LIMIT 50`;

  const photos = rows.length
    ? await db.listingPhoto.findMany({ where: { listingId: { in: rows.map((r) => r.id) } }, orderBy: [{ kind: "desc" }, { sortOrder: "asc" }] })
    : [];
  // Prefer a charging-station photo as the cover ("CHARGER" sorts after "BUILDING", hence desc).
  const cover = new Map<string, string>();
  for (const p of photos) if (!cover.has(p.listingId)) cover.set(p.listingId, photoUrl(p.storagePath));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    city: r.city,
    approxLat: r.approx_lat,
    approxLng: r.approx_lng,
    distanceKm: Math.round(Number(r.distance_m) / 500) / 2,
    pricePerHourPaise: r.price_per_hour_paise,
    connectorTypes: r.connector_types,
    powerWatts: r.power_watts,
    sockets: socketCount({ carSockets: r.car_sockets, scooterPoints: r.scooter_points }, q.vehicle),
    ratingAvg: r.rating_avg,
    ratingCount: r.rating_count,
    photoUrl: cover.get(r.id) ?? null,
  }));
}

export type CityDto = { city: string; listings: number; lat: number; lng: number };

/** Cities that have live chargers for this vehicle type, with a centre point to search around. */
export async function listCities(vehicle: VehicleType): Promise<CityDto[]> {
  const rows = await db.$queryRaw<{ city: string; listings: number; lat: number; lng: number }[]>`
    SELECT MIN(l.city) AS city, COUNT(*)::int AS listings, AVG(l.approx_lat)::float8 AS lat, AVG(l.approx_lng)::float8 AS lng
    FROM listings l
    WHERE l.is_active = TRUE
      AND (CASE WHEN ${vehicle}::text = 'CAR' THEN l.car_sockets ELSE l.scooter_points END) > 0
    GROUP BY lower(trim(l.city))
    ORDER BY COUNT(*) DESC, MIN(l.city)
    LIMIT 30`;
  return rows;
}

export type RecentListingDto = { id: string; title: string; city: string; pricePerHourPaise: number; powerWatts: number; photoUrl: string | null };

/** Landing-page marquee: newest live listings, public fields only. */
export async function listRecentListings(limit = 10): Promise<RecentListingDto[]> {
  const rows = await db.listing.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      title: true,
      city: true,
      pricePerHourPaise: true,
      powerWatts: true,
      photos: { orderBy: [{ kind: "desc" }, { sortOrder: "asc" }], take: 1 },
    },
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
  providerId: string;
  title: string;
  description: string;
  city: string;
  state: string;
  pincode: string;
  approxLat: number;
  approxLng: number;
  connectorTypes: string[];
  powerWatts: number;
  carSockets: number;
  scooterPoints: number;
  pricePerHourPaise: number;
  openMinute: number;
  closeMinute: number;
  openDays: number[];
  /** Whether the provider gave a full street address (shown only after CONFIRMED). */
  hasFullAddress: boolean;
  photos: PhotoDto[];
};

/** Public view: no exact pin, building, street or access instructions (those unlock at CONFIRMED). */
export async function getPublicListing(id: string): Promise<PublicListingDto | null> {
  if (!idSchema.safeParse(id).success) return null;
  const l = await db.listing.findFirst({
    where: { id, isActive: true },
    include: { photos: { orderBy: [{ kind: "desc" }, { sortOrder: "asc" }] } },
  });
  if (!l) return null;
  return {
    id: l.id,
    providerId: l.providerId,
    title: l.title,
    description: l.description,
    city: l.city,
    state: l.state,
    pincode: l.pincode,
    approxLat: l.approxLat,
    approxLng: l.approxLng,
    connectorTypes: l.connectorTypes,
    powerWatts: l.powerWatts,
    carSockets: l.carSockets,
    scooterPoints: l.scooterPoints,
    pricePerHourPaise: l.pricePerHourPaise,
    openMinute: l.openMinute,
    closeMinute: l.closeMinute,
    openDays: l.openDays,
    hasFullAddress: Boolean(l.buildingName && l.addressLine && l.state),
    photos: l.photos.map(toPhotoDto),
  };
}
