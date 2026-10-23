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
  INTERNAL: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
    this.status = ERROR_STATUS[code];
  }
}
