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

/** CSRF: a browser POST from another site carries a foreign Origin. Requests without Origin (scripts) are allowed. */
function checkOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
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

export function handle<Ctx = unknown>(fn: (req: NextRequest, ctx: Ctx) => Promise<Response>) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      checkOrigin(req);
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
      log.error("http.unhandled", { path: req.nextUrl.pathname, error: err instanceof Error ? err.message : String(err) });
      return errorJson("INTERNAL", "Something went wrong on our side. Please try again.", 500);
    }
  };
}
