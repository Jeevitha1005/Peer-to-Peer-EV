import { z } from "zod";
import {
  CONNECTOR_TYPES,
  MAX_PRICE_PAISE,
  MAX_SOCKETS,
  MIN_PRICE_PAISE,
  PHOTO_KINDS,
  REPORT_REASONS,
  REPORT_STATUSES,
  VEHICLE_TYPES,
} from "@/lib/constants";

// Shared by route handlers (server) and forms (client).

export const roleSchema = z.enum(["USER", "PROVIDER", "DEVELOPER"]);

export const emailSchema = z
  .string()
  .trim()
  .max(254, "That email address is too long.")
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
});

export type MeUpdateInput = z.input<typeof meUpdateSchema>;

// ── Listings ──

export const connectorSchema = z.enum(CONNECTOR_TYPES);
export const vehicleSchema = z.enum(VEHICLE_TYPES, "Choose scooter or car.");
export const photoKindSchema = z.enum(PHOTO_KINDS);

const socketCountSchema = (what: string) =>
  z.number(`Enter how many ${what} you have.`).int(`Enter a whole number of ${what}.`).min(0).max(MAX_SOCKETS, `At most ${MAX_SOCKETS} ${what}.`);

const listingDetailsBase = z.object({
  title: z.string().trim().min(5, "The title needs at least 5 characters.").max(80, "Keep the title under 80 characters."),
  description: z.string().trim().max(600, "Keep the description under 600 characters."),
  carSockets: socketCountSchema("car sockets"),
  scooterPoints: socketCountSchema("scooter charging points"),
  connectorTypes: z
    .array(connectorSchema)
    .max(CONNECTOR_TYPES.length)
    .refine((a) => new Set(a).size === a.length, "Each connector type only once."),
  powerWatts: z
    .number("Enter the total electricity capacity in watts.")
    .int("Enter the capacity in whole watts.")
    .min(500, "Total capacity must be at least 500 W.")
    .max(350_000, "Total capacity can't be more than 350,000 W."),
});

/** Cross-field listing rules, shared by the forms, the create/update schemas and the service (which merges in saved values). */
export function listingRuleIssue(v: {
  openMinute?: number;
  closeMinute?: number;
  carSockets?: number;
  scooterPoints?: number;
  connectorTypes?: readonly string[];
}): { message: string; path: string[] } | null {
  if (v.carSockets !== undefined && v.scooterPoints !== undefined && v.carSockets + v.scooterPoints < 1) {
    return { message: "Add at least one car socket or scooter charging point.", path: ["carSockets"] };
  }
  if (v.carSockets !== undefined && v.carSockets > 0 && v.connectorTypes !== undefined && v.connectorTypes.length === 0) {
    return { message: "Pick the connector types your car sockets have.", path: ["connectorTypes"] };
  }
  if (v.openMinute !== undefined && v.closeMinute !== undefined && v.closeMinute < v.openMinute + 30) {
    return { message: "Closing time must be at least 30 minutes after opening time.", path: ["closeMinute"] };
  }
  return null;
}

const withListingRules = <T extends z.ZodType<Parameters<typeof listingRuleIssue>[0]>>(schema: T) =>
  schema.superRefine((v, ctx) => {
    const issue = listingRuleIssue(v);
    if (issue) ctx.addIssue({ code: "custom", ...issue });
  });

export const listingDetailsSchema = withListingRules(listingDetailsBase);

export const listingLocationSchema = z.object({
  lat: z.number("Set the exact latitude.").min(-90, "Latitude must be between -90 and 90.").max(90, "Latitude must be between -90 and 90."),
  lng: z.number("Set the exact longitude.").min(-180, "Longitude must be between -180 and 180.").max(180, "Longitude must be between -180 and 180."),
  buildingName: z.string().trim().min(2, "Add the building name or house number.").max(120, "Keep the building name under 120 characters."),
  addressLine: z.string().trim().min(3, "Add the street and area.").max(200),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2, "Add the city.").max(60),
  state: z.string().trim().min(2, "Add the state.").max(60),
  pincode: z.string().trim().regex(/^\d{6}$/, "Pincode must be 6 digits."),
  accessInstructions: z.string().trim().max(600, "Keep access instructions under 600 characters."),
});

const listingHoursBase = z.object({
  openMinute: z.number().int().min(0).max(1410).multipleOf(30),
  closeMinute: z.number().int().min(30).max(1440).multipleOf(30),
  openDays: z
    .array(z.number().int().min(1).max(7))
    .min(1, "Pick at least one open day.")
    .max(7)
    .refine((a) => new Set(a).size === a.length, "Each day only once."),
  pricePerHourPaise: z
    .number("Enter the price per hour.")
    .int("Use whole paise (for example ₹4.50).")
    .min(MIN_PRICE_PAISE, "The minimum price is ₹3 per hour.")
    .max(MAX_PRICE_PAISE, "The maximum price is ₹10 per hour."),
});

export const listingHoursSchema = withListingRules(listingHoursBase);

const listingBase = z.object({ ...listingDetailsBase.shape, ...listingLocationSchema.shape, ...listingHoursBase.shape });

export const listingCreateSchema = withListingRules(listingBase.extend({ isActive: z.boolean().default(false) }));
export const listingUpdateSchema = withListingRules(listingBase.partial().extend({ isActive: z.boolean().optional() }));

export type ListingCreateInput = z.output<typeof listingCreateSchema>;
export type ListingUpdateInput = z.output<typeof listingUpdateSchema>;

// ── Search & booking ──

export const idSchema = z.guid();

export const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(1).max(50).default(5),
  vehicle: vehicleSchema,
  connector: connectorSchema.optional(),
});

export const citiesQuerySchema = z.object({ vehicle: vehicleSchema });

export const slotsQuerySchema = z.object({
  vehicle: vehicleSchema,
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-24.")
    .optional(),
});

export const bookingCreateSchema = z.object({
  listingId: idSchema,
  vehicleType: vehicleSchema,
  startAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.number().int().positive(),
  paymentMethod: z.enum(["UPI", "CASH"]).default("UPI"),
});

export const reportCreateSchema = z.object({
  reason: z.enum(REPORT_REASONS, "Pick what went wrong."),
  details: z
    .string("Tell us what happened.")
    .trim()
    .min(10, "Tell us a little more (at least 10 characters).")
    .max(500, "Keep it under 500 characters."),
});

export const reportUpdateSchema = z.object({
  status: z.enum(REPORT_STATUSES, "Pick a status."),
  developerNote: z.string().trim().max(1000, "Keep the note under 1,000 characters.").optional(),
});

export const reportListQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  reason: z.enum(REPORT_REASONS).optional(),
});

export const reviewCreateSchema = z.object({
  rating: z.number().int().min(1, "Pick 1 to 5 stars.").max(5, "Pick 1 to 5 stars."),
  comment: z.string().trim().max(500, "Keep the review under 500 characters.").default(""),
});
