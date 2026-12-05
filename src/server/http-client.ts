import { AppError } from '@/domain/errors';
import { SERVER_CONFIG } from './config';

export type FetchLike = typeof fetch;

export interface HttpRequestOptions {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  fetchFn?: FetchLike;
}

/**
 * Shared HTTP GET JSON helper with AbortController timeout, bounded retry on 429/5xx,
 * and typed AppError conversion.
 */
export async function fetchJsonWithRetry<T>(
  url: string,
  options: HttpRequestOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? SERVER_CONFIG.externalApiTimeoutMs;
  const maxRetries = options.retries ?? 1;
  const fetchFn = options.fetchFn ?? fetch;

  let lastError: AppError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchFn(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': SERVER_CONFIG.userAgent,
          ...options.headers,
        },
        signal: controller.signal,
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      const retryable = response.status === 429 || response.status >= 500;
      const retryAfterHeader = response.headers.get('Retry-After');
      const retryAfterSec = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;

      lastError = new AppError({
        code: response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        message: `Upstream service returned HTTP ${response.status}`,
        statusCode: response.status === 429 ? 429 : 502,
        retryAfterSec: Number.isFinite(retryAfterSec) ? retryAfterSec : undefined,
      });

      if (!retryable || attempt === maxRetries) {
        return await Promise.reject(lastError);
      }
      await delayMs(computeBackoffMs(attempt, lastError.retryAfterSec));
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (!isAbortError(error)) {
        throw new AppError({
          code: 'UPSTREAM_ERROR',
          message: 'Upstream network request failed',
          statusCode: 502,
          cause: error,
        });
      }
      lastError = new AppError({
        code: 'UPSTREAM_TIMEOUT',
        message: 'Upstream service request timed out',
        statusCode: 504,
        cause: error,
      });
      if (attempt === maxRetries) {
        throw lastError;
      }
      await delayMs(computeBackoffMs(attempt));
    } finally {
      clearTimeout(timer);
    }
  }

  throw (
    lastError ??
    new AppError({
      code: 'UPSTREAM_ERROR',
      message: 'Upstream request failed after retries',
      statusCode: 502,
    })
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

function computeBackoffMs(attempt: number, retryAfterSec?: number): number {
  if (retryAfterSec !== undefined && retryAfterSec > 0 && retryAfterSec <= 3) {
    return retryAfterSec * 1000;
  }
  return 200 * (attempt + 1);
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
