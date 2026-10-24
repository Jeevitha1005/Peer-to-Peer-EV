// One rule for "can drivers find and book this listing?" — used by search, the listing page, booking,
// the provider dashboard, publishing and the developer console. Safe for the browser.

export type CompletenessInput = {
  buildingName: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  photoKinds: readonly string[];
};

/** Wizard steps: 1 = Location, 3 = Photos. */
export type Completeness = { complete: true; missing: []; firstMissingStep: null } | { complete: false; missing: string[]; firstMissingStep: 1 | 3 };

const filled = (s: string) => s.trim().length > 0;

export function listingCompleteness(l: CompletenessInput): Completeness {
  const missing: string[] = [];
  if (!filled(l.buildingName)) missing.push("building name");
  if (!filled(l.addressLine)) missing.push("street and area");
  if (!filled(l.city)) missing.push("city");
  if (!filled(l.state)) missing.push("state");
  if (!/^\d{6}$/.test(l.pincode.trim())) missing.push("pincode");
  if (!Number.isFinite(l.lat) || !Number.isFinite(l.lng) || (l.lat === 0 && l.lng === 0)) missing.push("exact location");
  const locationMissing = missing.length > 0;
  if (!l.photoKinds.includes("BUILDING")) missing.push("building photo");
  if (!l.photoKinds.includes("CHARGER")) missing.push("charging-station photo");
  if (missing.length === 0) return { complete: true, missing: [], firstMissingStep: null };
  return { complete: false, missing, firstMissingStep: locationMissing ? 1 : 3 };
}

/** Prisma rows → the input above. */
export function completenessOf(l: Omit<CompletenessInput, "photoKinds"> & { photos: readonly { kind: string }[] }): Completeness {
  return listingCompleteness({ ...l, photoKinds: l.photos.map((p) => p.kind) });
}
