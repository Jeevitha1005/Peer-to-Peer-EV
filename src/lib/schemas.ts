import { z } from "zod";

// Shared by route handlers (server) and forms (client).

export const roleSchema = z.enum(["USER", "PROVIDER", "DEVELOPER"]);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

export const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$/;

export const otpRequestSchema = z.object({
  email: emailSchema,
  role: roleSchema,
});

export const otpVerifySchema = z.object({
  email: emailSchema,
  role: roleSchema,
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined)
    .optional();

export const meUpdateSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(80, "That name is too long."),
  upiVpa: z
    .string()
    .trim()
    .regex(UPI_VPA_REGEX, "That doesn't look like a UPI ID (e.g. name@okaxis).")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  upiPayeeName: optionalText(80),
  city: optionalText(60),
  accountLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Enter exactly the last 4 digits of the account.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export type MeUpdateInput = z.input<typeof meUpdateSchema>;
