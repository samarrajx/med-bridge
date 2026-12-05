import path from 'node:path';
import type { NextConfig } from 'next';

const baseSecurityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
];

const apiSecurityHeaders = [
  ...baseSecurityHeaders,
  { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: apiSecurityHeaders,
      },
      {
        source: '/(.*)',
        headers: baseSecurityHeaders,
      },
    ];
  },
};

export default nextConfig;
