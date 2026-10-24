import { reviewCreateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { createReview } from "@/server/bookings/service";
import { handle, json } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("USER");
  const { id } = await params;
  const body = reviewCreateSchema.parse(await req.json());
  return json(await createReview(user, id, body), { status: 201 });
});
