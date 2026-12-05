import { describe, expect, it } from 'vitest';
import { buildBeforeAfterMetrics, formatSbarBrief } from '@/domain/metrics';
import type { ExtractedPatientContext, SafetyAlert, VerifiedMedication } from '@/domain/types';

const sampleMed: VerifiedMedication = {
  id: 'med-1',
  rawName: 'Eliquis',
  normalizedName: 'eliquis',
  activeIngredients: ['apixaban'],
  doseValue: 5,
  doseUnit: 'mg',
  dosesPerDay: 2,
  scheduleNote: '5mg twice daily',
  confidence: 'high',
  sourceSnippet: 'Eliquis 5mg BID',
  rxcui: '1364430',
  canonicalName: 'Apixaban (Eliquis)',
  verifiedIngredients: ['apixaban'],
  dailyTotalMg: 10,
  fdaWarnings: [],
  verificationSource: 'rxnorm_openfda',
  verifiedAtIso: '2026-12-05T00:00:00.000Z',
};

const sampleContext: ExtractedPatientContext = {
  patientLabel: 'Mom',
  ageYears: 74,
  allergies: ['penicillin'],
  symptoms: ['dizziness'],
  caregiverIntent: 'Check evening dose safety',
};

describe('domain/metrics', () => {
  it('computes deterministic before/after metrics and readiness percentage', () => {
    const alerts: SafetyAlert[] = [
      {
        id: 'a1',
        severity: 'critical',
        category: 'interaction',
        title: 'Bleeding Risk',
        detail: 'Detail',
        evidenceSource: 'FDA',
        affectedMedIds: ['med-1'],
      },
    ];
    const metrics = buildBeforeAfterMetrics({
      rawInputCharacters: 260,
      inputChannelCount: 2,
      medications: [sampleMed],
      alerts,
    });
    expect(metrics.structuredMedCount).toBe(1);
    expect(metrics.verifiedApiCount).toBe(1);
    expect(metrics.criticalAlertsCaught).toBe(1);
    expect(metrics.estimatedTriageReadinessPct).toBe(100);
  });

  it('returns zero readiness when zero medications are provided', () => {
    const metrics = buildBeforeAfterMetrics({
      rawInputCharacters: 0,
      inputChannelCount: 0,
      medications: [],
      alerts: [],
    });
    expect(metrics.estimatedTriageReadinessPct).toBe(0);
    expect(metrics.inputChannelCount).toBe(1);
  });

  it('formats a complete SBAR brief with RxCUI and urgency recommendation', () => {
    const brief = formatSbarBrief(
      'EMERGENCY_911',
      sampleContext,
      [sampleMed],
      [],
      '2026-12-05T10:00:00.000Z',
    );
    expect(brief.situation).toContain('Mom (Age 74)');
    expect(brief.situation).toContain('EMERGENCY 911');
    expect(brief.background).toContain('Apixaban (Eliquis) [RxCUI 1364430] (10 mg/day)');
    expect(brief.background).toContain('penicillin');
    expect(brief.recommendation).toContain('Immediate emergency evaluation');
  });

  it('formats SBAR defaults for blank patient/meds/symptoms and URGENT_CLINIC/PHARMACIST_REVIEW tiers', () => {
    const urgentBrief = formatSbarBrief(
      'URGENT_CLINIC',
      { patientLabel: '  ', ageYears: null, allergies: [], symptoms: [], caregiverIntent: '' },
      [{ ...sampleMed, rxcui: null, dailyTotalMg: null, scheduleNote: '' }],
      [
        {
          id: 'w1',
          severity: 'warning',
          category: 'duplicate_ingredient',
          title: 'Dup',
          detail: 'Detail',
          evidenceSource: 'Rules',
          affectedMedIds: ['med-1'],
        },
      ],
    );
    expect(urgentBrief.situation).toContain('Patient — Urgency: URGENT CLINIC');
    expect(urgentBrief.background).toContain('dose unverified');
    expect(urgentBrief.background).toContain('Allergies: None reported');
    expect(urgentBrief.assessment).toContain('[WARNING] Dup');
    expect(urgentBrief.recommendation).toContain('Same-day clinician review');

    const pharmBrief = formatSbarBrief(
      'PHARMACIST_REVIEW',
      sampleContext,
      [],
      [],
      '2026-12-05T10:00:00.000Z',
    );
    expect(pharmBrief.background).toContain('No medications confirmed');
    expect(pharmBrief.recommendation).toContain('Review medication list');
  });
});
