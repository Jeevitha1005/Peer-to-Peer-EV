import type { NextRequest } from "next/server";
import { ZodError } from "zod";
import { isDbUnavailable } from "@/server/db-errors";
import { AppError, type ErrorCode } from "@/server/errors";
import { log } from "@/server/log";

export function json<T>(data: T, init?: ResponseInit) {
  return Response.json(data, init);
}

function errorJson(code: ErrorCode, message: string, status: number, field?: string) {
  return Response.json({ error: { code, message, ...(field ? { field } : {}) } }, { status });
}

export function clientIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || null;
}

/**
 * CSRF for every non-GET: the Origin host must equal x-forwarded-host (tunnel) or Host. Browsers always send Origin on
 * POST/PATCH/DELETE; a request with no Origin is a script (curl, smoke test) and can't ride a victim's cookie, but a
 * browser that says Sec-Fetch-Site: cross-site is refused even without Origin.
 */
function checkOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  if (req.headers.get("sec-fetch-site") === "cross-site") throw new AppError("FORBIDDEN", "This request came from another site.");
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = "";
  }
  if (!host || originHost !== host) throw new AppError("FORBIDDEN", "This request came from another site.");
}

/** Photos are ≤ 5 MB (+ multipart overhead); every JSON body we accept is far below 128 KB. */
const MAX_MULTIPART_BYTES = 6 * 1024 * 1024;
const MAX_JSON_BYTES = 128 * 1024;

function checkSize(req: NextRequest) {
  const length = Number(req.headers.get("content-length") ?? 0);
  const limit = req.headers.get("content-type")?.startsWith("multipart/form-data") ? MAX_MULTIPART_BYTES : MAX_JSON_BYTES;
  if (length > limit) throw new AppError("PAYLOAD_TOO_LARGE", "That request is too large.");
}

/** Last line of an error message: the reason, without a Prisma query dump (which can quote request values). */
const reason = (err: unknown) => (err instanceof Error ? err.message : String(err)).split("\n").filter((l) => l.trim()).at(-1)?.trim() ?? "";

export function handle<Ctx = unknown>(fn: (req: NextRequest, ctx: Ctx) => Promise<Response>) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      checkOrigin(req);
      checkSize(req);
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof AppError) return errorJson(err.code, err.message, err.status, err.field);
      if (err instanceof ZodError) {
        return errorJson("VALIDATION_ERROR", err.issues[0]?.message ?? "Please check the form and try again.", 400);
      }
      if (err instanceof SyntaxError) return errorJson("VALIDATION_ERROR", "The request body must be valid JSON.", 400);
      // Rethrow Next's redirect/notFound signals untouched.
      if (err instanceof Error && "digest" in err) throw err;
      if (isDbUnavailable(err)) {
        log.error("http.db_unavailable", { path: req.nextUrl.pathname });
        return errorJson("SERVICE_UNAVAILABLE", "Can't reach the database right now. Try again in a moment.", 503);
      }
      log.error("http.unhandled", { path: req.nextUrl.pathname, error: reason(err) });
      return errorJson("INTERNAL", "Something went wrong on our side. Please try again.", 500);
    }
  };
}
