import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { parseBankAlert } from "@/server/bank-alerts/parser";
import { handle, json } from "@/server/http";

const bodySchema = z.object({ rawText: z.string().min(1, "Paste an alert's text first.").max(50_000) });

// Not saved: for debugging a bank's email format.
export const POST = handle(async (req) => {
  await requireRole("DEVELOPER");
  const { rawText } = bodySchema.parse(await req.json());
  const looksHtml = /<\/?[a-z][\s\S]*>/i.test(rawText);
  return json(parseBankAlert(looksHtml ? { html: rawText } : { text: rawText }));
});
