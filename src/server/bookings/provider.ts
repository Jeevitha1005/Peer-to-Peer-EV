import "server-only";
import { DateTime } from "luxon";
import type { BookingStatus } from "@/generated/prisma/client";
import { IST } from "@/lib/time";
import { db } from "@/server/db";

export type ProviderBookingDto = {
  id: string;
  reference: string;
  status: BookingStatus;
  listingTitle: string;
  userName: string;
  userEmail: string;
  startAt: string;
  endAt: string;
  amountPaise: number;
  utr: string | null;
  utrSubmittedAt: string | null;
  cancelReason: string | null;
};

export async function listProviderBookings(providerId: string, status?: BookingStatus): Promise<ProviderBookingDto[]> {
  const rows = await db.booking.findMany({
    where: { providerId, ...(status ? { status } : {}) },
    orderBy: { startAt: status === "CONFIRMED" ? "asc" : "desc" },
    take: 200,
    include: {
      listing: { select: { title: true } },
      user: { select: { fullName: true, email: true } },
      payment: { select: { utr: true, submittedAt: true } },
    },
  });
  return rows.map((b) => ({
    id: b.id,
    reference: b.reference,
    status: b.status,
    listingTitle: b.listing.title,
    userName: b.user.fullName ?? b.user.email,
    userEmail: b.user.email,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    amountPaise: b.amountPaise,
    utr: b.payment?.utr ?? null,
    utrSubmittedAt: b.payment?.submittedAt.toISOString() ?? null,
    cancelReason: b.cancelReason,
  }));
}

export type ProviderSummaryDto = {
  paymentsToCheck: number;
  upcoming: number;
  activeListings: number;
  confirmedThisMonthPaise: number;
};

export async function providerSummary(providerId: string): Promise<ProviderSummaryDto> {
  const monthStart = DateTime.now().setZone(IST).startOf("month").toJSDate();
  const [paymentsToCheck, upcoming, activeListings, month] = await Promise.all([
    db.booking.count({ where: { providerId, status: "PENDING_VERIFICATION" } }),
    db.booking.count({ where: { providerId, status: "CONFIRMED", endAt: { gt: new Date() } } }),
    db.listing.count({ where: { providerId, isActive: true } }),
    db.booking.aggregate({
      where: { providerId, status: { in: ["CONFIRMED", "COMPLETED"] }, confirmedAt: { gte: monthStart } },
      _sum: { amountPaise: true },
    }),
  ]);
  return { paymentsToCheck, upcoming, activeListings, confirmedThisMonthPaise: month._sum.amountPaise ?? 0 };
}
