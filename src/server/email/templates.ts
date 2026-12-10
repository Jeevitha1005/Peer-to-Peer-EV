import { z } from "zod";
import type { EmailTemplate } from "@/generated/prisma/client";
import { REPORT_REASON_LABEL, REPORT_REASONS } from "@/lib/constants";
import { directionsUrl, formatAddress, formatCoords } from "@/lib/geo";
import { formatINR } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

// Params are stored as JSON in email_outbox and re-validated here at send time.
const slot = { reference: z.string(), listingTitle: z.string(), startAt: z.string(), endAt: z.string() };

export const emailParamSchemas = {
  LOGIN_OTP: z.object({ code: z.string().regex(/^\d{6}$/) }),
  BOOKING_CREATED_USER: z.object({
    ...slot,
    bookingId: z.string(),
    amountPaise: z.number().int(),
    payeeVpa: z.string(),
    payeeName: z.string(),
    paymentWindowMin: z.number().int(),
    spot: z.string().optional(),
  }),
  PAYMENT_CLAIMED_PROVIDER: z.object({
    ...slot,
    amountPaise: z.number().int(),
    utr: z.string(),
    userName: z.string(),
    confirmToken: z.string(),
    rejectToken: z.string(),
  }),
  BOOKING_CONFIRMED_USER: z.object({
    ...slot,
    bookingId: z.string(),
    spot: z.string().optional(),
    buildingName: z.string().nullish(),
    addressLine: z.string(),
    landmark: z.string().nullish(),
    city: z.string(),
    state: z.string().nullish(),
    pincode: z.string(),
    lat: z.number(),
    lng: z.number(),
    accessInstructions: z.string(),
    providerEmail: z.string(),
  }),
  BOOKING_CONFIRMED_PROVIDER: z.object({
    ...slot,
    userName: z.string(),
    via: z.enum(["AUTO_BANK_EMAIL", "PROVIDER_DASHBOARD", "PROVIDER_EMAIL_LINK"]),
  }),
  PAYMENT_REJECTED_USER: z.object({
    ...slot,
    amountPaise: z.number().int(),
    providerEmail: z.string(),
    reason: z.string().nullish(),
  }),
  BOOKING_EXPIRED_USER: z.object({ ...slot }),
  BOOKING_CANCELLED_USER: z.object({ ...slot, amountPaise: z.number().int(), reason: z.string() }),
  BOOKING_COMPLETED_USER: z.object({ ...slot, amountPaise: z.number().int(), utr: z.string() }),
  DEV_TEST: z.object({ requestedBy: z.string(), requestedAt: z.string() }),
  // Reports: the reason is a fixed enum; the driver's free-text details never go into any email.
  REPORT_RECEIVED_USER: z.object({ reference: z.string(), listingTitle: z.string(), bookingId: z.string(), reason: z.enum(REPORT_REASONS) }),
  REPORT_FILED_PROVIDER: z.object({ reference: z.string(), listingTitle: z.string(), reason: z.enum(REPORT_REASONS) }),
  REPORT_FILED_DEVELOPER: z.object({
    reference: z.string(),
    listingTitle: z.string(),
    reason: z.enum(REPORT_REASONS),
    providerEmail: z.string(),
    openReportsForProvider: z.number().int(),
  }),
} satisfies Record<EmailTemplate, z.ZodType>;

export type EmailParams = { [K in EmailTemplate]: z.input<(typeof emailParamSchemas)[K]> };

