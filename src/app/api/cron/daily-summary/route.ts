import { DateTime } from "luxon";
import { IST } from "@/lib/time";
import { formatINR } from "@/lib/money";
import { db } from "@/server/db";
import { sendMail } from "@/server/email/mailer";
import { handle, json } from "@/server/http";

/**
 * Sends an End-of-Day summary email to every Charging Provider who had confirmed/completed bookings today (IST).
 * Can be called by a daily cron job (e.g. Vercel Cron) or manually for demo purposes.
 */
export const GET = handle(async () => {
  const nowIst = DateTime.now().setZone(IST);
  const dayStart = nowIst.startOf("day").toJSDate();
  const dateLabel = nowIst.toFormat("dd LLL yyyy");

  const bookings = await db.booking.findMany({
    where: {
      status: { in: ["CONFIRMED", "COMPLETED"] },
      confirmedAt: { gte: dayStart },
    },
    include: {
      provider: { select: { id: true, email: true, fullName: true } },
    },
  });

  const byProvider = new Map<string, { email: string; name: string; count: number; totalPaise: number }>();
  for (const b of bookings) {
    const cur = byProvider.get(b.providerId) ?? {
      email: b.provider.email,
      name: b.provider.fullName ?? "Host",
      count: 0,
      totalPaise: 0,
    };
    cur.count += 1;
    cur.totalPaise += b.amountPaise;
    byProvider.set(b.providerId, cur);
  }

  let sent = 0;
  for (const [, p] of byProvider) {
    const totalFormatted = formatINR(p.totalPaise);
    await sendMail({
      to: p.email,
      subject: `Plugo Daily Summary (${dateLabel}): ${p.count} booking(s) · ${totalFormatted}`,
      text: `Hi ${p.name},\n\nHere is your Plugo EV charging summary for ${dateLabel}:\n- Total Confirmed Bookings Today: ${p.count}\n- Total Earnings Today: ${totalFormatted}\n\nThank you for hosting on Plugo!`,
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
        <h2 style="margin:0 0 12px;color:#0f172a">⚡ Plugo Daily Summary (${dateLabel})</h2>
        <p style="color:#475569">Hi ${p.name}, here is your end-of-day summary:</p>
        <div style="background:#f8fafc;padding:16px;border-radius:12px;margin:16px 0">
          <p style="margin:0 0 8px"><strong>Total Bookings Today:</strong> ${p.count}</p>
          <p style="margin:0"><strong>Total Earnings Today:</strong> ${totalFormatted}</p>
        </div>
        <p style="font-size:12px;color:#64748b">View full details anytime in your Host Dashboard (/provider).</p>
      </div>`,
    });
    sent++;
  }

  return json({ date: dateLabel, providersNotified: sent });
});
