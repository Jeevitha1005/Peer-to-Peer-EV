import { OTP_RESEND_SEC } from "@/lib/constants";
import { otpRequestSchema } from "@/lib/schemas";
import { requestOtp } from "@/server/auth/otp";
import { clientIp, handle, json } from "@/server/http";

export const POST = handle(async (req) => {
  const body = otpRequestSchema.parse(await req.json());
  await requestOtp({ ...body, ip: clientIp(req.headers) });
  return json({ ok: true, resendAfterSec: OTP_RESEND_SEC });
});
