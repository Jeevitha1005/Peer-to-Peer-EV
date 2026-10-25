export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  OTP_INVALID: 400,
  OTP_EXPIRED: 400,
  OTP_TOO_MANY_ATTEMPTS: 429,
  OTP_RATE_LIMITED: 429,
  ROLE_MISMATCH: 409,
  PROFILE_INCOMPLETE: 409,
  SLOT_UNAVAILABLE: 409,
  OUTSIDE_OPEN_HOURS: 400,
  PAYMENT_WINDOW_EXPIRED: 409,
  UTR_INVALID_FORMAT: 400,
  UTR_ALREADY_USED: 409,
  INVALID_TRANSITION: 409,
  TOKEN_INVALID: 400,
  DEV_TOOLS_DISABLED: 403,
  LISTING_VALIDATION: 400,
  LISTING_INCOMPLETE: 409,
  LISTING_DB_TIMEOUT: 503,
  PHOTO_TOO_SMALL: 400,
  PHOTO_TOO_LARGE: 413,
  PHOTO_UPLOAD_FAILED: 502,
  STORAGE_UNAVAILABLE: 503,
  REPORT_NOT_ALLOWED: 409,
  ALREADY_REPORTED: 409,
  SERVICE_UNAVAILABLE: 503,
  RATE_LIMITED: 429,
  PAYLOAD_TOO_LARGE: 413,
  INTERNAL: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    /** The form field at fault, so the client can show the message next to it (e.g. "pincode"). */
    readonly field?: string,
  ) {
    super(message);
    this.name = "AppError";
    this.status = ERROR_STATUS[code];
  }
}
