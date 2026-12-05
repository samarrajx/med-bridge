import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as healthGet, POST as healthPost } from '@/app/api/health/route';
import { GET as intakeGet, POST as intakePost } from '@/app/api/intake/route';
import { GET as verifyGet, POST as verifyPost } from '@/app/api/verify/route';
import { GET as refineGet, POST as refinePost } from '@/app/api/refine/route';
import { MAX_REQUEST_BYTES } from '@/domain/constants';
import { clearActionCache } from '@/server/action-service';
import { clearDrugVerifierCache } from '@/server/drug-verifier';
import { clearIntakeCache } from '@/server/intake-service';
import { globalRateLimiter } from '@/server/rate-limit';

describe('server/api-routes', () => {
  beforeEach(() => {
    globalRateLimiter.reset();
    clearIntakeCache();
    clearActionCache();
    clearDrugVerifierCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns 200 on GET /api/health and 405 on POST /api/health', async () => {
    const ok = await healthGet();
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { status: string; primaryModel: string };
    expect(body.status).toBe('ok');
    expect(body.primaryModel).toBeTruthy();

    const notAllowed = await healthPost();
    expect(notAllowed.status).toBe(405);
  });

  it('returns 405 for GET on POST-only endpoints', async () => {
    expect((await intakeGet()).status).toBe(405);
    expect((await verifyGet()).status).toBe(405);
    expect((await refineGet()).status).toBe(405);
  });

  it('returns 415 when Content-Type is not application/json', async () => {
    const req = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'Mom took Advil',
    });
    const res = await intakePost(req);
    expect(res.status).toBe(415);
  });

  it('returns 413 when payload exceeds MAX_REQUEST_BYTES', async () => {
    const oversized = JSON.stringify({
      messyText: 'x'.repeat(MAX_REQUEST_BYTES + 100),
    });
    const req = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized,
    });
    const res = await intakePost(req);
    expect(res.status).toBe(413);
  });

  it('returns 400 on invalid JSON or empty intake input', async () => {
    const badJson = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    });
    expect((await intakePost(badJson)).status).toBe(400);

    const emptyIntake = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messyText: '   ', voiceTranscript: '' }),
    });
    expect((await intakePost(emptyIntake)).status).toBe(400);
  });

  it('enforces 415, 413, 400, and 429 across /api/verify and /api/refine', async () => {
    const endpoints = [
      { name: '/api/verify', handler: verifyPost, url: 'http://localhost/api/verify' },
      { name: '/api/refine', handler: refinePost, url: 'http://localhost/api/refine' },
    ];

    for (const ep of endpoints) {
      const badCt = new Request(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain', 'x-real-ip': `ip-ct-${ep.name}` },
        body: '{}',
      });
      expect((await ep.handler(badCt)).status).toBe(415);

      const headerTooLarge = new Request(ep.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(MAX_REQUEST_BYTES + 1),
          'x-real-ip': `ip-size-${ep.name}`,
        },
        body: '{}',
      });
      expect((await ep.handler(headerTooLarge)).status).toBe(413);

      const badZod = new Request(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-real-ip': `ip-zod-${ep.name}` },
        body: JSON.stringify({}),
      });
      expect((await ep.handler(badZod)).status).toBe(400);

      const rlIp = `203.0.113.${ep.name === '/api/verify' ? '11' : '12'}`;
      for (let i = 0; i < 30; i += 1) {
        globalRateLimiter.assertAllowed(rlIp);
      }
      const rateLimited = new Request(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-real-ip': rlIp },
        body: '{}',
      });
      const res429 = await ep.handler(rateLimited);
      expect(res429.status).toBe(429);
      expect(res429.headers.get('Retry-After')).toBeTruthy();
    }
  });

  it('returns 429 when rate limiter is exhausted', async () => {
    for (let i = 0; i < 30; i += 1) {
      globalRateLimiter.assertAllowed('198.51.100.10');
    }
    const req = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '198.51.100.10',
      },
      body: JSON.stringify({ messyText: 'Tylenol 500mg' }),
    });
    const res = await intakePost(req);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBeTruthy();
  });

  it('handles full /api/intake -> /api/verify -> /api/refine flow cleanly offline', async () => {
    const intakeReq = new Request('http://localhost/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messyText: 'Mom took Tylenol 500mg 4 times a day and NyQuil 30ml twice daily.',
      }),
    });
    const intakeRes = await intakePost(intakeReq);
    expect(intakeRes.status).toBe(200);
    const intakeData = (await intakeRes.json()) as {
      medications: unknown[];
      context: unknown;
    };
    expect(intakeData.medications.length).toBeGreaterThanOrEqual(2);

    const verifyReq = new Request('http://localhost/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        medications: intakeData.medications,
        context: intakeData.context,
        rawInputCharacters: 64,
        inputChannelCount: 1,
      }),
    });
    const verifyRes = await verifyPost(verifyReq);
    expect(verifyRes.status).toBe(200);

    const refineReq = new Request('http://localhost/api/refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Should we skip the next Tylenol?',
        urgency: 'URGENT_CLINIC',
        medicationsSummary: ['Tylenol 2000 mg/day'],
        alertsSummary: ['Duplicate Active Ingredient: Acetaminophen'],
        allergies: [],
      }),
    });
    const refineRes = await refinePost(refineReq);
    expect(refineRes.status).toBe(200);
  });
});
