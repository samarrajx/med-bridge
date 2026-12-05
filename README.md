# MedBridge — Universal Bridge from Messy Medical History to Verified Life-Saving Actions

**PromptWars Virtual Submission**

## Chosen Vertical

**Healthcare & Medication Safety (Caregiver & ER Intake Bridge)** — helping a stressed family caregiver or patient turn messy, multi-source health inputs (pill bottle photos, handwritten discharge notes, and voice symptom reports) into structured, API-verified, life-saving clinical actions and a 1-page ER SBAR Handoff Brief.

---

## Approach and Logic

MedBridge separates AI language/vision structuring from deterministic safety verification across three clean layers:

1. **Deterministic Domain Core (`src/domain/`):** Pure TypeScript functions with zero network or DOM access. Normalizes dosage units (`mg`, `mcg`, `g`), sums cumulative active ingredients across brand/generic aliases (e.g., catching hidden acetaminophen in Percocet + Tylenol + NyQuil), evaluates red-flag symptoms, checks FDA Boxed Warning interaction pairs, computes Before/After clarity metrics, and formats SBAR briefs.
2. **Authoritative Server Pipeline (`src/server/` & `src/app/api/`):** Validates payloads with Zod, enforces a 3.5 MB request cap and sliding-window rate limiting, caches lookups by SHA-256 hash, queries **NIH RxNorm** (`rxnav.nlm.nih.gov`) and **openFDA Drug Label API** (`api.fda.gov`), and calls Gemini server-side with structured JSON schemas and primary-to-fallback model failover.
3. **Accessible 3-Step Workspace (`src/ui/`):**
   - **Messy Multimodal Intake:** Free-text notes, Web Speech voice dictation, JPEG/PNG/WebP bottle photos, and 3 one-click demo presets.
   - **Human Verification Gate:** Editable medication table so the caregiver confirms or corrects extracted names, doses, and frequencies before safety verification runs.
   - **Verified Action Plan & Printable SBAR Brief:** Urgency banner, Before/After metrics, prioritized `ESCALATE / STOP / VERIFY / SHARE` actions, verified RxCUI table, grounded follow-up Q&A, and a copyable/printable 1-page ER brief.

---

## How the Solution Works (Worked Example)

Consider a caregiver entering this messy note:

> _"Dad (68) has a bad flu. Discharge sheet says Percocet (oxycodone/acetaminophen) 325mg 4 times a day, Tylenol 500mg 4 times a day, and NyQuil 30ml twice today. He seems unusually drowsy."_

1. **Multimodal Structuring (`/api/intake`):** Gemini extracts 3 candidate medications (`Percocet`, `Tylenol`, `NyQuil`), patient age (`68`), and symptom (`unusual drowsiness`) into a strict JSON schema.
2. **Human Verification Gate:** The caregiver confirms the extracted rows and submits to `/api/verify`.
3. **Deterministic Dose & Conflict Math (`computeDailyMg` + `evaluateClinicalTriage`):**
   - `Tylenol` `500 mg × 4/day` = **`2,000 mg/day`** (`acetaminophen`).
   - `Percocet` (`325 mg` acetaminophen component × `4/day`) = **`1,300 mg/day`** (`acetaminophen`).
   - Combined quantified acetaminophen = **`3,300 mg/day`** across **2** quantified products (plus unquantified `NyQuil` `30 mL` liquid). If the caregiver had confirmed `Tylenol 500 mg × 6/day` (`3,000 mg/day`) + `Percocet 325 mg × 4/day` (`1,300 mg/day`), the combined **`4,300 mg/day`** exceeds the **`4,000 mg/day`** FDA adult acetaminophen ceiling and triggers an immediate `EMERGENCY_911` overdose alert.
   - Pairwise interaction engine also flags **`oxycodone` + `doxylamine`** (Percocet + NyQuil) as a critical **CNS & Respiratory Depression Risk**, producing `URGENT_CLINIC` escalation, `STOP` hold instructions, and a complete SBAR brief.
4. **Before/After Impact:** Converts unstructured caregiver notes across multiple inputs into RxNorm/FDA-verified entries with `100%` triage readiness when all strengths and frequencies are confirmed.

---

## Security, Resilience & Accessibility

- **Security & Privacy:** `GEMINI_API_KEY` stays strictly server-side; untrusted caregiver text is wrapped in `<untrusted_*>` delimiters; no database or disk persistence of patient inputs; strict MIME allowlist, `3.5 MB` body cap, `400/405/413/415/429` handling, per-request nonce CSP in `src/proxy.ts` (zero `'unsafe-inline'`), and full security documentation in `SECURITY.md`.
- **Latency, Caching & Resilience:** Bounded SHA-256 TTL cache, shared `fetchJsonWithRetry` with `AbortController` timeouts, stale-request cancellation on the client, and labeled offline deterministic fallbacks if Gemini or external APIs are unavailable.
- **Accessibility Verification:** Skip link, semantic landmarks, `aria-live="polite"` status updates, `role="alert"` errors, programmatic focus movement to results, icon+text urgency indicators, light/dark high-contrast themes, `@media print` 1-page brief, and real-browser Playwright `@axe-core/playwright` (`color-contrast` included) + keyboard-only checks.

---

## Assumptions Made

- Adult maximum daily limits in `src/domain/constants.ts` (e.g., `4,000 mg/day` acetaminophen) follow FDA adult prescribing guidance; pediatric or hepatic-impaired limits are lower and require clinician review.
- MedBridge is a decision-preparation tool, **not** a medical diagnostic device; every output prominently displays a clinical disclaimer.
- NIH RxNorm and openFDA require no API key for standard usage (optional `OPENFDA_API_KEY` raises openFDA throughput from 1,000/day to 120,000/day).

---

## Tech Stack and AI Usage Disclosure

- **Framework & Language:** Next.js 16 (App Router), React 19, TypeScript (`strict`, `noUncheckedIndexedAccess`, zero `any`), Zod 4.
- **GenAI Services:** Google Gemini API via official `@google/genai` server SDK (`gemini-3.8-flash` primary, `gemini-3.5-flash-lite` fallback) for multimodal bottle/note extraction, plain-language action explanation, and grounded follow-up Q&A. **Gemini never originates clinical dosage limits, RxCUIs, or interaction rules** — all safety math and triage levels are deterministic.
- **External Data Sources:** NIH RxNorm REST API (`rxnav.nlm.nih.gov`) and U.S. openFDA Drug Label API (`api.fda.gov`).
- **Testing & Quality Gate:** Vitest (90% line/function/branch/statement floors), `fast-check` domain property tests, Testing Library, Playwright + `@axe-core/playwright` E2E, ESLint, Prettier, GitHub Actions CI.

### Local Setup & Verification

```bash
cp .env.example .env.local
# Add GEMINI_API_KEY in .env.local (optional: app also runs with labeled offline fallback)
npm ci
npm run format:check && npm run lint && npm run typecheck && npm run test:coverage && npm audit --audit-level=high && npm run build && npm run test:e2e
```
