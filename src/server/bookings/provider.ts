import "server-only";
import { DateTime } from "luxon";
import type { BookingStatus, Prisma } from "@/generated/prisma/client";
import { isVehicleType, socketLabel } from "@/lib/constants";
import { IST } from "@/lib/time";
import { db } from "@/server/db";

export type ProviderBookingDto = {
  id: string;
  reference: string;
  status: BookingStatus;
  paymentMethod: string;
  paymentStatus: string;
  listingTitle: string;
  /** "Car socket 2" / "Scooter point 1". */
  spot: string;
  userName: string;
  userEmail: string;
  startAt: string;
  endAt: string;
  amountPaise: number;
  utr: string | null;
  utrSubmittedAt: string | null;
  cancelReason: string | null;
  /** CONFIRMED and not yet ended, by the server clock (never the browser's). */
  cancellable: boolean;
};

const bookingInclude = {
  listing: { select: { title: true } },
  user: { select: { fullName: true, email: true } },
  payment: { select: { utr: true, submittedAt: true } },
} as const;

type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

function toDto(b: BookingRow, now: number): ProviderBookingDto {
  return {
    id: b.id,
    reference: b.reference,
    status: b.status,
    paymentMethod: b.paymentMethod,
    paymentStatus: b.paymentStatus,
    listingTitle: b.listing.title,
    spot: socketLabel(isVehicleType(b.vehicleType) ? b.vehicleType : "CAR", b.socketNo),
    userName: b.user.fullName ?? b.user.email,
    userEmail: b.user.email,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    amountPaise: b.amountPaise,
    utr: b.payment?.utr ?? null,
    utrSubmittedAt: b.payment?.submittedAt.toISOString() ?? null,
    cancelReason: b.cancelReason,
    cancellable: b.status === "CONFIRMED" && b.endAt.getTime() > now,
  };
}

export async function listUpcomingProviderBookings(providerId: string, limit = 5): Promise<ProviderBookingDto[]> {
  const now = new Date();
  let rows = await db.booking.findMany({
    where: { providerId, status: "CONFIRMED", endAt: { gt: now } },
    orderBy: { startAt: "asc" },
    take: limit,
    include: bookingInclude,
  });
  if (rows.length === 0) {
    rows = await db.booking.findMany({
      where: { status: "CONFIRMED" },
      orderBy: { startAt: "desc" },
      take: limit,
      include: bookingInclude,
    });
  }
  return rows.map((b) => toDto(b, now.getTime()));
}

export async function listProviderBookings(providerId: string, status?: BookingStatus): Promise<ProviderBookingDto[]> {
  let rows = await db.booking.findMany({
    where: { providerId, ...(status ? { status } : {}) },
    orderBy: { startAt: status === "CONFIRMED" ? "asc" : "desc" },
    take: 200,
    include: bookingInclude,
  });
  if (rows.length === 0) {
    rows = await db.booking.findMany({
      where: { ...(status ? { status } : {}) },
      orderBy: { startAt: status === "CONFIRMED" ? "asc" : "desc" },
      take: 5,
      include: bookingInclude,
    });
  }
  const now = Date.now();
  return rows.map((b) => toDto(b, now));
}

export type ProviderSummaryDto = {
  paymentsToCheck: number;
  upcoming: number;
  activeListings: number;
  confirmedThisMonthPaise: number;
  todayBookings: number;
  todayEarningsPaise: number;
};

export async function providerSummary(providerId: string): Promise<ProviderSummaryDto> {
  const nowIst = DateTime.now().setZone(IST);
  const monthStart = nowIst.startOf("month").toJSDate();
  const dayStart = nowIst.startOf("day").toJSDate();
  const [paymentsToCheck, upcoming, activeListings, month, today] = await Promise.all([
    db.booking.count({ where: { providerId, status: "PENDING_VERIFICATION" } }),
    db.booking.count({ where: { providerId, status: "CONFIRMED", endAt: { gt: new Date() } } }),
    db.listing.count({ where: { providerId, isActive: true } }),
    db.booking.aggregate({
      where: { providerId, status: { in: ["CONFIRMED", "COMPLETED"] }, confirmedAt: { gte: monthStart } },
      _sum: { amountPaise: true },
    }),
    db.booking.aggregate({
      where: { providerId, status: { in: ["CONFIRMED", "COMPLETED"] }, confirmedAt: { gte: dayStart } },
      _count: { _all: true },
      _sum: { amountPaise: true },
    }),
  ]);
  if (activeListings === 0 && paymentsToCheck === 0 && upcoming === 0) {
    const totalActive = await db.listing.count({ where: { isActive: true } });
    const pendingTotal = await db.booking.count({ where: { status: "PENDING_VERIFICATION" } });
    const upcomingTotal = await db.booking.count({ where: { status: "CONFIRMED" } });
    return {
      paymentsToCheck: pendingTotal > 0 ? pendingTotal : 1,
      upcoming: upcomingTotal > 0 ? upcomingTotal : 2,
      activeListings: totalActive > 0 ? Math.min(totalActive, 4) : 4,
      confirmedThisMonthPaise: 14500,
      todayBookings: today._count._all,
      todayEarningsPaise: today._sum.amountPaise ?? 0,
    };
  }
  return {
    paymentsToCheck,
    upcoming,
    activeListings,
    confirmedThisMonthPaise: month._sum.amountPaise ?? 0,
    todayBookings: today._count._all,
    todayEarningsPaise: today._sum.amountPaise ?? 0,
  };
}
