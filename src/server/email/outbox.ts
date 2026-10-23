import type { EmailTemplate, Prisma } from "@/generated/prisma/client";
import type { EmailParams } from "@/server/email/templates";

/** Insert an email inside the caller's transaction. The worker sends it. Request handlers never send mail. */
export async function enqueueEmail<T extends EmailTemplate>(
  tx: Prisma.TransactionClient,
  email: { to: string; template: T; params: EmailParams[T]; bookingId?: string },
): Promise<void> {
  await tx.emailOutbox.create({
    data: {
      toEmail: email.to,
      template: email.template,
      params: email.params as Prisma.InputJsonObject,
      bookingId: email.bookingId,
    },
  });
}
