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
});
