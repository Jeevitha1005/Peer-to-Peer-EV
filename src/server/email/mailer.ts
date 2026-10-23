import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/server/env";

let transport: Transporter | null = null;

function getTransport(): Transporter {
  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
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
