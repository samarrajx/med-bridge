import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { buildNonceCspHeader, proxy } from '@/proxy';

describe('proxy CSP nonce hardening', () => {
  it('omits unsafe-inline and emits strict script-src/style-src nonces in production', () => {
    const header = buildNonceCspHeader({
      nonce: 'abc123==',
      isDev: false,
      isHttps: true,
    });
    expect(header).not.toContain("'unsafe-inline'");
    expect(header).not.toContain("'unsafe-eval'");
    expect(header).toContain("script-src 'self' 'nonce-abc123==' 'strict-dynamic'");
    expect(header).toContain("style-src 'self' 'nonce-abc123=='");
    expect(header).toContain('upgrade-insecure-requests');
  });

  it('includes unsafe-eval only in dev and omits upgrade-insecure-requests over http', () => {
    const header = buildNonceCspHeader({
      nonce: 'devnonce==',
      isDev: true,
      isHttps: false,
    });
    expect(header).not.toContain("'unsafe-inline'");
    expect(header).toContain("'unsafe-eval'");
    expect(header).not.toContain('upgrade-insecure-requests');
  });

  it('attaches unique per-request nonces to request and response headers', () => {
    const req1 = new NextRequest('https://med-bridge.example.com/', {
      headers: { 'x-forwarded-proto': 'https' },
    });
    const req2 = new NextRequest('https://med-bridge.example.com/', {
      headers: { 'x-forwarded-proto': 'https' },
    });

    const res1 = proxy(req1);
    const res2 = proxy(req2);

    const csp1 = res1.headers.get('Content-Security-Policy') ?? '';
    const csp2 = res2.headers.get('Content-Security-Policy') ?? '';
    expect(csp1).not.toContain("'unsafe-inline'");
    expect(csp1).toContain("'nonce-");
    expect(csp1).not.toBe(csp2);
  });
});
