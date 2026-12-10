import { randomInt } from "node:crypto";
import type { Role, User } from "@/generated/prisma/client";
import { OTP_RESEND_SEC, ROLE_LABEL } from "@/lib/constants";
import { hmac, safeEqualHex } from "@/server/auth/crypto";
import { db } from "@/server/db";
import { sendMail } from "@/server/email/mailer";
import { enqueueEmail } from "@/server/email/outbox";
import { renderEmail } from "@/server/email/templates";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log, maskSensitive } from "@/server/log";

const OTP_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_HOUR = 5;
const MAX_REQUESTS_PER_HOUR_PER_IP = 20;

const codeHash = (email: string, code: string) => hmac(`${email}:${code}`);

function assertDeveloperAllowed(email: string, role: Role) {
  if (role === "DEVELOPER" && !env.DEVELOPER_EMAILS.includes(email)) {
    throw new AppError("FORBIDDEN", "This email isn't allowed to use the Developer console.");
  }
}

function roleMismatch(existing: Role): AppError {
  return new AppError("ROLE_MISMATCH", `This email is registered as a ${ROLE_LABEL[existing]}. Switch to that tab to log in.`);
}

export async function requestOtp(input: { email: string; role: Role; ip: string | null }): Promise<void> {
  const { email, role } = input;
  assertDeveloperAllowed(email, role);

  const existing = await db.user.findUnique({ where: { email }, select: { role: true } });
  if (existing && (existing.role === "DEVELOPER" || role === "DEVELOPER") && existing.role !== role) {
    throw roleMismatch(existing.role);
  }

  const recent = await db.otpCode.findMany({
    where: { email, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent.length >= MAX_REQUESTS_PER_HOUR) {
    throw new AppError("OTP_RATE_LIMITED", "Too many codes asked for this email. Please try again in an hour.");
  }
  // Per IP too (DB count, survives restarts), so one device can't spray codes at many inboxes.
  if (input.ip) {
    const fromIp = await db.otpCode.count({ where: { ip: input.ip, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } } });
    if (fromIp >= MAX_REQUESTS_PER_HOUR_PER_IP) {
      throw new AppError("OTP_RATE_LIMITED", "Too many login codes from this network. Please try again in an hour.");
    }
  }
  const last = recent[0];
  if (last) {
    const waitSec = Math.ceil(OTP_RESEND_SEC - (Date.now() - last.createdAt.getTime()) / 1000);
    if (waitSec > 0) throw new AppError("OTP_RATE_LIMITED", `Please wait ${waitSec}s before asking for a new code.`);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const otp = await db.$transaction(async (tx) => {
    const row = await tx.otpCode.create({
      data: { email, roleRequested: role, codeHash: codeHash(email, code), expiresAt: new Date(Date.now() + OTP_TTL_MS), ip: input.ip },
    });
    await enqueueEmail(tx, { to: email, template: "LOGIN_OTP", params: { code } });
    return row;
  });

  // Send OTP immediately so serverless deployments (e.g. Vercel) work 24/7 without needing `pnpm worker` running.
  try {
    const rendered = renderEmail("LOGIN_OTP", { code }, env.APP_BASE_URL);
    await sendMail({ to: email, ...rendered });
    await db.emailOutbox.updateMany({
      where: { toEmail: email, template: "LOGIN_OTP", status: "PENDING" },
      data: { status: "SENT", sentAt: new Date(), params: {} },
    });
  } catch (err) {
    log.warn("auth.otp_direct_send_failed", { otpId: otp.id, error: err instanceof Error ? err.message : String(err) });
  }

  log.info("auth.otp_requested", { otpId: otp.id, role });
  // ARCHITECTURE §13.6: the only place a code is ever printed, and only with AUTH_DEV_SHOW_OTP=true.
  if (env.AUTH_DEV_SHOW_OTP) console.log(`[dev] OTP for ${maskSensitive(email)}: ${code}`);
}

export async function verifyOtp(input: { email: string; role: Role; code: string }): Promise<User> {
  const { email, role, code } = input;
  assertDeveloperAllowed(email, role);

  const otp = await db.otpCode.findFirst({
    where: { email, roleRequested: role, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt.getTime() < Date.now()) {
    throw new AppError("OTP_EXPIRED", "That code has expired. Ask for a new one.");
  }
  if (otp.attempts >= MAX_ATTEMPTS) {
    throw new AppError("OTP_TOO_MANY_ATTEMPTS", "Too many wrong tries. Ask for a new code.");
  }
  if (!safeEqualHex(codeHash(email, code), otp.codeHash)) {
    const { attempts } = await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    const left = MAX_ATTEMPTS - attempts;
    if (left <= 0) throw new AppError("OTP_TOO_MANY_ATTEMPTS", "Too many wrong tries. Ask for a new code.");
    throw new AppError("OTP_INVALID", `That code is wrong. ${left} ${left === 1 ? "try" : "tries"} left.`);
  }

  // Consume atomically so the same code can't log in twice.
  const consumed = await db.otpCode.updateMany({ where: { id: otp.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (consumed.count === 0) throw new AppError("OTP_EXPIRED", "That code was already used. Ask for a new one.");

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    if ((existing.role === "DEVELOPER" || role === "DEVELOPER") && existing.role !== role) {
      throw roleMismatch(existing.role);
    }
    return existing;
  }
  const user = await db.user.create({ data: { email, role } });
  log.info("auth.user_created", { userId: user.id, role });
  return user;
}
