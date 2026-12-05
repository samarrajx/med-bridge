import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildBeforeAfterMetrics } from '@/domain/metrics';
import { evaluateClinicalTriage } from '@/domain/triage';
import type { DoseUnit, ExtractedPatientContext, VerifiedMedication } from '@/domain/types';
import { computeDailyMg, convertToMg, normalizeDrugKey } from '@/domain/units';

const ALL_UNITS: DoseUnit[] = ['mg', 'mcg', 'g', 'ml', 'unknown'];

function makeVerifiedMed(overrides: Partial<VerifiedMedication> = {}): VerifiedMedication {
  return {
    id: 'med-1',
    rawName: 'Acetaminophen',
    normalizedName: 'acetaminophen',
    activeIngredients: ['acetaminophen'],
    doseValue: 500,
    doseUnit: 'mg',
    dosesPerDay: 2,
    scheduleNote: 'twice daily',
    confidence: 'high',
    sourceSnippet: 'Tylenol 500mg BID',
    rxcui: '161',
    canonicalName: 'Acetaminophen',
    verifiedIngredients: ['acetaminophen'],
    dailyTotalMg: 1000,
    fdaWarnings: [],
    verificationSource: 'rxnorm_openfda',
    verifiedAtIso: '2026-12-05T00:00:00.000Z',
    ...overrides,
  };
}

const baseContext: ExtractedPatientContext = {
  patientLabel: 'Mom',
  ageYears: 70,
  allergies: [],
  symptoms: [],
  caregiverIntent: 'Check medication safety',
};

describe('domain/properties (fast-check invariants)', () => {
  it('never outputs NaN or Infinity and preserves null bounds in unit conversions (200+ runs)', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.double({ min: -1e6, max: 1e6, noNaN: false }),
          fc.constant(null),
          fc.constant(Number.NaN),
        ),
        fc.constantFrom(...ALL_UNITS),
        fc.oneof(fc.double({ min: -50, max: 50, noNaN: false }), fc.constant(null)),
        (doseValue, unit, dosesPerDay) => {
          const singleMg = convertToMg(doseValue, unit);
          const dailyMg = computeDailyMg(doseValue, unit, dosesPerDay);

          for (const out of [singleMg, dailyMg]) {
            if (out !== null) {
              expect(Number.isFinite(out)).toBe(true);
              expect(Number.isNaN(out)).toBe(false);
              expect(out).toBeGreaterThanOrEqual(0);
            }
          }

          if (
            doseValue === null ||
            !Number.isFinite(doseValue) ||
            doseValue <= 0 ||
            unit === 'ml' ||
            unit === 'unknown'
          ) {
            expect(singleMg).toBeNull();
            expect(dailyMg).toBeNull();
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it('guarantees idempotent drug key normalization across arbitrary strings (200+ runs)', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 100 }), (raw) => {
        const once = normalizeDrugKey(raw);
        const twice = normalizeDrugKey(once);
        expect(twice).toBe(once);
        expect(once).toBe(once.toLowerCase());
        expect(once).not.toMatch(/[()]/);
      }),
      { numRuns: 200 },
    );
  });

  it('maintains triage invariants, monotonic 911 escalation, and readiness bounds [0, 100] (200+ runs)', () => {
    const medArbitrary = fc.record({
      id: fc.string({ minLength: 1, maxLength: 12 }),
      canonicalName: fc.constantFrom('Acetaminophen', 'Ibuprofen', 'Apixaban', 'Metformin'),
      verifiedIngredients: fc.array(
        fc.constantFrom('acetaminophen', 'ibuprofen', 'apixaban', 'metformin', ''),
        { minLength: 0, maxLength: 3 },
      ),
      dailyTotalMg: fc.oneof(fc.constant(null), fc.integer({ min: 1, max: 8000 })),
      verificationSource: fc.constantFrom(
        'rxnorm_openfda' as const,
        'rxnorm_only' as const,
        'offline_rules' as const,
        'unverified' as const,
      ),
    });

    fc.assert(
      fc.property(
        fc.array(medArbitrary, { minLength: 0, maxLength: 6 }),
        fc.integer({ min: -20, max: 5000 }),
        fc.integer({ min: -5, max: 5 }),
        fc.constantFrom('black stool', 'chest pain', 'difficulty breathing'),
        (medSpecs, rawChars, channels, redFlagSymptom) => {
          const meds = medSpecs.map((spec, idx) =>
            makeVerifiedMed({
              id: `${spec.id}-${idx}`,
              canonicalName: spec.canonicalName,
              verifiedIngredients: spec.verifiedIngredients,
              dailyTotalMg: spec.dailyTotalMg,
              verificationSource: spec.verificationSource,
            }),
          );

          const evaluation = evaluateClinicalTriage(meds, baseContext);
          expect(evaluation.actionSteps.length).toBeGreaterThanOrEqual(1);
          for (let i = 1; i < evaluation.actionSteps.length; i += 1) {
            expect(evaluation.actionSteps[i]!.priority).toBeGreaterThanOrEqual(
              evaluation.actionSteps[i - 1]!.priority,
            );
          }

          let seenWarning = false;
          for (const alert of evaluation.alerts) {
            if (alert.severity === 'warning') seenWarning = true;
            if (alert.severity === 'critical') expect(seenWarning).toBe(false);
          }

          const escalated = evaluateClinicalTriage(meds, {
            ...baseContext,
            symptoms: [redFlagSymptom],
          });
          expect(escalated.urgency).toBe('EMERGENCY_911');

          const metrics = buildBeforeAfterMetrics({
            rawInputCharacters: rawChars,
            inputChannelCount: channels,
            medications: meds,
            alerts: evaluation.alerts,
          });
          expect(metrics.rawInputCharacters).toBeGreaterThanOrEqual(0);
          expect(metrics.inputChannelCount).toBeGreaterThanOrEqual(1);
          expect(Number.isInteger(metrics.estimatedTriageReadinessPct)).toBe(true);
          expect(metrics.estimatedTriageReadinessPct).toBeGreaterThanOrEqual(0);
          expect(metrics.estimatedTriageReadinessPct).toBeLessThanOrEqual(100);
        },
      ),
      { numRuns: 200 },
    );
  });
});
