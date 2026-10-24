// Browser-side fetch helper. Errors follow { error: { code, message } } from src/server/http.ts.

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

export async function api<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  return request<T>(url, {
    method: init?.method ?? (init?.body === undefined ? "GET" : "POST"),
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

/** multipart/form-data POST (photo uploads). */
export async function apiUpload<T>(url: string, form: FormData): Promise<T> {
  return request<T>(url, { method: "POST", body: form });
}

async function request<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError("NETWORK", "Can't reach the server. Check your connection and try again.", 0);
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (data as { error?: { code?: string; message?: string; field?: string } } | null)?.error;
    throw new ApiError(error?.code ?? "INTERNAL", error?.message ?? "Something went wrong. Please try again.", res.status, error?.field);
  }
  return data as T;
}
