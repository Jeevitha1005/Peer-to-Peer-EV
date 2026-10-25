import { getHealth } from "@/server/health";
import { handle, json } from "@/server/http";

// Public, no secrets: { db, worker: { heartbeatAgeSec, ok }, imap: { lastPollAt, lastError }, outbox: { pending, failed } }.
export const GET = handle(async () => {
  const health = await getHealth();
  return json(health, { status: health.db ? 200 : 503 });
});
