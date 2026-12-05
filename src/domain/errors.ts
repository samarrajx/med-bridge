export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'METHOD_NOT_ALLOWED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'MODEL_OUTPUT_INVALID'
  | 'INTERNAL_ERROR';

export interface AppErrorOptions {
  code: ErrorCode;
  message: string;
  statusCode: number;
  cause?: unknown;
  retryAfterSec?: number;
}

/**
 * Typed application error shared across domain, server, and API boundaries.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly retryAfterSec?: number;

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.retryAfterSec = options.retryAfterSec;
  }
}

/**
 * Converts an unknown thrown value into a safe AppError instance without leaking stack traces.
 */
export function toAppError(
  error: unknown,
  fallbackMessage = 'Unexpected application error',
): AppError {
  if (error instanceof AppError) {
    return error;
  }
  return new AppError({
    code: 'INTERNAL_ERROR',
    message: fallbackMessage,
    statusCode: 500,
    cause: error,
  });
}
