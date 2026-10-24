// Matches bank alerts to payments waiting for verification (ARCHITECTURE §8.3 "Matcher").
// Runs from both directions: a new alert (IMAP / simulator) and a new UTR. No "server-only": the worker uses it.
import type { BankAlert, MatchResult, Payment } from "@/generated/prisma/client";
import { forwardedForIncludes, sameInbox } from "@/server/bank-alerts/trust";
import { transition } from "@/server/bookings/state-machine";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

const TOO_OLD_SLACK_MS = 10 * 60_000;

type PaymentWithBooking = Payment & {
  booking: { id: string; status: string; createdAt: Date; provider: { email: string; accountLast4: string | null } };
};

const paymentInclude = { booking: { select: { id: true, status: true, createdAt: true, provider: { select: { email: true, accountLast4: true } } } } } as const;

/** Conditions that don't depend on a payment. */
function precheck(alert: BankAlert): MatchResult | null {
  if (alert.trust === "UNTRUSTED") return "UNTRUSTED";
  if (!alert.isCredit || alert.parseStatus !== "PARSED") return "SKIPPED";
  if (alert.trust === "SIMULATED" && !env.DEV_TOOLS_ENABLED) return "UNTRUSTED";
  return null;
}

/** Every rule must hold, checked in the documented order. */
export function evaluate(alert: BankAlert, payment: PaymentWithBooking): MatchResult {
  const pre = precheck(alert);
  if (pre) return pre;
  if (payment.status !== "PENDING_VERIFICATION" || payment.booking.status !== "PENDING_VERIFICATION") return "NO_PENDING_PAYMENT";
  if (!alert.utrCandidates.includes(payment.utr)) return "NO_PENDING_PAYMENT";

  // Provider binding: stops a user replaying a genuine credit alert from their own bank account.
  // Plus-aliases count as the provider's inbox (see inboxKey in trust.ts).
  const providerEmail = payment.booking.provider.email;
  const boundToProvider =
    alert.trust === "BANK_DIRECT"
      ? sameInbox(env.INBOX_OWNER_PROVIDER_EMAIL, providerEmail)
      : alert.trust === "BANK_FORWARDED"
        ? forwardedForIncludes(alert.forwardedFor, providerEmail)
        : alert.trust === "PROVIDER_FORWARDED"
          ? sameInbox(alert.fromAddress, providerEmail)
          : alert.trust === "SIMULATED";
  if (!boundToProvider) return "PROVIDER_MISMATCH";

  const providerLast4 = payment.booking.provider.accountLast4;
  if (providerLast4 && alert.accountLast4 && !providerLast4.endsWith(alert.accountLast4)) return "ACCOUNT_MISMATCH";
  if (alert.amountPaise !== payment.amountPaise) return "AMOUNT_MISMATCH";
  if (alert.receivedAt.getTime() < payment.booking.createdAt.getTime() - TOO_OLD_SLACK_MS) return "TOO_OLD";
  return "MATCHED";
}

/** Payment VERIFIED (inside transition), alert MATCHED, booking CONFIRMED — one transaction. */
async function confirm(alert: BankAlert, payment: PaymentWithBooking): Promise<boolean> {
  try {
    await db.$transaction(async (tx) => {
      await tx.bankAlert.update({ where: { id: alert.id }, data: { matchResult: "MATCHED", matchedPaymentId: payment.id } });
      await transition({
        tx,
        bookingId: payment.bookingId,
        from: "PENDING_VERIFICATION",
        to: "CONFIRMED",
        actor: { type: "SYSTEM" },
        via: "AUTO_BANK_EMAIL",
        bankAlertId: alert.id,
      });
    });
    log.info("bank_alert.matched", { alertId: alert.id, paymentId: payment.id });
    return true;
  } catch (err) {
    // The provider confirmed (or it expired) a moment earlier.
    if (err instanceof AppError && err.code === "INVALID_TRANSITION") return false;
    throw err;
  }
}

async function record(alertId: string, result: MatchResult) {
  await db.bankAlert.update({ where: { id: alertId }, data: { matchResult: result } });
}

/** New alert → look for a waiting payment with one of its UTRs. */
export async function matchAlert(alertId: string): Promise<MatchResult | null> {
  const alert = await db.bankAlert.findUnique({ where: { id: alertId } });
  if (!alert || alert.matchResult === "MATCHED") return alert?.matchResult ?? null;

  let result: MatchResult = precheck(alert) ?? "NO_PENDING_PAYMENT";
  if (result === "NO_PENDING_PAYMENT" && alert.utrCandidates.length > 0) {
    const payments = await db.payment.findMany({
      where: { utr: { in: alert.utrCandidates }, status: "PENDING_VERIFICATION" },
      include: paymentInclude,
    });
    let firstFailure: MatchResult | null = null;
    for (const p of payments) {
      const r = evaluate(alert, p);
      if (r === "MATCHED" && (await confirm(alert, p))) return "MATCHED";
      firstFailure ??= r === "MATCHED" ? "NO_PENDING_PAYMENT" : r;
    }
    result = firstFailure ?? "NO_PENDING_PAYMENT";
  }
  await record(alert.id, result);
  log.info("bank_alert.checked", { alertId: alert.id, result });
  return result;
}

/** New UTR → maybe the bank email already arrived. Alerts stay unmatched so later UTRs can still use them. */
export async function matchPendingPayment(paymentId: string): Promise<MatchResult | null> {
  const payment = await db.payment.findUnique({ where: { id: paymentId }, include: paymentInclude });
  if (!payment || payment.status !== "PENDING_VERIFICATION") return null;

  const alerts = await db.bankAlert.findMany({
    where: { utrCandidates: { has: payment.utr }, OR: [{ matchResult: null }, { matchResult: { not: "MATCHED" } }] },
    orderBy: { receivedAt: "desc" },
    take: 10,
  });
  let last: MatchResult | null = null;
  for (const alert of alerts) {
    const r = evaluate(alert, payment);
    if (r === "MATCHED" && (await confirm(alert, payment))) return "MATCHED";
    last = r === "MATCHED" ? "NO_PENDING_PAYMENT" : r;
    await record(alert.id, last);
  }
  return last;
}
