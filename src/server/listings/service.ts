import "server-only";
import type { Listing, ListingPhoto, User } from "@/generated/prisma/client";
import { MAX_LISTING_PHOTOS } from "@/lib/constants";
import { approxCoord } from "@/lib/geo";
import { idSchema, type ListingCreateInput, type ListingUpdateInput } from "@/lib/schemas";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { photoUrl, removeListingPhoto, uploadListingPhoto } from "@/server/storage/photos";

export type PhotoDto = { id: string; url: string; altText: string };

export type ProviderListingDto = {
  id: string;
  title: string;
  description: string;
  connectorTypes: Listing["connectorTypes"];
  powerWatts: number;
  lat: number;
  lng: number;
  addressLine: string;
  landmark: string | null;
  city: string;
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
  return { id: p.id, url: photoUrl(p.storagePath), altText: p.altText };
}

function toProviderDto(l: Listing & { photos: ListingPhoto[] }): ProviderListingDto {
  return {
    id: l.id,
    title: l.title,
    description: l.description,
    connectorTypes: l.connectorTypes,
    powerWatts: l.powerWatts,
    lat: l.lat,
    lng: l.lng,
    addressLine: l.addressLine,
    landmark: l.landmark,
    city: l.city,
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

function assertCanPublish(user: User) {
  if (!user.upiVpa) {
    throw new AppError("PROFILE_INCOMPLETE", "Add your UPI ID in your profile before publishing a listing.");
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

export async function createListing(user: User, input: ListingCreateInput): Promise<ProviderListingDto> {
  assertCanPublish(user);
  const listing = await db.listing.create({
    data: {
      ...input,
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
  if (input.isActive) assertCanPublish(user);

  const openMinute = input.openMinute ?? existing.openMinute;
  const closeMinute = input.closeMinute ?? existing.closeMinute;
  if (closeMinute < openMinute + 30) {
    throw new AppError("VALIDATION_ERROR", "Closing time must be at least 30 minutes after opening time.");
  }

  const { landmark, lat, lng, ...rest } = input;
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

export async function addListingPhoto(user: User, listingId: string, file: File): Promise<PhotoDto> {
  const listing = await findOwned(user.id, listingId);
  if (listing.photos.length >= MAX_LISTING_PHOTOS) {
    throw new AppError("VALIDATION_ERROR", `A listing can have at most ${MAX_LISTING_PHOTOS} photos. Delete one first.`);
  }
  const storagePath = await uploadListingPhoto(listingId, file);
  const sortOrder = Math.max(-1, ...listing.photos.map((p) => p.sortOrder)) + 1;
  const photo = await db.listingPhoto.create({
    data: { listingId, storagePath, sortOrder, altText: `${listing.title}, photo ${listing.photos.length + 1}` },
  });
  log.info("listing.photo_added", { listingId, photoId: photo.id });
  return toPhotoDto(photo);
}

export async function deleteListingPhoto(user: User, listingId: string, photoId: string): Promise<void> {
  const listing = await findOwned(user.id, listingId);
  const photo = listing.photos.find((p) => p.id === photoId);
  if (!photo) throw new AppError("NOT_FOUND", "That photo was already removed.");
  await db.listingPhoto.delete({ where: { id: photo.id } });
  try {
    await removeListingPhoto(photo.storagePath);
  } catch (err) {
    // The row is gone either way; an orphaned file in Storage is harmless.
    log.warn("listing.photo_remove_failed", { photoId, error: err instanceof Error ? err.message : String(err) });
  }
}
