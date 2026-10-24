import { getDevStatus } from "@/server/dev/console";
import { handle, json } from "@/server/http";

// Public, no secrets: is the DB reachable, is the worker alive, when did IMAP last run.
export const GET = handle(async () => {
  const s = await getDevStatus();
  return json({ db: s.db.ok, workerHeartbeatAgeSec: s.worker.ageSec, imapLastPollAt: s.imap.lastPollAt }, { status: s.db.ok ? 200 : 503 });
});
