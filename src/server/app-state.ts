import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";

export type AppStateKey =
  | "public_base_url"
  | "imap_last_uid"
  | "imap_last_poll_at"
  | "imap_last_error"
  | "worker_heartbeat_at"
  | "imap_poll_now"
  | "demo_seeded_at";

export async function getAppState(key: AppStateKey): Promise<Prisma.JsonValue | null> {
  const row = await db.appState.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setAppState(key: AppStateKey, value: Prisma.InputJsonValue): Promise<void> {
  await db.appState.upsert({ where: { key }, update: { value }, create: { key, value } });
}

export async function clearAppState(key: AppStateKey): Promise<void> {
  await db.appState.deleteMany({ where: { key } });
}

const TUNNEL_STALE_MS = 3 * 60_000;

/**
 * The tunnel URL while a demo is running, otherwise APP_BASE_URL. No trailing slash.
 * scripts/tunnel.ts stores { url, heartbeatAt } and refreshes it every minute; a stale value
 * (tunnel crashed, laptop slept) is ignored so emails never link to a dead tunnel.
 */
export async function getPublicBaseUrl(): Promise<string> {
  const value = await getAppState("public_base_url");
  let url = env.APP_BASE_URL;
  if (typeof value === "string" && value) {
    url = value;
  } else if (value && typeof value === "object" && !Array.isArray(value)) {
    const { url: tunnelUrl, heartbeatAt } = value as { url?: unknown; heartbeatAt?: unknown };
    const fresh = typeof heartbeatAt === "string" && Date.now() - Date.parse(heartbeatAt) < TUNNEL_STALE_MS;
    if (typeof tunnelUrl === "string" && fresh) url = tunnelUrl;
  }
  return url.replace(/\/+$/, "");
}
