import "server-only";
import { z } from "zod";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

// OpenStreetMap Nominatim policy: identify ourselves, max 1 request per second, no autocomplete.
const BASE = "https://nominatim.openstreetmap.org";
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 200;

export type GeoAddress = { buildingName: string; addressLine: string; city: string; state: string; pincode: string };
export type GeoResult = { label: string; lat: number; lng: number; address: GeoAddress };

const addressSchema = z
  .object({
    house_number: z.string().optional(),
    building: z.string().optional(),
    amenity: z.string().optional(),
    shop: z.string().optional(),
    office: z.string().optional(),
    road: z.string().optional(),
    neighbourhood: z.string().optional(),
    suburb: z.string().optional(),
    city: z.string().optional(),
    town: z.string().optional(),
    village: z.string().optional(),
    county: z.string().optional(),
    state_district: z.string().optional(),
    state: z.string().optional(),
    postcode: z.string().optional(),
  })
  .partial();

const placeSchema = z.object({
  display_name: z.string(),
  lat: z.coerce.number(),
  lon: z.coerce.number(),
  address: addressSchema.optional(),
});

function toResult(place: z.infer<typeof placeSchema>): GeoResult {
  const a = place.address ?? {};
  const pincode = (a.postcode ?? "").replace(/\s/g, "");
  return {
    label: place.display_name,
    lat: place.lat,
    lng: place.lon,
    address: {
      buildingName: [a.house_number, a.building ?? a.amenity ?? a.shop ?? a.office].filter(Boolean).join(", "),
      addressLine: [a.road, a.neighbourhood ?? a.suburb].filter(Boolean).join(", "),
      city: a.city ?? a.town ?? a.village ?? a.state_district ?? a.county ?? "",
      state: a.state ?? "",
      pincode: /^\d{6}$/.test(pincode) ? pincode : "",
    },
  };
}

const cache = new Map<string, { at: number; value: unknown }>();
let chain: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;
/** Calls waiting for their 1-per-second turn. Past this, new searches get 429 instead of piling up. */
let queued = 0;
const MAX_QUEUED = 3;

/** Serialises calls so we never exceed 1 req/s, and caches answers for 10 minutes. */
async function nominatim(path: string, params: Record<string, string>): Promise<unknown> {
  const url = `${BASE}${path}?${new URLSearchParams({ format: "jsonv2", addressdetails: "1", ...params })}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  if (queued >= MAX_QUEUED) throw new AppError("RATE_LIMITED", "Address search is busy. Try again in a few seconds.");
  queued++;

  const run = chain.then(async () => {
    const wait = lastCallAt + 1000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCallAt = Date.now();
    const res = await fetch(url, {
      headers: { "User-Agent": `Plugo-College-Demo/1.0 (${env.GMAIL_USER})`, "Accept-Language": "en" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`nominatim ${res.status}`);
    return (await res.json()) as unknown;
  });
  chain = run.catch(() => undefined);
  void run.finally(() => queued--).catch(() => undefined);

  try {
    const value = await run;
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(url, { at: Date.now(), value });
    return value;
  } catch (err) {
    log.warn("geo.nominatim_failed", { path, error: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

export async function geoSearch(q: string): Promise<GeoResult[]> {
  const data = await nominatim("/search", { q, countrycodes: "in", limit: "5" });
  return z.array(placeSchema).parse(data).map(toResult);
}

export async function geoReverse(lat: number, lng: number): Promise<GeoResult | null> {
  const data = await nominatim("/reverse", { lat: lat.toFixed(6), lon: lng.toFixed(6), zoom: "18" });
  const parsed = placeSchema.safeParse(data);
  return parsed.success ? toResult(parsed.data) : null;
}
