# Security Policy

MedBridge treats unstructured caregiver inputs, prescription bottle images, and external clinical API responses as untrusted boundaries.

## Defense-in-Depth Architecture

- **Server-Only Secrets:** `GEMINI_API_KEY` is read exclusively inside `src/server/config.ts` on Node.js serverless routes (`/api/*`) and never exposed via `NEXT_PUBLIC_*` variables or client bundles.
- **Strict Nonce CSP (Zero `'unsafe-inline'`):** `src/proxy.ts` generates a fresh cryptographic `nonce` per page request (`script-src 'self' 'nonce-<id>' 'strict-dynamic'; style-src 'self' 'nonce-<id>'`) with dynamic SSR in `src/app/layout.tsx`, and zero React inline `style={{...}}` attributes in components. API routes enforce `default-src 'none'; frame-ancestors 'none'`.
- **Additional Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`, and `X-Powered-By` disabled.
- **Strict HTTP Input Validation:**
  - Enforces `Content-Type: application/json` (`415 Unsupported Media Type`).
  - Caps request bodies at `3.5 MB` (`413 Payload Too Large`), enforced both on headers and actual decoded UTF-8 byte length.
  - Validates payloads with strict Zod schemas (`400 Bad Request`), including base64 format verification and MIME allowlist (`image/jpeg`, `image/png`, `image/webp`).
- **Rate Limiting:** Sliding-window per-client limiter (`429 Too Many Requests` + `Retry-After`) in `src/server/rate-limit.ts` with bounded key eviction (`maxTrackedClients`).
- **Prompt Injection Mitigation:** Unstructured text and voice transcripts are delimited inside sanitized `<untrusted_*>` XML blocks (`wrapUntrustedInput`), and deterministic safety triage (`src/domain/triage.ts`) runs after human confirmation rather than letting LLM output dictate clinical severity.
- **Zero Persistence:** Patient notes, medication lists, and bottle photos stay strictly in request memory and short-lived server caches without database, filesystem, or third-party analytics storage.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |

## Reporting a Vulnerability

Do not open a public GitHub issue with sensitive exploit details or private clinical data. Instead, use GitHub Private Security Advisories on the repository to report vulnerabilities responsibly.
