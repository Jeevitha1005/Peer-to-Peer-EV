import "server-only";
import { getDevStatus, type DevStatus } from "@/server/dev/console";

// One health summary for GET /api/health and the /dev status cards. Public-safe: no secrets, no email contents.

export type Tone = "good" | "warn" | "bad";

export type Health = {
  db: boolean;
  worker: { heartbeatAgeSec: number | null; ok: boolean };
  imap: { lastPollAt: string | null; lastError: string | null };
  outbox: { pending: number; failed: number };
};

const WORKER_OK_SEC = 30;
const IMAP_STALE_MS = 5 * 60_000;

export async function getHealth(): Promise<Health> {
  return healthFrom(await getDevStatus());
}

export function healthFrom(s: DevStatus): Health {
  const age = s.worker.ageSec;
  return {
    db: s.db.ok,
    worker: { heartbeatAgeSec: age, ok: age !== null && age < WORKER_OK_SEC },
    imap: { lastPollAt: s.imap.lastPollAt, lastError: s.imap.lastError || null },
    outbox: { pending: s.outbox.PENDING + s.outbox.PROCESSING, failed: s.outbox.FAILED },
  };
}

/** Red/amber/green for each card. */
export function healthTones(h: Health): Record<keyof Health, Tone> {
  const age = h.worker.heartbeatAgeSec;
  const imapStale = !h.imap.lastPollAt || Date.now() - Date.parse(h.imap.lastPollAt) > IMAP_STALE_MS;
  return {
    db: h.db ? "good" : "bad",
    worker: h.worker.ok ? "good" : age !== null && age < 120 ? "warn" : "bad",
    imap: h.imap.lastError ? "bad" : imapStale ? "warn" : "good",
    outbox: h.outbox.failed > 0 ? "bad" : h.outbox.pending > 20 ? "warn" : "good",
  };
}
