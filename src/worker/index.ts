import "./pool"; // must stay first: gives the worker its own 3-connection DB pool
import "dotenv/config";
import type { EmailTemplate, Prisma } from "@/generated/prisma/client";
import { clearAppState, getAppState, getPublicBaseUrl, setAppState } from "@/server/app-state";
import { pollInbox } from "@/server/bank-alerts/imap";
import { transition, type TransitionInput } from "@/server/bookings/state-machine";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { isSmtpRateLimit, sendMail } from "@/server/email/mailer";
import { env } from "@/server/env";
import { renderEmail } from "@/server/email/templates";
import { log } from "@/server/log";

// Background process (ARCHITECTURE §3). Every loop: an isRunning guard (ticks never overlap), errors logged as
// worker.loop.failed (never fatal), and a max run time after which the run is aborted.

const message = (err: unknown) => (err instanceof Error ? err.message : String(err)).split("\n")[0]!.slice(0, 300);

type Loop = { name: string; timer: NodeJS.Timeout; running: Promise<void> | null; controller: AbortController | null };
const loops: Loop[] = [];
let stopping = false;

function every(name: string, everyMs: number, maxMs: number, fn: (signal: AbortSignal) => Promise<void>) {
  const loop: Loop = { name, timer: undefined as unknown as NodeJS.Timeout, running: null, controller: null };
  const tick = () => {
    if (stopping || loop.running) return;
    const controller = new AbortController();
    const limit = setTimeout(() => {
      log.error("worker.loop.failed", { loop: name, message: `run took longer than ${maxMs / 1000} s and was stopped` });
      controller.abort();
      // Safety net: if the run ignores the abort, free the guard so the loop isn't stuck forever.
      setTimeout(() => {
        if (loop.running === run) loop.running = null;
      }, maxMs).unref();
    }, maxMs);
    const run: Promise<void> = fn(controller.signal)
      .catch((err: unknown) => log.error("worker.loop.failed", { loop: name, message: message(err) }))
      .finally(() => {
        clearTimeout(limit);
        if (loop.running === run) {
          loop.running = null;
          loop.controller = null;
        }
      });
    loop.running = run;
    loop.controller = controller;
  };
  loop.timer = setInterval(tick, everyMs);
  loops.push(loop);
  tick();
}

// ── Outbox sender: claim up to 10 rows (FOR UPDATE SKIP LOCKED), retry after 30 s, 2 min, 10 min; FAILED after 5 ──
const BACKOFF_MS = [30_000, 120_000, 600_000];
const MAX_ATTEMPTS = 5;
const RATE_LIMIT_PAUSE_MS = 10 * 60_000;
let sendingPausedUntil = 0;

/** OTP codes and one-click action tokens must not stay readable in the outbox once delivered (or abandoned). */
function scrubParams(template: EmailTemplate, params: Prisma.JsonValue): { params?: Prisma.InputJsonValue } {
  if (template === "LOGIN_OTP") return { params: {} };
  if (template === "PAYMENT_CLAIMED_PROVIDER" && params && typeof params === "object" && !Array.isArray(params)) {
    return { params: { ...(params as Prisma.InputJsonObject), confirmToken: "[removed]", rejectToken: "[removed]" } };
  }
  return {};
}

