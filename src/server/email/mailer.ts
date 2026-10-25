import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/server/env";

let transport: Transporter | null = null;

function getTransport(): Transporter {
  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    // Fail within seconds on a blocked port or dead Wi-Fi instead of nodemailer's multi-minute defaults.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transport;
}

export type MailMessage = { to: string; subject: string; html: string; text: string };

/** Only the worker calls this. Route handlers enqueue via outbox.ts instead. */
export async function sendMail(msg: MailMessage): Promise<void> {
  await getTransport().sendMail({
    from: { name: env.MAIL_FROM_NAME, address: env.GMAIL_USER },
    ...msg,
  });
}

/** SMTP login check without sending anything (pnpm doctor). */
export async function verifyMail(): Promise<void> {
  await getTransport().verify();
}

/** Gmail's "slow down" replies: 421 (try again later) and 454 (temporary auth/rate limit). */
export function isSmtpRateLimit(err: unknown): boolean {
  const code = (err as { responseCode?: unknown } | null)?.responseCode;
  return code === 421 || code === 454;
}
