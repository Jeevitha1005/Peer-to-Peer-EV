import "server-only";
import type { z } from "zod";
import { isDbUnavailable } from "@/server/db-errors";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

// Listing create/update/photo path, one log line per step (no PII, no bodies):
// validate → db_insert | db_update → photo_check → photo_upload → photo_row → publish → list.

export type ListingStep = "validate" | "db_insert" | "db_update" | "photo_check" | "photo_upload" | "photo_row" | "publish" | "list";

/** Last line of an error message: Prisma puts the reason there and the (body-bearing) query dump above it. */
const reason = (err: unknown) =>
  (err instanceof Error ? err.message : String(err)).split("\n").filter((l) => l.trim()).at(-1)?.trim().slice(0, 160) ?? "";

export async function listingStep<T>(step: ListingStep, listingId: string | null, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const out = await fn();
    log.info("listing.create.step", { step, listingId, ms: Date.now() - started });
    return out;
  } catch (err) {
    const mapped =
      err instanceof AppError
        ? err
        : isDbUnavailable(err)
          ? new AppError("LISTING_DB_TIMEOUT", "The database is slow to answer right now. Nothing was lost; please try again in a moment.")
          : null;
    const prismaCode = (err as { code?: unknown } | null)?.code;
    log.error("listing.create.failed", {
      step,
      listingId,
      ms: Date.now() - started,
      code: mapped?.code ?? (typeof prismaCode === "string" ? prismaCode : "INTERNAL"),
      message: mapped ? mapped.message : reason(err),
    });
    throw mapped ?? err;
  }
}

/** Zod → LISTING_VALIDATION with the offending field, so the wizard can open the right step. */
export function parseListingBody<S extends z.ZodType>(schema: S, body: unknown, listingId: string | null): z.output<S> {
  const started = Date.now();
  const result = schema.safeParse(body);
  if (result.success) {
    log.info("listing.create.step", { step: "validate", listingId, ms: Date.now() - started });
    return result.data;
  }
  const issue = result.error.issues[0];
  const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
  log.error("listing.create.failed", { step: "validate", listingId, code: "LISTING_VALIDATION", message: field ? `invalid ${field}` : "invalid body" });
  throw new AppError("LISTING_VALIDATION", issue?.message ?? "Please check the listing details.", field);
}
