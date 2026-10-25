import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getAppState, getPublicBaseUrl, setAppState } from "@/server/app-state";
import { completenessOf } from "@/lib/listing-completeness";
import { db } from "@/server/db";
import { enqueueEmail } from "@/server/email/outbox";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

export const DEV_TABLES = ["users", "listings", "bookings", "payments", "alerts", "emails"] as const;
export type DevTable = (typeof DEV_TABLES)[number];

function assertDevTools() {
  if (!env.DEV_TOOLS_ENABLED) throw new AppError("DEV_TOOLS_DISABLED", "Developer tools are turned off (DEV_TOOLS_ENABLED=false).");
}

const asDate = (v: Prisma.JsonValue | null) => (typeof v === "string" && v ? v : null);

export type DevStatus = {
  db: { ok: boolean; ms: number; error: string | null };
  worker: { heartbeatAt: string | null; ageSec: number | null };
  imap: { lastPollAt: string | null; lastError: string | null; pollRequested: boolean };
  publicBaseUrl: string;
  outbox: { PENDING: number; PROCESSING: number; SENT: number; FAILED: number };
  counts: { users: number; listings: number; incompleteListings: number; bookings: number; alerts: number };
  flags: Record<string, string | number | boolean>;
};

export async function getDevStatus(): Promise<DevStatus> {
  const flags = {
    DEV_TOOLS_ENABLED: env.DEV_TOOLS_ENABLED,
    BANK_ALERT_AUTOVERIFY: env.BANK_ALERT_AUTOVERIFY,
    AUTH_DEV_SHOW_OTP: env.AUTH_DEV_SHOW_OTP,
    IMAP_POLL_SECONDS: env.IMAP_POLL_SECONDS,
    INBOX_OWNER_PROVIDER_EMAIL: env.INBOX_OWNER_PROVIDER_EMAIL ? "set (Mode A)" : "not set",
    BANK_SENDER_DOMAINS: env.BANK_SENDER_DOMAINS.join(", "),
    PAYMENT_WINDOW_MIN: env.PAYMENT_WINDOW_MIN,
    VERIFICATION_TTL_HOURS: env.VERIFICATION_TTL_HOURS,
  };
  const started = Date.now();
  try {
    await db.$queryRaw`select 1`;
  } catch (err) {
    return {
      db: { ok: false, ms: Date.now() - started, error: err instanceof Error ? err.message.split("\n").filter(Boolean).at(-1)?.slice(0, 200) ?? "error" : String(err) },
      worker: { heartbeatAt: null, ageSec: null },
      imap: { lastPollAt: null, lastError: null, pollRequested: false },
      publicBaseUrl: env.APP_BASE_URL,
      outbox: { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 },
      counts: { users: 0, listings: 0, incompleteListings: 0, bookings: 0, alerts: 0 },
      flags,
    };
  }
  const ms = Date.now() - started;
  const [heartbeat, lastPoll, lastError, pollNow, publicBaseUrl, outboxRows, users, listingRows, bookings, alerts] = await Promise.all([
    getAppState("worker_heartbeat_at"),
    getAppState("imap_last_poll_at"),
    getAppState("imap_last_error"),
    getAppState("imap_poll_now"),
    getPublicBaseUrl(),
    db.emailOutbox.groupBy({ by: ["status"], _count: { _all: true } }),
    db.user.count(),
    db.listing.findMany({ select: { buildingName: true, addressLine: true, city: true, state: true, pincode: true, lat: true, lng: true, photos: { select: { kind: true } } } }),
    db.booking.count(),
    db.bankAlert.count(),
  ]);
  const heartbeatAt = asDate(heartbeat);
  const outbox = { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 };
  for (const r of outboxRows) outbox[r.status] = r._count._all;
  return {
    db: { ok: true, ms, error: null },
    worker: { heartbeatAt, ageSec: heartbeatAt ? Math.round((Date.now() - new Date(heartbeatAt).getTime()) / 1000) : null },
    imap: { lastPollAt: asDate(lastPoll), lastError: asDate(lastError), pollRequested: pollNow === true },
    publicBaseUrl,
    outbox,
    counts: { users, listings: listingRows.length, incompleteListings: listingRows.filter((l) => !completenessOf(l).complete).length, bookings, alerts },
    flags,
  };
}

/** OTP codes and one-click tokens never leave the server, even to developers. */
function redactOutbox<T extends { template: string; params: Prisma.JsonValue }>(row: T): T {
  if (!row.params || typeof row.params !== "object" || Array.isArray(row.params)) return row;
  const params = { ...(row.params as Record<string, Prisma.JsonValue>) };
  for (const key of ["code", "confirmToken", "rejectToken"]) if (key in params) params[key] = "[redacted]";
  return { ...row, params };
}

/** Latest rows, read-only, for the developer console. */
export async function listDevTable(table: DevTable, limit = 50): Promise<Record<string, unknown>[]> {
  const take = Math.min(Math.max(limit, 1), 200);
  const orderBy = { createdAt: "desc" } as const;
  switch (table) {
    case "users":
      return db.user.findMany({ orderBy, take });
    case "listings":
      return db.listing.findMany({ orderBy, take });
    case "bookings":
      return db.booking.findMany({ orderBy, take });
    case "payments":
      return db.payment.findMany({ orderBy: { submittedAt: "desc" }, take });
    case "alerts":
      return db.bankAlert.findMany({ orderBy, take });
    case "emails":
      return (await db.emailOutbox.findMany({ orderBy, take })).map(redactOutbox);
  }
}

/** Deletes bookings, payments, alerts, reports, reviews, outbox (and their events/action tokens). Keeps users and listings. */
export async function resetDemoData(developerId: string): Promise<void> {
  assertDevTools();
  // TRUNCATE skips the row-level append-only trigger on booking_events, which is what a demo reset needs.
  await db.$executeRaw`TRUNCATE TABLE reviews, provider_reports, booking_events, action_tokens, email_outbox, payments, bank_alerts, bookings`;
  log.info("dev.reset", { developerId });
}

export async function enqueueTestEmail(developer: { id: string; email: string }, to: string): Promise<void> {
  await enqueueEmail(db, {
    to,
    template: "DEV_TEST",
    params: { requestedBy: developer.email, requestedAt: new Date().toISOString() },
  });
  log.info("dev.test_email_queued", { developerId: developer.id });
}

/** The worker checks this flag every 5 s and polls Gmail straight away. */
export async function requestImapPoll(): Promise<void> {
  await setAppState("imap_poll_now", true);
}
