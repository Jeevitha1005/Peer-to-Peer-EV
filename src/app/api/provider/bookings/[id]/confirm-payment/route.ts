import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { providerConfirmPayment } from "@/server/payments/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle<Ctx>(async (_req, { params }) => {
  const user = await requireRole("PROVIDER");
  const { id } = await params;
  return json(await providerConfirmPayment(user, id));
});
