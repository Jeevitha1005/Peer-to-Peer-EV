import "server-only";
import { redirect } from "next/navigation";
import type { Role, User } from "@/generated/prisma/client";
import { needsOnboarding, ROLE_HOME } from "@/lib/constants";
import { getSession } from "@/server/auth/session";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";

/**
 * A DEVELOPER account only counts while its email is still in DEVELOPER_EMAILS — re-checked on every request,
 * so removing an address from .env (and restarting) locks that account out of /dev and /api/dev at once.
 */
const developerRevoked = (user: User) => user.role === "DEVELOPER" && !env.DEVELOPER_EMAILS.includes(user.email.toLowerCase());

const isDriverOrHost = (r: Role) => r === "USER" || r === "PROVIDER";

/** For route handlers: throws UNAUTHENTICATED / FORBIDDEN. No roles = any logged-in user. */
export async function requireRole(...roles: Role[]): Promise<User> {
  const session = await getSession();
  if (!session) throw new AppError("UNAUTHENTICATED", "Please log in first.");
  if (developerRevoked(session.user)) throw new AppError("FORBIDDEN", "This account is no longer allowed to use the Developer console.");
  const allowed =
    roles.length === 0 ||
    roles.includes(session.user.role) ||
    (isDriverOrHost(session.user.role) && roles.some((r) => isDriverOrHost(r)));
  if (!allowed) {
    throw new AppError("FORBIDDEN", "You don't have access to this.");
  }
  return session.user;
}

/** For layouts/pages: redirects instead of throwing, and sends incomplete profiles to onboarding. */
export async function requirePageRole(...roles: Role[]): Promise<User> {
  const session = await getSession();
  if (!session || developerRevoked(session.user)) redirect("/login");
  const { user } = session;
  const allowed =
    roles.length === 0 ||
    roles.includes(user.role) ||
    (isDriverOrHost(user.role) && roles.some((r) => isDriverOrHost(r)));
  if (!allowed) redirect(ROLE_HOME[user.role]);
  if (needsOnboarding(user)) redirect("/onboarding");
  return user;
}

export function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
    upiVpa: user.upiVpa,
    upiPayeeName: user.upiPayeeName,
    city: user.city,
  };
}

export type PublicUser = ReturnType<typeof publicUser>;