type Rendered = { subject: string; html: string; text: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

type Block = { p: string } | { rows: [string, string][] } | { button: { label: string; href: string; tone?: "primary" | "muted" } } | { code: string };

/** One shared layout: green header, white card, buttons. Email clients need inline styles. */
function layout(title: string, blocks: Block[]): { html: string; text: string } {
  const html: string[] = [];
  const text: string[] = [title, ""];
  for (const b of blocks) {
    if ("p" in b) {
      html.push(`<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#0f172a">${esc(b.p)}</p>`);
      text.push(b.p, "");
    } else if ("rows" in b) {
      html.push(
        `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:14px">${b.rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #e2e8f0;width:40%">${esc(k)}</td><td style="padding:8px 0;color:#0f172a;border-bottom:1px solid #e2e8f0;font-weight:600">${esc(v)}</td></tr>`,
          )
          .join("")}</table>`,
      );
      text.push(...b.rows.map(([k, v]) => `${k}: ${v}`), "");
    } else if ("button" in b) {
      const primary = b.button.tone !== "muted";
      html.push(
        `<p style="margin:0 0 12px"><a href="${esc(b.button.href)}" style="display:inline-block;padding:12px 22px;border-radius:12px;font-size:15px;font-weight:600;text-decoration:none;${
          primary ? "background:#10b981;color:#ffffff" : "background:#f1f5f9;color:#0f172a"
        }">${esc(b.button.label)}</a></p>`,
      );
      text.push(`${b.button.label}: ${b.button.href}`, "");
    } else {
      html.push(
        `<div style="margin:12px 0 20px;padding:18px 16px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fafc;text-align:center">
  <div style="font-size:34px;letter-spacing:8px;font-weight:700;color:#0f172a;font-family:ui-monospace,Menlo,monospace;user-select:all;-webkit-user-select:all">${esc(b.code)}</div>
  <p style="margin:8px 0 0;font-size:12px;color:#64748b">Tap or click the code above to select and copy.</p>
</div>`,
      );
      text.push(b.code, "");
    }
  }
  text.push("— Plugo");
  return {
    html: `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#fafaf9;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" style="max-width:520px;margin:0 auto;width:100%;border-collapse:collapse">
<tr><td style="background:linear-gradient(135deg,#10b981,#059669);background-color:#10b981;padding:20px 28px;border-radius:20px 20px 0 0;color:#ffffff;font-size:20px;font-weight:700">⚡ Plugo</td></tr>
<tr><td style="background:#ffffff;padding:28px;border-radius:0 0 20px 20px;border:1px solid #e2e8f0;border-top:0">
<h1 style="margin:0 0 16px;font-size:20px;color:#0f172a">${esc(title)}</h1>
${html.join("\n")}
</td></tr>
<tr><td style="padding:16px 8px;text-align:center;color:#94a3b8;font-size:12px">Plugo · EV charging spots shared by people near you</td></tr>
</table></body></html>`,
    text: text.join("\n"),
  };
}

const VIA_LABEL = {
  AUTO_BANK_EMAIL: "automatically, from your bank's credit alert",
  PROVIDER_DASHBOARD: "by you, from the dashboard",
  PROVIDER_EMAIL_LINK: "by you, from the email link",
} as const;

