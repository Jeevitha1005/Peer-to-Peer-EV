import { handle, json } from "@/server/http";
import { redeemActionToken } from "@/server/payments/service";

type Ctx = { params: Promise<{ token: string }> };

// No login: the single-use token is the credential. GET /a/<token> only shows the page; this POST acts.
export const POST = handle<Ctx>(async (_req, { params }) => {
  const { token } = await params;
  return json(await redeemActionToken(token));
});
