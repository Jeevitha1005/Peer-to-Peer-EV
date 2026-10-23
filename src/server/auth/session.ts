import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import type { User } from "@/generated/prisma/client";
import { SESSION_COOKIE } from "@/lib/constants";
import { newToken, sha256 } from "@/server/auth/crypto";
import { db } from "@/server/db";
import { clientIp } from "@/server/http";

const SESSION_TTL_MS = 7 * 24 * 60 * 60_000;
const TOUCH_EVERY_MS = 5 * 60_000;

export type SessionData = { id: string; user: User };

export async function createSession(userId: string): Promise<void> {
  const h = await headers();
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: { userId, tokenHash: sha256(token), expiresAt, userAgent: h.get("user-agent")?.slice(0, 300), ip: clientIp(h) },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: h.get("x-forwarded-proto") === "https",
    expires: expiresAt,
  });
}

/** The logged-in session, or null. Cached per request. */
export const getSession = cache(async (): Promise<SessionData | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return { id: session.id, user: session.user };
});

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}
