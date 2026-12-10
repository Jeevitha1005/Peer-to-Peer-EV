import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { handle, json } from "@/server/http";

const createTicketSchema = z.object({
  userRoleContext: z.enum(["Driver", "Host"]).default("Driver"),
  bookingId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  category: z.string().trim().min(2).max(80),
  subject: z.string().trim().min(3, "Enter a short subject.").max(120),
  message: z.string().trim().min(10, "Please describe your issue (at least 10 characters).").max(1500),
});

export const GET = handle(async () => {
  const user = await requireRole();
  const tickets = await db.supportTicket.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return json(
    tickets.map((t) => ({
      id: t.id,
      userRoleContext: t.userRoleContext,
      bookingId: t.bookingId,
      category: t.category,
      subject: t.subject,
      message: t.message,
      status: t.status,
      createdAt: t.createdAt.toISOString(),
    })),
  );
});

export const POST = handle(async (req) => {
  const session = await getSession();
  const body = createTicketSchema.parse(await req.json());
  const ticket = await db.supportTicket.create({
    data: {
      userId: session?.user.id ?? null,
      userRoleContext: body.userRoleContext,
      bookingId: body.bookingId ?? null,
      category: body.category,
      subject: body.subject,
      message: body.message,
      status: "OPEN",
    },
  });
  return json(
    {
      id: ticket.id,
      userRoleContext: ticket.userRoleContext,
      category: ticket.category,
      subject: ticket.subject,
      status: ticket.status,
      createdAt: ticket.createdAt.toISOString(),
    },
    { status: 201 },
  );
});
