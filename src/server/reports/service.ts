import "server-only";
import type { ProviderReport, ReportReason, ReportStatus, User } from "@/generated/prisma/client";
import { idSchema } from "@/lib/schemas";
import { getBookingForViewer, type BookingViewDto } from "@/server/bookings/service";
import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";
import { enqueueEmail } from "@/server/email/outbox";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { reportableReasons } from "@/server/reports/eligibility";

const notFound = () => new AppError("NOT_FOUND", "We couldn't find that booking.");
const MAX_REPORTS_PER_DAY = 5;

/** Only the booking's own driver; see reportableReasons for when. Emails go through the outbox in the same transaction. */
export async function createReport(user: User, bookingId: string, input: { reason: ReportReason; details: string }): Promise<BookingViewDto> {
  if (!idSchema.safeParse(bookingId).success) throw notFound();
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { payment: { select: { id: true } }, listing: { select: { title: true } }, provider: { select: { email: true } } },
  });
  if (!booking || booking.userId !== user.id) throw notFound();
  const lastDay = await db.providerReport.count({ where: { reporterId: user.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60_000) } } });
  if (lastDay >= MAX_REPORTS_PER_DAY) throw new AppError("RATE_LIMITED", "You've sent 5 reports today. Please try again tomorrow.");

  const allowed = reportableReasons({ ...booking, hasPayment: Boolean(booking.payment) }, new Date());
  if (allowed.length === 0) {
    throw new AppError(
      "REPORT_NOT_ALLOWED",
      "You can report a problem after you've paid (or after cancelling because the UPI name didn't match), up to 7 days after the booking ends.",
    );
  }
  if (!allowed.includes(input.reason)) throw new AppError("REPORT_NOT_ALLOWED", "For this booking you can only report a UPI name mismatch.", "reason");

  try {
    const report = await db.$transaction(async (tx) => {
      const created = await tx.providerReport.create({
        data: { bookingId, reporterId: user.id, providerId: booking.providerId, reason: input.reason, details: input.details },
      });
      const openReportsForProvider = await tx.providerReport.count({ where: { providerId: booking.providerId, status: "OPEN" } });
      const base = { reference: booking.reference, listingTitle: booking.listing.title, reason: input.reason };
      await enqueueEmail(tx, { to: user.email, template: "REPORT_RECEIVED_USER", bookingId, params: { ...base, bookingId } });
      // Reason only: the driver's details are for the Plugo team, never forwarded to the provider.
      await enqueueEmail(tx, { to: booking.provider.email, template: "REPORT_FILED_PROVIDER", bookingId, params: base });
      for (const to of env.DEVELOPER_EMAILS) {
        await enqueueEmail(tx, {
          to,
          template: "REPORT_FILED_DEVELOPER",
          bookingId,
          params: { ...base, providerEmail: booking.provider.email, openReportsForProvider },
        });
      }
      return created;
    });
    log.info("report.created", { reportId: report.id, bookingId, reason: input.reason });
  } catch (err) {
    if (isUniqueViolation(err, "booking_id")) throw new AppError("ALREADY_REPORTED", "You've already reported this booking. We'll look into it.");
    throw err;
  }
  return (await getBookingForViewer(user, bookingId))!;
}

export type DevReportDto = {
  id: string;
  bookingId: string;
  reference: string;
  listingTitle: string;
  providerEmail: string;
  reporterEmail: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  developerNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  openReportsForProvider: number;
};

export async function listReports(filter: { status?: ReportStatus; reason?: ReportReason }): Promise<DevReportDto[]> {
  const rows = await db.providerReport.findMany({
    where: { ...(filter.status ? { status: filter.status } : {}), ...(filter.reason ? { reason: filter.reason } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      booking: { select: { reference: true, listing: { select: { title: true } } } },
      provider: { select: { email: true } },
      reporter: { select: { email: true } },
    },
  });
  const open = await db.providerReport.groupBy({ by: ["providerId"], where: { status: "OPEN" }, _count: { _all: true } });
  const openBy = new Map(open.map((o) => [o.providerId, o._count._all]));
  return rows.map((r) => ({
    id: r.id,
    bookingId: r.bookingId,
    reference: r.booking.reference,
    listingTitle: r.booking.listing.title,
    providerEmail: r.provider.email,
    reporterEmail: r.reporter.email,
    reason: r.reason,
    details: r.details,
    status: r.status,
    developerNote: r.developerNote,
    createdAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    openReportsForProvider: openBy.get(r.providerId) ?? 0,
  }));
}

export async function updateReport(developer: User, id: string, input: { status: ReportStatus; developerNote?: string }): Promise<ProviderReport> {
  if (!idSchema.safeParse(id).success) throw new AppError("NOT_FOUND", "We couldn't find that report.");
  const existing = await db.providerReport.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new AppError("NOT_FOUND", "We couldn't find that report.");
  const report = await db.providerReport.update({
    where: { id },
    data: {
      status: input.status,
      ...(input.developerNote !== undefined ? { developerNote: input.developerNote || null } : {}),
      reviewedAt: input.status === "OPEN" ? null : new Date(),
    },
  });
  log.info("report.updated", { reportId: id, status: input.status, developerId: developer.id });
  return report;
}

/** Trust: 3+ OPEN reports quietly remove the "Trusted provider" badge (nothing negative is shown to drivers). */
export const OPEN_REPORTS_HIDE_BADGE = 3;

export function countOpenReports(providerId: string): Promise<number> {
  return db.providerReport.count({ where: { providerId, status: "OPEN" } });
}
