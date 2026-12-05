import { NextResponse } from 'next/server';
import { z } from 'zod';
import { MAX_REQUEST_BYTES } from '@/domain/constants';
import { AppError, toAppError } from '@/domain/errors';
import { globalRateLimiter } from './rate-limit';

function assertRequestPreconditions(request: Request): void {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'local-client';
  globalRateLimiter.assertAllowed(clientIp);

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new AppError({
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Content-Type must be application/json',
      statusCode: 415,
    });
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const bytes = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(bytes) && bytes > MAX_REQUEST_BYTES) {
      throw new AppError({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the 3.5 MB safety limit',
        statusCode: 413,
      });
    }
  }
}

/**
 * Validates HTTP request headers, content-type, payload size, and per-client rate limit,
 * then parses and validates the JSON body with Zod.
 */
export async function parseJsonRequest<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  assertRequestPreconditions(request);

  const rawText = await request.text();
  if (Buffer.byteLength(rawText, 'utf8') > MAX_REQUEST_BYTES) {
    throw new AppError({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds the 3.5 MB safety limit',
      statusCode: 413,
    });
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawText);
  } catch (error) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Request body must be valid JSON',
      statusCode: 400,
      cause: error,
    });
  }

  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    const issueMessage = parsed.error.issues[0]?.message ?? 'Invalid request parameters';
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: issueMessage,
      statusCode: 400,
      cause: parsed.error,
    });
  }

  return parsed.data;
}

/**
 * Converts any thrown error into a consistent JSON NextResponse without leaking stack traces.
 */
export function errorToJsonResponse(error: unknown): NextResponse {
  const appError = toAppError(error);
  const headers: Record<string, string> = {};
  if (appError.retryAfterSec !== undefined) {
    headers['Retry-After'] = String(appError.retryAfterSec);
  }
  return NextResponse.json(
    {
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.retryAfterSec !== undefined ? { retryAfterSec: appError.retryAfterSec } : {}),
      },
    },
    { status: appError.statusCode, headers },
  );
}

/**
 * Standard 405 handler for unsupported HTTP methods on API routes.
 */
export function methodNotAllowedResponse(allowedMethod: string): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: `Only ${allowedMethod} requests are supported on this endpoint`,
      },
    },
    { status: 405, headers: { Allow: allowedMethod } },
  );
}