async function sendOutbox(signal: AbortSignal) {
  // Rows left in PROCESSING by a crashed or killed worker go back to the queue.
  const unstuck = await db.$executeRaw`
    UPDATE email_outbox SET status = 'PENDING', locked_at = NULL
    WHERE status = 'PROCESSING' AND locked_at < now() - interval '5 minutes'`;
  if (unstuck) log.warn("email.unstuck", { count: unstuck });
  if (Date.now() < sendingPausedUntil) return;

  const claimed = await db.$queryRaw<{ id: string }[]>`
    UPDATE email_outbox SET status = 'PROCESSING', locked_at = now()
    WHERE id IN (
      SELECT id FROM email_outbox
      WHERE status = 'PENDING' AND next_attempt_at <= now()
      ORDER BY created_at
      LIMIT 10
      FOR UPDATE SKIP LOCKED)
    RETURNING id`;
  if (claimed.length === 0) return;
  const batch = await db.emailOutbox.findMany({ where: { id: { in: claimed.map((r) => r.id) } }, orderBy: { createdAt: "asc" } });
  const baseUrl = await getPublicBaseUrl();

  for (const [i, email] of batch.entries()) {
    const paused = Date.now() < sendingPausedUntil;
    if (signal.aborted || paused) {
      // Not attempted: release the rest untouched (no attempt counted).
      await db.emailOutbox.updateMany({
        where: { id: { in: batch.slice(i).map((e) => e.id) }, status: "PROCESSING" },
        data: { status: "PENDING", lockedAt: null, ...(paused ? { nextAttemptAt: new Date(sendingPausedUntil) } : {}) },
      });
      return;
    }
    const scrub = scrubParams(email.template, email.params);
    try {
      const msg = renderEmail(email.template, email.params, baseUrl);
      await sendMail({ to: email.toEmail, ...msg });
      await db.emailOutbox.update({
        where: { id: email.id },
        data: { status: "SENT", sentAt: new Date(), lockedAt: null, attempts: email.attempts + 1, lastError: null, ...scrub },
      });
      log.info("email.sent", { emailId: email.id, template: email.template });
    } catch (err) {
      if (isSmtpRateLimit(err)) {
        sendingPausedUntil = Date.now() + RATE_LIMIT_PAUSE_MS;
        log.warn("email.rate_limited", { emailId: email.id, pauseMin: RATE_LIMIT_PAUSE_MS / 60_000 });
        await db.emailOutbox.update({
          where: { id: email.id },
          data: { status: "PENDING", lockedAt: null, nextAttemptAt: new Date(sendingPausedUntil), lastError: "Gmail rate limit (421/454): sending paused for 10 min" },
        });
        continue; // the next iteration releases the rest of the batch
      }
      const attempts = email.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      await db.emailOutbox.update({
        where: { id: email.id },
        data: {
          attempts,
          status: failed ? "FAILED" : "PENDING",
          lockedAt: null,
          nextAttemptAt: new Date(Date.now() + BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)]!),
          lastError: message(err).slice(0, 500),
          ...(failed ? scrub : {}),
        },
      });
      log.warn(failed ? "email.failed" : "email.retry", { emailId: email.id, template: email.template, attempts });
    }
  }
}

async function heartbeat() {
  await setAppState("worker_heartbeat_at", new Date().toISOString());
}

// ── Booking jobs: batches of 50; each booking goes through transition() on its own, so one failure never blocks the rest ──
const BATCH = 50;
const SYSTEM = { type: "SYSTEM" } as const;

async function transitionDue(
  signal: AbortSignal,
  job: string,
  findDue: (exclude: string[]) => Promise<{ id: string }[]>,
  input: (bookingId: string) => TransitionInput,
) {
  const skip = new Set<string>();
  while (!signal.aborted) {
    const due = await findDue([...skip]);
    for (const b of due) {
      if (signal.aborted) return;
      try {
        await transition(input(b.id));
      } catch (err) {
        skip.add(b.id);
        if (err instanceof AppError && err.code === "INVALID_TRANSITION") {
          log.info("worker.transition_skipped", { job, bookingId: b.id });
        } else {
          log.error("worker.transition_failed", { job, bookingId: b.id, message: message(err) });
        }
      }
    }
    if (due.length < BATCH) return;
  }
}

