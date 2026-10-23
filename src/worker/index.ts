import "dotenv/config";
import { setAppState, getPublicBaseUrl } from "@/server/app-state";
import { db } from "@/server/db";
import { sendMail } from "@/server/email/mailer";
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

async function sendOutbox() {
  const batch = await db.emailOutbox.findMany({
    where: { status: "PENDING", nextAttemptAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: 10,
  });
  if (batch.length === 0) return;
  const baseUrl = await getPublicBaseUrl();

  for (const email of batch) {
    // OTP codes must not stay readable in the outbox once delivered.
    const scrub = email.template === "LOGIN_OTP" ? { params: {} } : {};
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

every("outbox", 5_000, sendOutbox);
every("heartbeat", 10_000, heartbeat);
log.info("worker.started", { loops: "outbox,heartbeat" });

async function shutdown() {
  timers.forEach(clearInterval);
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
