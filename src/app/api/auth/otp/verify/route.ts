import { needsOnboarding, ROLE_HOME } from "@/lib/constants";
import { otpVerifySchema } from "@/lib/schemas";
import { publicUser } from "@/server/auth/guards";
import { verifyOtp } from "@/server/auth/otp";
import { createSession } from "@/server/auth/session";
import { handle, json } from "@/server/http";
import { log } from "@/server/log";

export const POST = handle(async (req) => {
  const body = otpVerifySchema.parse(await req.json());
  const user = await verifyOtp(body);
  await createSession(user.id);
  log.info("auth.login", { userId: user.id, role: user.role });
  return json({ user: publicUser(user), next: needsOnboarding(user) ? "/onboarding" : ROLE_HOME[body.role] });
});
