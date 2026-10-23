import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";

export type AppStateKey =
  | "public_base_url"
  | "imap_last_uid"
  | "imap_last_poll_at"
  | "imap_last_error"
  | "worker_heartbeat_at"
  | "imap_poll_now";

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

/** The tunnel URL while a demo is running, otherwise APP_BASE_URL. No trailing slash. */
export async function getPublicBaseUrl(): Promise<string> {
  const value = await getAppState("public_base_url");
  const url = typeof value === "string" && value ? value : env.APP_BASE_URL;
  return url.replace(/\/+$/, "");
}
