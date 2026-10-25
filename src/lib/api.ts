// Browser-side fetch helper. Errors follow { error: { code, message, field? } } from src/server/http.ts.
import { toast } from "sonner";

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    /** The form field the server rejected, when it says (e.g. "pincode"). */
    readonly field?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 800;
/** Worth one more try for a GET: the network blipped, the tunnel hiccuped, or the DB was briefly unreachable. */
const RETRYABLE = new Set([0, 502, 503, 504]);

type Init = { method?: string; body?: unknown; signal?: AbortSignal };

export async function api<T>(url: string, init?: Init): Promise<T> {
  return request<T>(
    url,
    {
      method: init?.method ?? (init?.body === undefined ? "GET" : "POST"),
      headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    },
    init?.signal,
  );
}

/** multipart/form-data POST (photo uploads). */
export async function apiUpload<T>(url: string, form: FormData): Promise<T> {
  return request<T>(url, { method: "POST", body: form });
}

/** The standard error toast: the API's own message, or `fallback` for anything else. */
export function toastApiError(err: unknown, fallback = "Something went wrong. Please try again."): void {
  if (err instanceof DOMException && err.name === "AbortError") return; // the caller cancelled on purpose
  toast.error(err instanceof ApiError ? err.message : fallback);
}

async function request<T>(url: string, init: RequestInit, signal?: AbortSignal): Promise<T> {
  const isGet = (init.method ?? "GET").toUpperCase() === "GET";
  try {
    return await attempt<T>(url, init, signal);
  } catch (err) {
    // One automatic retry, GET only (never repeat a POST that may have gone through).
    if (!isGet || signal?.aborted || !(err instanceof ApiError) || !RETRYABLE.has(err.status)) throw err;
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    return attempt<T>(url, init, signal);
  }
}

async function attempt<T>(url: string, init: RequestInit, outer?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("timeout", "TimeoutError")), TIMEOUT_MS);
  const forward = () => controller.abort(outer?.reason);
  outer?.addEventListener("abort", forward, { once: true });
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (outer?.aborted) throw err; // caller's own abort: let it propagate as AbortError
    if (controller.signal.aborted) {
      throw new ApiError("TIMEOUT", "The server is taking too long to answer. Check your connection and try again.", 0);
    }
    throw new ApiError("NETWORK", "Can't reach the server. Check your connection and try again.", 0);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", forward);
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (data as { error?: { code?: string; message?: string; field?: string } } | null)?.error;
    throw new ApiError(error?.code ?? "INTERNAL", error?.message ?? "Something went wrong. Please try again.", res.status, error?.field);
  }
  return data as T;
}
