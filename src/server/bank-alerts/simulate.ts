import "server-only";
import { randomUUID } from "node:crypto";
import type { BankAlert, MatchResult } from "@/generated/prisma/client";
import { matchAlert } from "@/server/bank-alerts/matcher";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { formatINR } from "@/lib/money";

/** Developer simulator: a SIMULATED credit alert that goes through the real matcher. */
export async function simulateAlert(
  developerId: string,
  input: { utr: string; amountRupees: number; providerId: string; accountLast4?: string },
): Promise<{ alert: BankAlert; matchResult: MatchResult | null }> {
  if (!env.DEV_TOOLS_ENABLED) throw new AppError("DEV_TOOLS_DISABLED", "Developer tools are turned off (DEV_TOOLS_ENABLED=false).");
  const provider = await db.user.findFirst({ where: { id: input.providerId, role: "PROVIDER" }, select: { email: true } });
  if (!provider) throw new AppError("NOT_FOUND", "Pick a provider for the simulated alert.");

  const amountPaise = Math.round(input.amountRupees * 100);
  const alert = await db.bankAlert.create({
    data: {
      source: "SIMULATED",
      messageId: `simulated-${randomUUID()}@jeev.local`,
      fromAddress: "simulated@jeev.local",
      subject: "Simulated UPI credit alert",
      receivedAt: new Date(),
      dmarcPass: true,
      fromDomain: "jeev.local",
      forwardedFor: provider.email,
      trust: "SIMULATED",
      isCredit: true,
      amountPaise,
      utrCandidates: [input.utr],
      accountLast4: input.accountLast4 || null,
      parseStatus: "PARSED",
      textExcerpt: `SIMULATED: ${formatINR(amountPaise)} credited to a/c XX${input.accountLast4 || "----"} for ${provider.email}. UPI Ref No ${input.utr}.`,
      createdBy: developerId,
    },
  });
  const matchResult = await matchAlert(alert.id);
  return { alert: { ...alert, matchResult }, matchResult };
}
