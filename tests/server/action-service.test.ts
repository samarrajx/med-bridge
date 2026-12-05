import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearActionCache,
  refineCaregiverQuestion,
  verifyAndBuildActionPlan,
} from '@/server/action-service';
import { clearDrugVerifierCache } from '@/server/drug-verifier';
import type { GeminiClientAdapter } from '@/server/gemini-client';
import type { FetchLike } from '@/server/http-client';

describe('server/action-service', () => {
  beforeEach(() => {
    clearActionCache();
    clearDrugVerifierCache();
  });

  it('verifies medications, preserves deterministic urgency, and formats Gemini plain-language actions', async () => {
    const mockFetch: FetchLike = vi.fn(async () => new Response('offline', { status: 503 }));
    const mockGemini: GeminiClientAdapter = {
      async generateJson() {
        return JSON.stringify({
          plainLanguageActions: [
            {
              label: 'ESCALATE',
              instruction:
                'Call 911 immediately because black tarry stool with blood thinners can indicate serious bleeding.',
              rationale: 'Verified bleeding sign + Eliquis + Advil combination.',
            },
            {
              label: 'STOP',
              instruction: 'Do NOT give tonight’s Eliquis or any more Advil before ER evaluation.',
              rationale: 'Prevents worsening internal bleeding.',
            },
          ],
        });
      },
    };

    const result = await verifyAndBuildActionPlan(
      {
        medications: [
          {
            id: 'med-1',
            rawName: 'Eliquis',
            normalizedName: 'eliquis',
            activeIngredients: ['apixaban'],
            doseValue: 5,
            doseUnit: 'mg',
            dosesPerDay: 2,
            scheduleNote: '5mg BID',
            confidence: 'high',
            sourceSnippet: 'Eliquis 5mg BID',
          },
          {
            id: 'med-2',
            rawName: 'Advil',
            normalizedName: 'advil',
            activeIngredients: ['ibuprofen'],
            doseValue: 400,
            doseUnit: 'mg',
            dosesPerDay: 3,
            scheduleNote: '400mg TID',
            confidence: 'high',
            sourceSnippet: 'Advil 400mg TID',
          },
        ],
        context: {
          patientLabel: 'Mom',
          ageYears: 74,
          allergies: ['penicillin'],
          symptoms: ['dizziness', 'tarry stool'],
          caregiverIntent: 'Should I give evening dose?',
        },
        rawInputCharacters: 250,
        inputChannelCount: 2,
      },
      { adapter: mockGemini, fetchFn: mockFetch },
    );

    expect(result.urgency).toBe('EMERGENCY_911');
    expect(result.explanationMode).toBe('gemini');
    expect(result.alerts.some((a) => a.category === 'interaction')).toBe(true);
    expect(result.sbarBrief.situation).toContain('EMERGENCY 911');
    expect(result.actionSteps[0]?.instruction).toContain('Call 911 immediately');
  });

  it('refines follow-up caregiver questions with offline safety fallback when Gemini is unavailable', async () => {
    const failingGemini: GeminiClientAdapter = {
      async generateJson() {
        throw new Error('offline');
      },
    };

    const reply = await refineCaregiverQuestion(
      {
        question: 'Can she drink water before we go?',
        urgency: 'EMERGENCY_911',
        medicationsSummary: ['Apixaban (Eliquis) 10 mg/day'],
        alertsSummary: ['Major Bleeding Risk'],
        allergies: ['penicillin'],
      },
      failingGemini,
    );

    expect(reply.mode).toBe('offline_deterministic');
    expect(reply.answer).toContain('do NOT give another dose');
    expect(reply.clinicianQuestionToAsk.length).toBeGreaterThan(10);
  });

  it('uses cached results, handles Gemini refine success, and formats non-emergency offline fallback', async () => {
    const mockFetch: FetchLike = vi.fn(async () => new Response('offline', { status: 503 }));
    const generateJson = vi.fn(async () =>
      JSON.stringify({
        plainLanguageActions: [
          {
            label: 'VERIFY',
            instruction: 'Confirm pill bottle strengths with your pharmacist.',
            rationale: 'Ensures safe dosing schedule.',
          },
        ],
      }),
    );

    const payload = {
      medications: [
        {
          id: 'med-1',
          rawName: 'Metformin',
          normalizedName: 'metformin',
          activeIngredients: ['metformin'],
          doseValue: 500,
          doseUnit: 'mg' as const,
          dosesPerDay: 2,
          scheduleNote: '500mg BID',
          confidence: 'high' as const,
          sourceSnippet: 'Metformin 500mg BID',
        },
      ],
      context: {
        patientLabel: 'Dad',
        ageYears: 62,
        allergies: [],
        symptoms: [],
        caregiverIntent: 'Routine refill check',
      },
      rawInputCharacters: 80,
      inputChannelCount: 1,
    };

    const first = await verifyAndBuildActionPlan(payload, {
      adapter: { generateJson },
      fetchFn: mockFetch,
    });
    const second = await verifyAndBuildActionPlan(payload, {
      adapter: { generateJson },
      fetchFn: mockFetch,
    });
    expect(first.urgency).toBe('PHARMACIST_REVIEW');
    expect(second.explanationMode).toBe('gemini');
    expect(generateJson).toHaveBeenCalledTimes(1);

    const refineSuccess = await refineCaregiverQuestion(
      {
        question: 'Take with food?',
        urgency: 'PHARMACIST_REVIEW',
        medicationsSummary: ['Metformin 1000 mg/day'],
        alertsSummary: [],
        allergies: [],
      },
      {
        async generateJson() {
          return JSON.stringify({
            answer: 'Yes, metformin is commonly taken with meals; confirm on your bottle.',
            clinicianQuestionToAsk: 'Should Dad take metformin with breakfast and dinner?',
          });
        },
      },
    );
    expect(refineSuccess.mode).toBe('gemini');
    expect(refineSuccess.answer).toContain('meals');

    const nonEmergencyFallback = await refineCaregiverQuestion(
      {
        question: 'Can we wait until morning?',
        urgency: 'URGENT_CLINIC',
        medicationsSummary: ['Metformin 1000 mg/day'],
        alertsSummary: [],
        allergies: [],
      },
      {
        async generateJson() {
          throw new Error('offline');
        },
      },
    );
    expect(nonEmergencyFallback.mode).toBe('offline_deterministic');
    expect(nonEmergencyFallback.answer).toContain('Verified alerts on record: None');
  });

  it('collects NIH RxNorm and openFDA dataSources when live drug APIs succeed', async () => {
    const liveDrugFetch: FetchLike = vi.fn(async (input) => {
      const url = String(input);
      if (url.includes('/rxcui.json')) {
        return new Response(JSON.stringify({ idGroup: { rxnormId: ['6809'] } }), { status: 200 });
      }
      if (url.includes('/related.json')) {
        return new Response(
          JSON.stringify({
            relatedGroup: {
              conceptGroup: [{ tty: 'IN', conceptProperties: [{ name: 'metformin' }] }],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              openfda: { brand_name: ['GLUCOPHAGE'], substance_name: ['METFORMIN'] },
              boxed_warning: ['LACTIC ACIDOSIS WARNING'],
            },
          ],
        }),
        { status: 200 },
      );
    });

    const result = await verifyAndBuildActionPlan(
      {
        medications: [
          {
            id: 'med-rx',
            rawName: 'Glucophage',
            normalizedName: 'glucophage',
            activeIngredients: ['metformin'],
            doseValue: 500,
            doseUnit: 'mg',
            dosesPerDay: 2,
            scheduleNote: 'BID',
            confidence: 'high',
            sourceSnippet: 'Glucophage 500mg',
          },
        ],
        context: {
          patientLabel: 'Mom',
          ageYears: 65,
          allergies: [],
          symptoms: [],
          caregiverIntent: 'Verify labels',
        },
        rawInputCharacters: 40,
        inputChannelCount: 1,
      },
      {
        adapter: {
          async generateJson() {
            throw 'string-failure';
          },
        },
        fetchFn: liveDrugFetch,
      },
    );
    expect(result.dataSources).toContain('NIH RxNorm REST API');
    expect(result.dataSources).toContain('openFDA Drug Label API');
  });
});
