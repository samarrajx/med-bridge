import { describe, expect, it } from 'vitest';
import { evaluateClinicalTriage } from '@/domain/triage';
import type { ExtractedPatientContext, VerifiedMedication } from '@/domain/types';

function makeMed(overrides: Partial<VerifiedMedication>): VerifiedMedication {
  return {
    id: 'med-1',
    rawName: 'Tylenol',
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
  ageYears: 74,
  allergies: [],
  symptoms: [],
  caregiverIntent: 'Check medication safety',
};

describe('domain/triage', () => {
  it('flags EMERGENCY_911 when red-flag bleeding or chest symptoms are reported', () => {
    const result = evaluateClinicalTriage([makeMed({})], {
      ...baseContext,
      symptoms: ['dizzy', 'dark tarry stool'],
    });
    expect(result.urgency).toBe('EMERGENCY_911');
    expect(result.alerts.some((a) => a.category === 'red_flag' && a.severity === 'critical')).toBe(
      true,
    );
    expect(result.actionSteps[0]?.label).toBe('ESCALATE');
  });

  it('catches hidden duplicate active ingredients and cumulative acetaminophen overdose (>4000mg)', () => {
    const tylenol = makeMed({
      id: 'med-1',
      canonicalName: 'Tylenol Extra Strength',
      verifiedIngredients: ['acetaminophen'],
      dailyTotalMg: 2500,
    });
    const percocet = makeMed({
      id: 'med-2',
      canonicalName: 'Percocet',
      verifiedIngredients: ['oxycodone', 'acetaminophen'],
      dailyTotalMg: 1950,
    });

    const result = evaluateClinicalTriage([tylenol, percocet], baseContext);
    expect(result.urgency).toBe('EMERGENCY_911');
    expect(result.alerts.some((a) => a.category === 'overdose')).toBe(true);
    expect(result.alerts.some((a) => a.category === 'duplicate_ingredient')).toBe(true);
  });

  it('catches anticoagulant + NSAID critical interaction and allergy conflicts', () => {
    const eliquis = makeMed({
      id: 'med-1',
      canonicalName: 'Apixaban (Eliquis)',
      verifiedIngredients: ['apixaban'],
      dailyTotalMg: 10,
    });
    const advil = makeMed({
      id: 'med-2',
      canonicalName: 'Ibuprofen (Advil)',
      verifiedIngredients: ['ibuprofen'],
      dailyTotalMg: 1200,
    });

    const result = evaluateClinicalTriage([eliquis, advil], {
      ...baseContext,
      allergies: ['ibuprofen'],
    });
    expect(result.urgency).toBe('URGENT_CLINIC');
    expect(
      result.alerts.some((a) => a.category === 'interaction' && a.severity === 'critical'),
    ).toBe(true);
    expect(result.alerts.some((a) => a.category === 'allergy')).toBe(true);
  });

  it('returns PHARMACIST_REVIEW and VERIFY step when doses are missing and no conflicts exist', () => {
    const metformin = makeMed({
      id: 'med-1',
      canonicalName: 'Metformin',
      verifiedIngredients: ['metformin'],
      dailyTotalMg: null,
    });
    const result = evaluateClinicalTriage([metformin], baseContext);
    expect(result.urgency).toBe('PHARMACIST_REVIEW');
    expect(result.alerts).toHaveLength(0);
    expect(result.actionSteps.some((s) => s.label === 'VERIFY')).toBe(true);
    expect(result.actionSteps.some((s) => s.label === 'SHARE')).toBe(true);
  });

  it('ignores overly short allergy tokens (<3 chars) and flags ACE+spironolactone warning', () => {
    const lisinopril = makeMed({
      id: 'med-1',
      canonicalName: 'Lisinopril',
      verifiedIngredients: ['lisinopril'],
      dailyTotalMg: 20,
    });
    const spironolactone = makeMed({
      id: 'med-2',
      canonicalName: 'Spironolactone',
      verifiedIngredients: ['spironolactone'],
      dailyTotalMg: 25,
    });
    const result = evaluateClinicalTriage([lisinopril, spironolactone], {
      ...baseContext,
      allergies: ['a'],
      symptoms: ['dizzy'],
    });
    expect(result.urgency).toBe('URGENT_CLINIC');
    expect(result.alerts.some((a) => a.category === 'allergy')).toBe(false);
    expect(result.alerts.some((a) => a.id === 'int-ace-kdiuretic')).toBe(true);
  });
});
