import { requireRole } from "@/server/auth/guards";
import { requestImapPoll } from "@/server/dev/console";
import { handle, json } from "@/server/http";

export const POST = handle(async () => {
  await requireRole("DEVELOPER");
  await requestImapPoll();
  return json({ ok: true });
});
