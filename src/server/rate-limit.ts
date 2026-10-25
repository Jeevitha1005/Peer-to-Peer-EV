import "server-only";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

// In-memory sliding-window limiter for the single web process (PLAYBOOK §1: one Next.js server).
// It resets on restart, which is fine for a demo; limits that must survive restarts count DB rows instead.

const hits = new Map<string, number[]>();
const MAX_KEYS = 5_000;

/** Throws RATE_LIMITED once `key` has been used `limit` times within `windowMs`. */
export function rateLimit(key: string, limit: number, windowMs: number, message: string): void {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    log.warn("rate_limit.hit", { key: key.split(":")[0] ?? key });
    throw new AppError("RATE_LIMITED", message);
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    // Drop the oldest keys so a flood of distinct IPs can't grow memory without bound.
    for (const k of [...hits.keys()].slice(0, hits.size - MAX_KEYS)) hits.delete(k);
  }
}

export const HOUR_MS = 60 * 60_000;
export const DAY_MS = 24 * HOUR_MS;
