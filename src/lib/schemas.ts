import { z } from "zod";
import { CONNECTOR_TYPES } from "@/lib/constants";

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

// ── Listings ──

export const connectorSchema = z.enum(CONNECTOR_TYPES);

export const listingDetailsSchema = z.object({
  title: z.string().trim().min(5, "The title needs at least 5 characters.").max(80, "Keep the title under 80 characters."),
  description: z.string().trim().max(600, "Keep the description under 600 characters."),
  connectorTypes: z.array(connectorSchema).min(1, "Pick at least one connector type."),
  powerWatts: z.number().int().min(1000, "Power must be at least 1 kW.").max(350_000, "Power can't be more than 350 kW."),
});

export const listingLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  addressLine: z.string().trim().min(3, "Add the street address.").max(200),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2, "Add the city.").max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, "Pincode must be 6 digits."),
  accessInstructions: z.string().trim().max(600, "Keep access instructions under 600 characters."),
});

const listingHoursBase = z.object({
  openMinute: z.number().int().min(0).max(1410).multipleOf(30),
  closeMinute: z.number().int().min(30).max(1440).multipleOf(30),
  openDays: z.array(z.number().int().min(1).max(7)).min(1, "Pick at least one open day."),
  pricePerHourPaise: z.number().int().min(1000, "The minimum price is ₹10 per hour.").max(100_000, "The maximum price is ₹1,000 per hour."),
});

const hoursRule = (v: { openMinute?: number; closeMinute?: number }) =>
  v.openMinute === undefined || v.closeMinute === undefined || v.closeMinute >= v.openMinute + 30;
const hoursIssue = { message: "Closing time must be at least 30 minutes after opening time.", path: ["closeMinute"] };

export const listingHoursSchema = listingHoursBase.refine(hoursRule, hoursIssue);

const listingBase = z.object({ ...listingDetailsSchema.shape, ...listingLocationSchema.shape, ...listingHoursBase.shape });

export const listingCreateSchema = listingBase.extend({ isActive: z.boolean().default(false) }).refine(hoursRule, hoursIssue);
export const listingUpdateSchema = listingBase.partial().extend({ isActive: z.boolean().optional() }).refine(hoursRule, hoursIssue);

export type ListingCreateInput = z.output<typeof listingCreateSchema>;
export type ListingUpdateInput = z.output<typeof listingUpdateSchema>;

// ── Search & booking ──

export const idSchema = z.guid();

export const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(1).max(25).default(5),
  connector: connectorSchema.optional(),
});

export const slotsQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-24.")
    .optional(),
});

export const bookingCreateSchema = z.object({
  listingId: idSchema,
  startAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.number().int().positive(),
});