export function renderEmail(template: EmailTemplate, rawParams: unknown, baseUrl: string): Rendered {
  const withSubject = (subject: string, title: string, blocks: Block[]) => ({ subject, ...layout(title, blocks) });

  switch (template) {
    case "LOGIN_OTP": {
      const p = emailParamSchemas.LOGIN_OTP.parse(rawParams);
      return withSubject(`${p.code} is your Plugo login code`, "Sign in to Plugo", [
        { p: "Sign in to Plugo — Use this one-time verification code to access your account as a Driver or Charging Provider." },
        { code: p.code },
        { p: "This code expires in 10 minutes. Never share this code with anyone. If you didn't request this login, you can safely ignore this email." },
      ]);
    }
    case "BOOKING_CREATED_USER": {
      const p = emailParamSchemas.BOOKING_CREATED_USER.parse(rawParams);
      return withSubject(`Pay ${formatINR(p.amountPaise)} to hold your slot · ${p.reference}`, "Your slot is on hold", [
        { p: `Pay ${formatINR(p.amountPaise)} to ${p.payeeName} by UPI within ${p.paymentWindowMin} minutes, then enter the 12-digit UTR on the booking page.` },
        {
          rows: [
            ["Reference", p.reference],
            ["Charger", p.listingTitle],
            ...(p.spot ? [["Spot", p.spot] as [string, string]] : []),
            ["When", formatSlotRange(p.startAt, p.endAt)],
            ["Pay to UPI ID", p.payeeVpa],
            ["UPI name", p.payeeName],
            ["Amount", formatINR(p.amountPaise)],
          ],
        },
        { button: { label: "Open booking and pay", href: `${baseUrl}/bookings/${p.bookingId}` } },
      ]);
    }
    case "PAYMENT_CLAIMED_PROVIDER": {
      const p = emailParamSchemas.PAYMENT_CLAIMED_PROVIDER.parse(rawParams);
      return withSubject(`Did you receive ${formatINR(p.amountPaise)}? UTR ${p.utr} · ${p.reference}`, "Please check your payment", [
        { p: `${p.userName} says they paid you ${formatINR(p.amountPaise)} by UPI. Check your bank or UPI app for this UTR, then tell us.` },
        {
          rows: [
            ["UTR", p.utr],
            ["Amount", formatINR(p.amountPaise)],
            ["Reference", p.reference],
            ["Charger", p.listingTitle],
            ["When", formatSlotRange(p.startAt, p.endAt)],
          ],
        },
        { button: { label: "Payment received — allow booking", href: `${baseUrl}/a/${p.confirmToken}` } },
        { button: { label: "Not received", href: `${baseUrl}/a/${p.rejectToken}`, tone: "muted" } },
        { p: "These links work once and expire in 24 hours." },
      ]);
    }
    case "BOOKING_CONFIRMED_USER": {
      const p = emailParamSchemas.BOOKING_CONFIRMED_USER.parse(rawParams);
      return withSubject(`Confirmed: ${p.listingTitle} · ${p.reference}`, "Your booking is confirmed", [
        { p: "Payment verified. Here's where to go." },
        {
          rows: [
            ["Reference", p.reference],
            ["Charger", p.listingTitle],
            ...(p.spot ? [["Spot", p.spot] as [string, string]] : []),
            ["When", formatSlotRange(p.startAt, p.endAt)],
            ["Address", formatAddress(p)],
            ["Coordinates", formatCoords(p.lat, p.lng)],
            ["Provider email", p.providerEmail],
          ],
        },
        ...(p.accessInstructions ? [{ p: `Access instructions: ${p.accessInstructions}` }] : []),
        { button: { label: "Get directions", href: directionsUrl(p.lat, p.lng) } },
        { button: { label: "View booking", href: `${baseUrl}/bookings/${p.bookingId}`, tone: "muted" } },
      ]);
    }
    case "BOOKING_CONFIRMED_PROVIDER": {
      const p = emailParamSchemas.BOOKING_CONFIRMED_PROVIDER.parse(rawParams);
      return withSubject(`Booking confirmed · ${p.reference}`, "A booking is confirmed", [
        { p: `The payment was verified ${VIA_LABEL[p.via]}.` },
        {
          rows: [
            ["Reference", p.reference],
            ["Charger", p.listingTitle],
            ["When", formatSlotRange(p.startAt, p.endAt)],
            ["Driver", p.userName],
          ],
        },
        { button: { label: "Open dashboard", href: `${baseUrl}/provider` } },
      ]);
    }
    case "PAYMENT_REJECTED_USER": {
      const p = emailParamSchemas.PAYMENT_REJECTED_USER.parse(rawParams);
      return withSubject(`Payment not received · ${p.reference}`, "The provider didn't receive your payment", [
        { p: `The provider says the ${formatINR(p.amountPaise)} payment for ${p.listingTitle} hasn't reached them, so the booking was not confirmed.` },
        ...(p.reason ? [{ p: `Their note: ${p.reason}` }] : []),
        { p: `If you did pay, email the provider at ${p.providerEmail} with your UTR and a screenshot.` },
        { rows: [["Reference", p.reference], ["When", formatSlotRange(p.startAt, p.endAt)]] },
      ]);
    }
    case "BOOKING_EXPIRED_USER": {
      const p = emailParamSchemas.BOOKING_EXPIRED_USER.parse(rawParams);
      return withSubject(`Booking expired · ${p.reference}`, "Your booking expired", [
        { p: `The booking for ${p.listingTitle} wasn't completed in time, so the slot has been released.` },
        { rows: [["Reference", p.reference], ["When", formatSlotRange(p.startAt, p.endAt)]] },
        { button: { label: "Find another slot", href: `${baseUrl}/search` } },
      ]);
    }
    case "BOOKING_CANCELLED_USER": {
      const p = emailParamSchemas.BOOKING_CANCELLED_USER.parse(rawParams);
      return withSubject(`Booking cancelled by the provider · ${p.reference}`, "The provider cancelled your booking", [
        { p: `Reason: ${p.reason}` },
        { p: `The provider will refund ${formatINR(p.amountPaise)} to you directly on UPI.` },
        { rows: [["Reference", p.reference], ["Charger", p.listingTitle], ["When", formatSlotRange(p.startAt, p.endAt)]] },
      ]);
    }
    case "DEV_TEST": {
      const p = emailParamSchemas.DEV_TEST.parse(rawParams);
      return withSubject("Plugo test email", "Gmail sending works", [
        { p: "This test email went through the outbox and the worker, so the whole email path is working." },
        { rows: [["Requested by", p.requestedBy], ["Requested at", p.requestedAt]] },
        { button: { label: "Open the developer console", href: `${baseUrl}/dev` } },
      ]);
    }
    case "REPORT_RECEIVED_USER": {
      const p = emailParamSchemas.REPORT_RECEIVED_USER.parse(rawParams);
      return withSubject(`We got your report · ${p.reference}`, "Thanks for telling us", [
        { p: "We've received your report and a person on the Plugo team will look at it. Reports help keep providers honest." },
        { rows: [["Reference", p.reference], ["Charger", p.listingTitle], ["Problem", REPORT_REASON_LABEL[p.reason]]] },
        { p: "For refunds, contact the provider directly by email. Plugo doesn't hold money, so it can't refund payments itself." },
        { button: { label: "View booking", href: `${baseUrl}/bookings/${p.bookingId}`, tone: "muted" } },
      ]);
    }
    case "REPORT_FILED_PROVIDER": {
      const p = emailParamSchemas.REPORT_FILED_PROVIDER.parse(rawParams);
      return withSubject(`A driver reported a problem · ${p.reference}`, "A driver reported a problem", [
        { p: "A driver reported a problem with one of your bookings. The Plugo team will review it. If it's about a payment, check your bank app and reply to the driver." },
        { rows: [["Reference", p.reference], ["Charger", p.listingTitle], ["Problem", REPORT_REASON_LABEL[p.reason]]] },
        { button: { label: "Open your bookings", href: `${baseUrl}/provider/bookings` } },
      ]);
    }
    case "REPORT_FILED_DEVELOPER": {
      const p = emailParamSchemas.REPORT_FILED_DEVELOPER.parse(rawParams);
      return withSubject(`New provider report: ${REPORT_REASON_LABEL[p.reason]} · ${p.reference}`, "New provider report", [
        {
          rows: [
            ["Reference", p.reference],
            ["Charger", p.listingTitle],
            ["Provider", p.providerEmail],
            ["Problem", REPORT_REASON_LABEL[p.reason]],
            ["Open reports for this provider", String(p.openReportsForProvider)],
          ],
        },
        { button: { label: "Review in /dev/reports", href: `${baseUrl}/dev/reports` } },
      ]);
    }
    case "BOOKING_COMPLETED_USER": {
      const p = emailParamSchemas.BOOKING_COMPLETED_USER.parse(rawParams);
      return withSubject(`Thanks for charging with Plugo · ${p.reference}`, "Thanks for charging with Plugo", [
        { p: "Here's your receipt." },
        {
          rows: [
            ["Reference", p.reference],
            ["Charger", p.listingTitle],
            ["When", formatSlotRange(p.startAt, p.endAt)],
            ["Paid", formatINR(p.amountPaise)],
            ["UTR", p.utr],
          ],
        },
      ]);
    }
  }
}
