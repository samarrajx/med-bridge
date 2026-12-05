import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '@/server/cache';

describe('server/cache', () => {
  it('expires entries after TTL and evicts oldest entry at max capacity', () => {
    vi.useFakeTimers();
    const cache = new TtlCache<string>(1000, 2);

    cache.set('k1', 'v1');
    cache.set('k2', 'v2');
    expect(cache.get('k1')).toBe('v1');

    // Adding k3 should evict oldest entry k1
    cache.set('k3', 'v3');
    expect(cache.get('k1')).toBeNull();
    expect(cache.get('k2')).toBe('v2');
    expect(cache.get('k3')).toBe('v3');

    // Advance past TTL -> entries expire
    vi.advanceTimersByTime(1500);
    expect(cache.get('k2')).toBeNull();
    expect(cache.get('k3')).toBeNull();

    vi.useRealTimers();
  });
});
