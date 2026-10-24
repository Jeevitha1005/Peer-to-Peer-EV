import "server-only";
import { db } from "@/server/db";
import type { PublicListingDto } from "@/server/listings/search";
import { countOpenReports, OPEN_REPORTS_HIDE_BADGE } from "@/server/reports/service";

// Trust without KYC (PLAYBOOK §1 rule 6): only facts Plugo can back up — completed bookings,
// ratings from drivers whose booking actually completed, and what the provider has on file.
const TRUSTED_MIN_COMPLETED = 3;
const TRUSTED_MIN_RATING = 4;

export type ProviderTrustDto = {
  providerName: string;
  memberSince: string;
  completedBookings: number;
  ratingAvg: number | null;
  ratingCount: number;
  trusted: boolean;
  /** "NEW" for providers still building a record; null = show no badge at all (e.g. 3+ open reports, never shown to drivers). */
  badge: "TRUSTED" | "NEW" | null;
  checks: { label: string; ok: boolean }[];
  reviews: { rating: number; comment: string; author: string; createdAt: string }[];
};

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || "A driver";

export async function getProviderTrust(listing: PublicListingDto): Promise<ProviderTrustDto> {
  const [provider, completedBookings, ratings, reviews, openReports] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: listing.providerId }, select: { fullName: true, upiPayeeName: true, createdAt: true } }),
    db.booking.count({ where: { providerId: listing.providerId, status: "COMPLETED" } }),
    db.review.aggregate({ where: { listing: { providerId: listing.providerId } }, _avg: { rating: true }, _count: { _all: true } }),
    db.review.findMany({
      where: { listingId: listing.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { rating: true, comment: true, createdAt: true, booking: { select: { user: { select: { fullName: true } } } } },
    }),
    countOpenReports(listing.providerId),
  ]);

  const kinds = new Set(listing.photos.map((p) => p.kind));
  const checks = [
    { label: "UPI name on file, shown in your UPI app before you pay", ok: Boolean(provider.upiPayeeName) },
    { label: "Full building address, revealed after payment is verified", ok: listing.hasFullAddress },
    { label: "Photos of the building and the charging station", ok: kinds.has("BUILDING") && kinds.has("CHARGER") },
  ];
  const ratingCount = ratings._count._all;
  const ratingAvg = ratings._avg.rating;
  const underReview = openReports >= OPEN_REPORTS_HIDE_BADGE;
  const trusted =
    !underReview &&
    completedBookings >= TRUSTED_MIN_COMPLETED &&
    (ratingCount === 0 || (ratingAvg ?? 0) >= TRUSTED_MIN_RATING) &&
    checks.every((c) => c.ok);

  return {
    providerName: firstName(provider.fullName),
    memberSince: provider.createdAt.toISOString(),
    completedBookings,
    ratingAvg,
    ratingCount,
    trusted,
    badge: trusted ? "TRUSTED" : underReview ? null : "NEW",
    checks,
    reviews: reviews.map((r) => ({ rating: r.rating, comment: r.comment, author: firstName(r.booking.user.fullName), createdAt: r.createdAt.toISOString() })),
  };
}
