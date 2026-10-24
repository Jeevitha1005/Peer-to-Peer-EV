import "server-only";
import type { Listing, ListingPhoto, User } from "@/generated/prisma/client";
import { MAX_PHOTOS_PER_KIND, PHOTO_KIND_LABEL, type PhotoKindName } from "@/lib/constants";
import { approxCoord } from "@/lib/geo";
import { idSchema, listingRuleIssue, type ListingCreateInput, type ListingUpdateInput } from "@/lib/schemas";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { photoUrl, removeListingPhoto, uploadListingPhoto } from "@/server/storage/photos";

export type PhotoDto = { id: string; url: string; altText: string; kind: PhotoKindName };

export type ProviderListingDto = {
  id: string;
  title: string;
  description: string;
  connectorTypes: Listing["connectorTypes"];
  powerWatts: number;
  carSockets: number;
  scooterPoints: number;
  lat: number;
  lng: number;
  buildingName: string;
  addressLine: string;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  accessInstructions: string;
  openMinute: number;
  closeMinute: number;
  openDays: number[];
  pricePerHourPaise: number;
  isActive: boolean;
  photos: PhotoDto[];
};

export function toPhotoDto(p: ListingPhoto): PhotoDto {
  return { id: p.id, url: photoUrl(p.storagePath), altText: p.altText, kind: p.kind };
}

function toProviderDto(l: Listing & { photos: ListingPhoto[] }): ProviderListingDto {
  return {
    id: l.id,
    title: l.title,
    description: l.description,
    connectorTypes: l.connectorTypes,
    powerWatts: l.powerWatts,
    carSockets: l.carSockets,
    scooterPoints: l.scooterPoints,
    lat: l.lat,
    lng: l.lng,
    buildingName: l.buildingName,
    addressLine: l.addressLine,
    landmark: l.landmark,
    city: l.city,
    state: l.state,
    pincode: l.pincode,
    accessInstructions: l.accessInstructions,
    openMinute: l.openMinute,
    closeMinute: l.closeMinute,
    openDays: l.openDays,
    pricePerHourPaise: l.pricePerHourPaise,
    isActive: l.isActive,
    photos: [...l.photos].sort((a, b) => a.sortOrder - b.sortOrder).map(toPhotoDto),
  };
}

function assertProfileReady(user: User) {
  if (!user.upiVpa) {
    throw new AppError("PROFILE_INCOMPLETE", "Add your UPI ID in your profile before publishing a listing.");
  }
}

/** Drivers travelling from elsewhere need the full address and photos of both the building and the charger. */
function assertListingReady(l: Pick<Listing, "buildingName" | "addressLine" | "state"> & { photos: Pick<ListingPhoto, "kind">[] }) {
  if (!l.buildingName || !l.addressLine || !l.state) {
    throw new AppError("VALIDATION_ERROR", "Add the full address (building, street, city, state and pincode) before publishing.");
  }
  const kinds = new Set(l.photos.map((p) => p.kind));
  if (!kinds.has("BUILDING") || !kinds.has("CHARGER")) {
    throw new AppError("VALIDATION_ERROR", "Add at least one photo of the building and one of the charging station before publishing.");
  }
}

/** Throws NOT_FOUND for bad ids and for listings owned by someone else. */
async function findOwned(userId: string, id: string) {
  if (!idSchema.safeParse(id).success) throw new AppError("NOT_FOUND", "We couldn't find that listing.");
  const listing = await db.listing.findFirst({ where: { id, providerId: userId }, include: { photos: true } });
  if (!listing) throw new AppError("NOT_FOUND", "We couldn't find that listing.");
  return listing;
}

