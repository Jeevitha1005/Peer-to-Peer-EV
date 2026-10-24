import { reportUpdateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { updateReport } from "@/server/reports/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle<Ctx>(async (req, { params }) => {
  const dev = await requireRole("DEVELOPER");
  const { id } = await params;
  const body = reportUpdateSchema.parse(await req.json());
  return json(await updateReport(dev, id, body));
});
