import { describe, expect, it } from 'vitest';
import { AppError } from '@/domain/errors';
import { SlidingWindowRateLimiter } from '@/server/rate-limit';

describe('server/rate-limit', () => {
  it('allows requests within the sliding window and recovers after window expiry', () => {
    const limiter = new SlidingWindowRateLimiter(1000, 2, 5);
    limiter.assertAllowed('client-a', 100);
    limiter.assertAllowed('client-a', 200);
    expect(() => limiter.assertAllowed('client-a', 300)).toThrowError(AppError);

    // Once earliest hit expires (> 100 + 1000), request succeeds
    limiter.assertAllowed('client-a', 1200);
    limiter.reset();
    limiter.assertAllowed('client-a', 1250);
  });

  it('prunes expired keys and evicts oldest active client when reaching maxTrackedClients', () => {
    const limiter = new SlidingWindowRateLimiter(1000, 2, 2);
    limiter.assertAllowed('old-expired', 100);
    limiter.assertAllowed('still-active', 900);

    // At t=1200, old-expired is pruned so capacity remains for new-client
    limiter.assertAllowed('new-client', 1200);

    // Now still-active and new-client are both active (size = 2); next new key evicts oldest
    limiter.assertAllowed('third-client', 1250);
    expect(() => limiter.assertAllowed('third-client', 1260)).not.toThrow();
  });
});
