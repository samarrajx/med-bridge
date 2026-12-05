import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateClinicalTriage } from '@/domain/triage';
import { computeDailyMg } from '@/domain/units';
import type { ExtractedPatientContext, VerifiedMedication } from '@/domain/types';

function makeVerified(
  id: string,
  canonicalName: string,
  verifiedIngredients: string[],
  doseValue: number,
  dosesPerDay: number,
): VerifiedMedication {
  return {
    id,
    rawName: canonicalName,
    normalizedName: canonicalName.toLowerCase(),
    activeIngredients: verifiedIngredients,
    doseValue,
    doseUnit: 'mg',
    dosesPerDay,
    scheduleNote: `${doseValue}mg x ${dosesPerDay}/day`,
    confidence: 'high',
    sourceSnippet: canonicalName,
    rxcui: null,
    canonicalName,
    verifiedIngredients,
    dailyTotalMg: computeDailyMg(doseValue, 'mg', dosesPerDay),
    fdaWarnings: [],
    verificationSource: 'offline_rules',
    verifiedAtIso: '2026-12-05T00:00:00.000Z',
  };
}

describe('docs/doc-drift', () => {
  it('verifies README worked example calculations and numbers match deterministic domain logic', () => {
    const readmePath = path.resolve(process.cwd(), 'README.md');
    const readme = readFileSync(readmePath, 'utf8');

    const tylenolDaily = computeDailyMg(500, 'mg', 4);
    const percocetDaily = computeDailyMg(325, 'mg', 4);
    expect(tylenolDaily).toBe(2000);
    expect(percocetDaily).toBe(1300);
    expect((tylenolDaily ?? 0) + (percocetDaily ?? 0)).toBe(3300);

    expect(readme).toContain('2,000 mg/day');
    expect(readme).toContain('1,300 mg/day');
    expect(readme).toContain('3,300 mg/day');

    // Verify the overdose escalation scenario quoted in README (500mg x 6 + 325mg x 4 = 4,300 mg/day > 4,000 mg/day)
    const context: ExtractedPatientContext = {
      patientLabel: 'Dad',
      ageYears: 68,
      allergies: [],
      symptoms: ['unusual drowsiness'],
      caregiverIntent: 'Check flu medication overlap',
    };
    const tylenolOver = makeVerified('m1', 'Acetaminophen (Tylenol)', ['acetaminophen'], 500, 6);
    const percocet = makeVerified(
      'm2',
      'Oxycodone / Acetaminophen (Percocet)',
      ['oxycodone', 'acetaminophen'],
      325,
      4,
    );
    const nyquil = makeVerified(
      'm3',
      'NyQuil Cold & Flu',
      ['acetaminophen', 'dextromethorphan', 'doxylamine'],
      650,
      2,
    );

    expect((tylenolOver.dailyTotalMg ?? 0) + (percocet.dailyTotalMg ?? 0)).toBe(4300);
    expect(readme).toContain('4,300 mg/day');
    expect(readme).toContain('4,000 mg/day');

    const triage = evaluateClinicalTriage([tylenolOver, percocet, nyquil], context);
    expect(triage.urgency).toBe('EMERGENCY_911');
    expect(triage.alerts.some((a) => a.category === 'overdose')).toBe(true);
    expect(triage.alerts.some((a) => a.category === 'interaction')).toBe(true);
  });
});
