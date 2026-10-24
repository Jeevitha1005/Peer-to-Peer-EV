import "dotenv/config";
import type { EmailTemplate, Prisma } from "@/generated/prisma/client";
import { clearAppState, getAppState, getPublicBaseUrl, setAppState } from "@/server/app-state";
import { pollInbox } from "@/server/bank-alerts/imap";
import { transition, type TransitionInput } from "@/server/bookings/state-machine";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { sendMail } from "@/server/email/mailer";
import { env } from "@/server/env";
import { renderEmail } from "@/server/email/templates";
import { log } from "@/server/log";

// Background process (ARCHITECTURE §3). Each loop has its own isRunning guard so ticks never overlap.

const timers: NodeJS.Timeout[] = [];

function every(name: string, ms: number, fn: () => Promise<void>) {
  let isRunning = false;
  const tick = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await fn();
    } catch (err) {
      log.error(`worker.${name}.failed`, { error: err instanceof Error ? err.message : String(err) });
    } finally {
      isRunning = false;
    }
  };
  void tick();
  timers.push(setInterval(tick, ms));
}

// ── Outbox sender: up to 10 per tick; retry after 30 s, 2 min, 10 min; FAILED after 5 attempts ──
const BACKOFF_MS = [30_000, 120_000, 600_000];
const MAX_ATTEMPTS = 5;

/** OTP codes and one-click action tokens must not stay readable in the outbox once delivered (or abandoned). */
function scrubParams(template: EmailTemplate, params: Prisma.JsonValue): { params?: Prisma.InputJsonValue } {
  if (template === "LOGIN_OTP") return { params: {} };
  if (template === "PAYMENT_CLAIMED_PROVIDER" && params && typeof params === "object" && !Array.isArray(params)) {
    return { params: { ...(params as Prisma.InputJsonObject), confirmToken: "[removed]", rejectToken: "[removed]" } };
  }
  return {};
}

async function sendOutbox() {
  const batch = await db.emailOutbox.findMany({
    where: { status: "PENDING", nextAttemptAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: 10,
  });
  if (batch.length === 0) return;
  const baseUrl = await getPublicBaseUrl();

  for (const email of batch) {
    const scrub = scrubParams(email.template, email.params);
    try {
      const msg = renderEmail(email.template, email.params, baseUrl);
      await sendMail({ to: email.toEmail, ...msg });
      await db.emailOutbox.update({
        where: { id: email.id },
        data: { status: "SENT", sentAt: new Date(), attempts: email.attempts + 1, lastError: null, ...scrub },
      });
      log.info("email.sent", { emailId: email.id, template: email.template });
    } catch (err) {
      const attempts = email.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      await db.emailOutbox.update({
        where: { id: email.id },
        data: {
          attempts,
          status: failed ? "FAILED" : "PENDING",
          nextAttemptAt: new Date(Date.now() + BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)]),
          lastError: (err instanceof Error ? err.message : String(err)).slice(0, 500),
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

// ── Booking jobs: every change goes through transition(); a lost race is just logged ──
async function safeTransition(input: TransitionInput) {
  try {
    await transition(input);
  } catch (err) {
    if (err instanceof AppError && err.code === "INVALID_TRANSITION") {
      log.info("worker.transition_skipped", { bookingId: input.bookingId, to: input.to });
      return;
    }
    throw err;
  }
}

const SYSTEM = { type: "SYSTEM" } as const;

async function expirePayments() {
  const due = await db.booking.findMany({
    where: { status: "PENDING_PAYMENT", paymentExpiresAt: { lt: new Date() } },
    select: { id: true },
    take: 50,
  });
  for (const b of due) {
    await safeTransition({ bookingId: b.id, from: "PENDING_PAYMENT", to: "EXPIRED", actor: SYSTEM, reason: "No UTR within the payment window." });
  }
}

async function expireVerifications() {
  const due = await db.booking.findMany({
    where: { status: "PENDING_VERIFICATION", verificationExpiresAt: { lt: new Date() } },
    select: { id: true },
    take: 50,
  });
  for (const b of due) {
    await safeTransition({ bookingId: b.id, from: "PENDING_VERIFICATION", to: "EXPIRED", actor: SYSTEM, reason: "Payment was not verified in time." });
  }
}

async function completeBookings() {
  const due = await db.booking.findMany({ where: { status: "CONFIRMED", endAt: { lt: new Date() } }, select: { id: true }, take: 50 });
  for (const b of due) {
    await safeTransition({ bookingId: b.id, from: "CONFIRMED", to: "COMPLETED", actor: SYSTEM });
  }
}

every("outbox", 5_000, sendOutbox);
every("heartbeat", 10_000, heartbeat);
every("expire_payments", 60_000, expirePayments);
every("expire_verifications", 60_000, expireVerifications);
every("complete", 5 * 60_000, completeBookings);
// One IMAP session at a time, whether scheduled or requested from the developer console.
let imapBusy = false;
async function runImap() {
  if (imapBusy) return;
  imapBusy = true;
  try {
    await pollInbox();
  } finally {
    imapBusy = false;
  }
}

async function pollIfRequested() {
  if ((await getAppState("imap_poll_now")) !== true) return;
  await clearAppState("imap_poll_now");
  log.info("imap.poll_now_requested");
  await runImap();
}

if (env.BANK_ALERT_AUTOVERIFY) every("imap", env.IMAP_POLL_SECONDS * 1000, runImap);
every("imap_poll_now", 5_000, pollIfRequested);
log.info("worker.started", {
  loops: `outbox,heartbeat,expire_payments,expire_verifications,complete,imap_poll_now${env.BANK_ALERT_AUTOVERIFY ? ",imap" : ""}`,
});

async function shutdown() {
  timers.forEach(clearInterval);
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