export async function listProviderListings(userId: string): Promise<ProviderListingDto[]> {
  const rows = await db.listing.findMany({
    where: { providerId: userId },
    include: { photos: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toProviderDto);
}

export async function getOwnedListing(userId: string, id: string): Promise<ProviderListingDto | null> {
  try {
    return toProviderDto(await findOwned(userId, id));
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") return null;
    throw err;
  }
}

/** Always created hidden: it goes live from the wizard's last step, once the photos are in. */
export async function createListing(user: User, input: ListingCreateInput): Promise<ProviderListingDto> {
  assertProfileReady(user);
  const listing = await db.listing.create({
    data: {
      ...input,
      isActive: false,
      landmark: input.landmark || null,
      approxLat: approxCoord(input.lat),
      approxLng: approxCoord(input.lng),
      providerId: user.id,
    },
    include: { photos: true },
  });
  log.info("listing.created", { listingId: listing.id, providerId: user.id });
  return toProviderDto(listing);
}

export async function updateListing(user: User, id: string, input: ListingUpdateInput): Promise<ProviderListingDto> {
  const existing = await findOwned(user.id, id);

  // Re-check the cross-field rules against the saved values for anything this PATCH leaves out.
  const issue = listingRuleIssue({
    openMinute: input.openMinute ?? existing.openMinute,
    closeMinute: input.closeMinute ?? existing.closeMinute,
    carSockets: input.carSockets ?? existing.carSockets,
    scooterPoints: input.scooterPoints ?? existing.scooterPoints,
    connectorTypes: input.connectorTypes ?? existing.connectorTypes,
  });
  if (issue) throw new AppError("VALIDATION_ERROR", issue.message);

  const { landmark, lat, lng, ...rest } = input;
  if (input.isActive) {
    assertProfileReady(user);
    assertListingReady({ ...existing, ...rest });
  }

  const listing = await db.listing.update({
    where: { id },
    data: {
      ...rest,
      ...(landmark !== undefined ? { landmark: landmark || null } : {}),
      ...(lat !== undefined ? { lat, approxLat: approxCoord(lat) } : {}),
      ...(lng !== undefined ? { lng, approxLng: approxCoord(lng) } : {}),
    },
    include: { photos: true },
  });
  log.info("listing.updated", { listingId: id });
  return toProviderDto(listing);
}

export async function addListingPhoto(user: User, listingId: string, file: File, kind: PhotoKindName): Promise<PhotoDto> {
  const listing = await findOwned(user.id, listingId);
  const sameKind = listing.photos.filter((p) => p.kind === kind);
  if (sameKind.length >= MAX_PHOTOS_PER_KIND) {
    throw new AppError("VALIDATION_ERROR", `You can add up to ${MAX_PHOTOS_PER_KIND} ${PHOTO_KIND_LABEL[kind].toLowerCase()} photos. Delete one first.`);
  }
  const storagePath = await uploadListingPhoto(listingId, file);
  const sortOrder = Math.max(-1, ...listing.photos.map((p) => p.sortOrder)) + 1;
  const photo = await db.listingPhoto.create({
    data: {
      listingId,
      storagePath,
      kind,
      sortOrder,
      altText: `${listing.title}: ${PHOTO_KIND_LABEL[kind].toLowerCase()}, photo ${sameKind.length + 1}`,
    },
  });
  log.info("listing.photo_added", { listingId, photoId: photo.id, kind });
  return toPhotoDto(photo);
}

export async function deleteListingPhoto(user: User, listingId: string, photoId: string): Promise<void> {
  const listing = await findOwned(user.id, listingId);
  const photo = listing.photos.find((p) => p.id === photoId);
  if (!photo) throw new AppError("NOT_FOUND", "That photo was already removed.");
  const remainingOfKind = listing.photos.filter((p) => p.kind === photo.kind && p.id !== photo.id).length;
  if (listing.isActive && remainingOfKind === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      `A live listing needs at least one ${PHOTO_KIND_LABEL[photo.kind].toLowerCase()} photo. Add another one first, or hide the listing.`,
    );
  }
  await db.listingPhoto.delete({ where: { id: photo.id } });
  try {
    await removeListingPhoto(photo.storagePath);
  } catch (err) {
    // The row is gone either way; an orphaned file in Storage is harmless.
    log.warn("listing.photo_remove_failed", { photoId, error: err instanceof Error ? err.message : String(err) });
  }
}
