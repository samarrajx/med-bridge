import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@/domain/errors';
import { fetchJsonWithRetry, type FetchLike } from '@/server/http-client';

describe('server/http-client', () => {
  it('returns parsed JSON on 200 OK', async () => {
    const mockFetch: FetchLike = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const data = await fetchJsonWithRetry<{ ok: boolean }>('https://example.test/api', {
      fetchFn: mockFetch,
    });
    expect(data).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('retries once on 429 and succeeds on second attempt', async () => {
    let calls = 0;
    const mockFetch: FetchLike = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('rate limited', { status: 429, headers: { 'Retry-After': '10' } });
      }
      return new Response(JSON.stringify({ recovered: true }), { status: 200 });
    });

    const data = await fetchJsonWithRetry<{ recovered: boolean }>('https://example.test/api', {
      fetchFn: mockFetch,
      retries: 1,
    });
    expect(data).toEqual({ recovered: true });
    expect(calls).toBe(2);
  });

  it('throws RATE_LIMITED AppError when 429 persists after retries', async () => {
    const mockFetch: FetchLike = vi.fn(async () => new Response('rate limited', { status: 429 }));

    await expect(
      fetchJsonWithRetry('https://example.test/api', { fetchFn: mockFetch, retries: 0 }),
    ).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      statusCode: 429,
    });
  });

  it('throws UPSTREAM_TIMEOUT on AbortError', async () => {
    const mockFetch: FetchLike = vi.fn(async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    });

    await expect(
      fetchJsonWithRetry('https://example.test/api', { fetchFn: mockFetch, retries: 0 }),
    ).rejects.toMatchObject({
      code: 'UPSTREAM_TIMEOUT',
      statusCode: 504,
    });
  });

  it('throws UPSTREAM_ERROR on generic network exception', async () => {
    const mockFetch: FetchLike = vi.fn(async () => {
      throw new Error('DNS failed');
    });

    await expect(
      fetchJsonWithRetry('https://example.test/api', { fetchFn: mockFetch, retries: 0 }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('does not retry non-retryable 404 responses', async () => {
    const mockFetch: FetchLike = vi.fn(async () => new Response('not found', { status: 404 }));

    await expect(
      fetchJsonWithRetry('https://example.test/api', { fetchFn: mockFetch, retries: 2 }),
    ).rejects.toMatchObject({
      code: 'UPSTREAM_ERROR',
      statusCode: 502,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
