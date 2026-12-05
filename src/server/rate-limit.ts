import { AppError } from '@/domain/errors';
import { SERVER_CONFIG } from './config';

/**
 * Sliding-window per-client rate limiter with bounded key eviction to protect server memory.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxTrackedClients: number;

  constructor(
    windowMs: number = SERVER_CONFIG.rateLimitWindowMs,
    maxRequests: number = SERVER_CONFIG.rateLimitMaxRequests,
    maxTrackedClients: number = 1_000,
  ) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.maxTrackedClients = maxTrackedClients;
  }

  assertAllowed(clientKey: string, nowMs: number = Date.now()): void {
    const cutoff = nowMs - this.windowMs;
    if (this.hits.size >= this.maxTrackedClients && !this.hits.has(clientKey)) {
      this.pruneExpired(cutoff);
    }

    const recent = (this.hits.get(clientKey) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldestTs = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldestTs + this.windowMs - nowMs) / 1000));
      throw new AppError({
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment and try again.',
        statusCode: 429,
        retryAfterSec,
      });
    }

    recent.push(nowMs);
    this.hits.set(clientKey, recent);
  }

  private pruneExpired(cutoff: number): void {
    for (const [key, timestamps] of this.hits.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, active);
      }
    }
    if (this.hits.size >= this.maxTrackedClients) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== undefined) {
        this.hits.delete(oldestKey);
      }
    }
  }

  reset(): void {
    this.hits.clear();
  }
}

export const globalRateLimiter = new SlidingWindowRateLimiter();
