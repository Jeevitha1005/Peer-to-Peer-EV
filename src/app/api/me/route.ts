import { meUpdateSchema } from "@/lib/schemas";
import { publicUser, requireRole } from "@/server/auth/guards";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";

export const GET = handle(async () => {
  const user = await requireRole();
  return json(publicUser(user));
});

export const PATCH = handle(async (req) => {
  const user = await requireRole();
  const body = meUpdateSchema.parse(await req.json());

  if (user.role === "PROVIDER") {
    if (!body.upiVpa) throw new AppError("VALIDATION_ERROR", "Add the UPI ID where drivers should pay you.");
    if (!body.upiPayeeName) throw new AppError("VALIDATION_ERROR", "Add the name shown for that UPI ID.");
    if (!body.city) throw new AppError("VALIDATION_ERROR", "Add your city.");
  }

  const updated = await db.user.update({
    where: { id: user.id },
    data:
      user.role === "PROVIDER"
        ? {
            fullName: body.fullName,
            upiVpa: body.upiVpa,
            upiPayeeName: body.upiPayeeName,
            city: body.city,
            accountLast4: body.accountLast4 ?? null,
          }
        : { fullName: body.fullName, city: body.city ?? null },
  });
  return json(publicUser(updated));
});
