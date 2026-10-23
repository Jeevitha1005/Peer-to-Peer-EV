import "server-only";
import { redirect } from "next/navigation";
import type { Role, User } from "@/generated/prisma/client";
import { needsOnboarding, ROLE_HOME } from "@/lib/constants";
import { getSession } from "@/server/auth/session";
import { AppError } from "@/server/errors";

/** For route handlers: throws UNAUTHENTICATED / FORBIDDEN. No roles = any logged-in user. */
export async function requireRole(...roles: Role[]): Promise<User> {
  const session = await getSession();
  if (!session) throw new AppError("UNAUTHENTICATED", "Please log in first.");
  if (roles.length && !roles.includes(session.user.role)) {
    throw new AppError("FORBIDDEN", "You don't have access to this.");
  }
  return session.user;
}

/** For layouts/pages: redirects instead of throwing, and sends incomplete profiles to onboarding. */
export async function requirePageRole(...roles: Role[]): Promise<User> {
  const session = await getSession();
  if (!session) redirect("/login");
  const { user } = session;
  if (roles.length && !roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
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
    accountLast4: user.accountLast4,
  };
}

export type PublicUser = ReturnType<typeof publicUser>;