const expirePayments = (signal: AbortSignal) =>
  transitionDue(
    signal,
    "expire_payments",
    (exclude) =>
      db.booking.findMany({
        where: { status: "PENDING_PAYMENT", paymentExpiresAt: { lt: new Date() }, id: { notIn: exclude } },
        select: { id: true },
        take: BATCH,
      }),
    (bookingId) => ({ bookingId, from: "PENDING_PAYMENT", to: "EXPIRED", actor: SYSTEM, reason: "No UTR within the payment window." }),
  );

const expireVerifications = (signal: AbortSignal) =>
  transitionDue(
    signal,
    "expire_verifications",
    (exclude) =>
      db.booking.findMany({
        where: { status: "PENDING_VERIFICATION", verificationExpiresAt: { lt: new Date() }, id: { notIn: exclude } },
        select: { id: true },
        take: BATCH,
      }),
    (bookingId) => ({ bookingId, from: "PENDING_VERIFICATION", to: "EXPIRED", actor: SYSTEM, reason: "Payment was not verified in time." }),
  );

const completeBookings = (signal: AbortSignal) =>
  transitionDue(
    signal,
    "complete",
    (exclude) =>
      db.booking.findMany({ where: { status: "CONFIRMED", endAt: { lt: new Date() }, id: { notIn: exclude } }, select: { id: true }, take: BATCH }),
    (bookingId) => ({ bookingId, from: "CONFIRMED", to: "COMPLETED", actor: SYSTEM }),
  );

// ── IMAP: one session at a time (scheduled or "poll now" from /dev); after a failure retry in 5 s → 15 s → 60 s ──
const IMAP_BACKOFF_MS = [5_000, 15_000, 60_000];
let imapFailures = 0;
let imapDueAt = 0;

async function imapTick(signal: AbortSignal) {
  const requested = (await getAppState("imap_poll_now")) === true;
  if (requested) {
    await clearAppState("imap_poll_now");
    log.info("imap.poll_now_requested");
  }
  if (!requested && (!env.BANK_ALERT_AUTOVERIFY || Date.now() < imapDueAt)) return;

  const result = await pollInbox(signal);
  if (result.ok) {
    imapFailures = 0;
    imapDueAt = Date.now() + env.IMAP_POLL_SECONDS * 1000;
    return;
  }
  const wait = IMAP_BACKOFF_MS[Math.min(imapFailures, IMAP_BACKOFF_MS.length - 1)]!;
  imapFailures++;
  imapDueAt = Date.now() + wait;
  log.warn("imap.backoff", { failures: imapFailures, retryInSec: wait / 1000, reason: result.error });
}

every("outbox", 5_000, 30_000, sendOutbox);
every("heartbeat", 10_000, 10_000, heartbeat);
every("expire_payments", 60_000, 30_000, expirePayments);
every("expire_verifications", 60_000, 30_000, expireVerifications);
every("complete", 5 * 60_000, 30_000, completeBookings);
every("imap", 5_000, 60_000, imapTick);
log.info("worker.started", {
  loops: loops.map((l) => l.name).join(","),
  imap: env.BANK_ALERT_AUTOVERIFY ? `every ${env.IMAP_POLL_SECONDS}s` : "poll-now only",
  dbPoolMax: env.DB_POOL_MAX,
});

// ── Process safety: log stray errors and keep running; on SIGINT/SIGTERM stop cleanly within 5 s ──
process.on("unhandledRejection", (reason) => log.error("worker.unhandled_rejection", { message: message(reason) }));
process.on("uncaughtException", (err) => log.error("worker.uncaught_exception", { message: message(err) }));

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info("worker.stopping", { signal });
  setTimeout(() => process.exit(0), 5_000).unref(); // hard stop no matter what
  for (const loop of loops) {
    clearInterval(loop.timer);
    loop.controller?.abort(); // the IMAP run closes its connection on abort
  }
  await Promise.race([Promise.allSettled(loops.map((l) => l.running)), new Promise((r) => setTimeout(r, 3_000))]);
  await db.$disconnect().catch(() => undefined);
  log.info("worker.stopped");
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
