// Prisma wraps driver errors differently across versions; search the whole chain for the Postgres signal.

export function errorText(err: unknown, depth = 0): string {
  if (!err || typeof err !== "object" || depth > 3) return String(err ?? "");
  const o = err as { message?: unknown; code?: unknown; meta?: unknown; cause?: unknown };
  let meta = "";
  try {
    meta = o.meta ? JSON.stringify(o.meta) : "";
  } catch {
    meta = "";
  }
  return [o.message, o.code, meta, errorText(o.cause, depth + 1)].filter(Boolean).join(" | ");
}

/** The no_overlapping_active_bookings exclusion constraint fired (SQLSTATE 23P01). */
export const isOverlapError = (err: unknown) => /23P01|no_overlapping_active_bookings/.test(errorText(err));

/**
 * The database couldn't be reached or answered too slowly: Prisma P1001/P1002/P1008/P2024, pg's connect timeout,
 * or a network error (e.g. an IPv6-only host on an IPv4-only network → ENETUNREACH).
 */
export const isDbUnavailable = (err: unknown) =>
  /P1001|P1002|P1008|P2024|timeout exceeded when trying to connect|Connection terminated|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|ECONNREFUSED|ECONNRESET|ENOTFOUND|Can't reach database/i.test(
    errorText(err),
  );

/** A unique constraint on `field` fired (Prisma P2002 / SQLSTATE 23505). */
export function isUniqueViolation(err: unknown, field: string): boolean {
  const text = errorText(err);
  return /P2002|23505/.test(text) && text.includes(field);
}
