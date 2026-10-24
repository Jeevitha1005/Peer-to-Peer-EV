import { reportCreateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { createReport } from "@/server/reports/service";

type Ctx = { params: Promise<{ id: string }> };

/** The booking's driver reports a problem with the provider. Returns the updated booking view. */
export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("USER");
  const { id } = await params;
  const body = reportCreateSchema.parse(await req.json());
  return json(await createReport(user, id, body), { status: 201 });
});
