# MedBridge Architecture

## Layer Boundaries

1. **`src/domain/` (Pure Deterministic Core)**
   - No `fetch`, `window`, `document`, or `process.env`.
   - `constants.ts`: FDA adult daily mg ceilings, emergency symptom patterns, offline FDA-anchored drug catalog, pairwise interaction rules.
   - `units.ts`: Unit normalization (`mg`, `mcg`, `g`, `ml`), daily mg summation, offline deterministic text parser.
   - `triage.ts`: Evaluates red-flag symptoms, allergy overlaps, duplicate ingredients, cumulative overdose breaches, and pairwise interactions to produce deterministic `urgency`, `alerts`, and `actionSteps`.
   - `metrics.ts`: Computes Before/After triage readiness metrics and formats the 1-page SBAR handoff brief.

2. **`src/server/`, `src/proxy.ts` & `src/app/api/` (Security, Validation, External APIs & Gemini)**
   - `proxy.ts`: Attaches fresh per-request cryptographic nonces for strict CSP (`'strict-dynamic'`, zero `'unsafe-inline'`).
   - `http-client.ts`: Single `fetchJsonWithRetry` helper with `AbortController` timeouts and bounded retry on `429`/`5xx`.
   - `cache.ts` & `rate-limit.ts`: SHA-256 TTL cache and sliding-window IP rate limiter.
   - `gemini-client.ts`: Server-only `@google/genai` wrapper enforcing structured JSON schemas, `<untrusted_*>` delimiters, and `primary -> fallback` model failover.
   - `drug-verifier.ts`: Queries NIH RxNorm + openFDA with offline catalog fallback.
   - `intake-service.ts` & `action-service.ts`: Coordinate Gemini extraction/explanation with deterministic verification and grounded follow-up Q&A.

3. **`src/ui/` (Accessible Presentation)**
   - 3-stage workflow (`IntakePanel` -> `VerificationGate` -> `ActionPlanView` + `SbarHandoffCard`).
   - Cancels stale requests via `AbortController`, supports light/dark themes, keyboard navigation, and `@media print`.
