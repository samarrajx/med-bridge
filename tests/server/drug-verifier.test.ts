import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtractedMedication } from '@/domain/types';
import { clearDrugVerifierCache, verifyMedicationsAgainstApis } from '@/server/drug-verifier';
import type { FetchLike } from '@/server/http-client';

const sampleEliquis: ExtractedMedication = {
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
};

describe('server/drug-verifier', () => {
  beforeEach(() => {
    clearDrugVerifierCache();
  });

  it('resolves RxNorm RxCUI and openFDA boxed warnings and caches repeat calls', async () => {
    const mockFetch: FetchLike = vi.fn(async (input) => {
      const url = String(input);
      if (url.includes('/rxcui.json')) {
        return new Response(JSON.stringify({ idGroup: { rxnormId: ['1364430'] } }), {
          status: 200,
        });
      }
      if (url.includes('/related.json')) {
        return new Response(
          JSON.stringify({
            relatedGroup: {
              conceptGroup: [{ tty: 'IN', conceptProperties: [{ name: 'apixaban' }] }],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              openfda: { brand_name: ['ELIQUIS'], substance_name: ['APIXABAN'] },
              boxed_warning: ['PREMATURE DISCONTINUATION INCREASES THROMBOTIC RISK'],
            },
          ],
        }),
        { status: 200 },
      );
    });

    const first = await verifyMedicationsAgainstApis([sampleEliquis], mockFetch);
    expect(first[0]?.rxcui).toBe('1364430');
    expect(first[0]?.verificationSource).toBe('rxnorm_openfda');
    expect(first[0]?.dailyTotalMg).toBe(10);
    expect(first[0]?.fdaWarnings[0]).toContain('THROMBOTIC RISK');

    const callCountAfterFirst = (mockFetch as ReturnType<typeof vi.fn>).mock.calls.length;
    const second = await verifyMedicationsAgainstApis([sampleEliquis], mockFetch);
    expect(second[0]?.rxcui).toBe('1364430');
    expect((mockFetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callCountAfterFirst);
  });

  it('falls back gracefully to offline FDA-anchored catalog when upstream APIs fail', async () => {
    const failingFetch: FetchLike = vi.fn(
      async () => new Response('upstream down', { status: 503 }),
    );

    const result = await verifyMedicationsAgainstApis([sampleEliquis], failingFetch);
    expect(result[0]?.rxcui).toBeNull();
    expect(result[0]?.verificationSource).toBe('offline_rules');
    expect(result[0]?.canonicalName).toContain('Apixaban');
    expect(result[0]?.fdaWarnings.length).toBeGreaterThan(0);
  });

  it('classifies rxnorm_only, substring catalog match, and unverified drugs accurately', async () => {
    const mockRxOnly: FetchLike = vi.fn(async (input) => {
      const url = String(input);
      if (url.includes('/rxcui.json')) {
        return new Response(JSON.stringify({ idGroup: { rxnormId: ['6809'] } }), { status: 200 });
      }
      if (url.includes('/related.json')) {
        return new Response(JSON.stringify({ relatedGroup: {} }), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });

    const rxOnly = await verifyMedicationsAgainstApis(
      [
        {
          id: 'med-2',
          rawName: 'Custom Herbal Capsule',
          normalizedName: 'custom herbal capsule',
          activeIngredients: [],
          doseValue: null,
          doseUnit: 'unknown',
          dosesPerDay: null,
          scheduleNote: 'daily',
          confidence: 'low',
          sourceSnippet: 'herbal capsule',
        },
      ],
      mockRxOnly,
    );
    expect(rxOnly[0]?.verificationSource).toBe('rxnorm_only');
    expect(rxOnly[0]?.canonicalName).toBe('Custom herbal capsule');

    clearDrugVerifierCache();
    const emptyFetch: FetchLike = vi.fn(async () => new Response('down', { status: 500 }));
    const unknownAndSubstring = await verifyMedicationsAgainstApis(
      [
        {
          id: 'med-3',
          rawName: 'Tylenol Extra',
          normalizedName: 'tylenol extra strength',
          activeIngredients: [],
          doseValue: 500,
          doseUnit: 'mg',
          dosesPerDay: 2,
          scheduleNote: 'BID',
          confidence: 'medium',
          sourceSnippet: 'tylenol extra',
        },
        {
          id: 'med-4',
          rawName: 'mystery tonic',
          normalizedName: '',
          activeIngredients: [],
          doseValue: null,
          doseUnit: 'unknown',
          dosesPerDay: null,
          scheduleNote: '',
          confidence: 'low',
          sourceSnippet: 'mystery',
        },
      ],
      emptyFetch,
    );
    expect(unknownAndSubstring[0]?.verificationSource).toBe('offline_rules');
    expect(unknownAndSubstring[1]?.verificationSource).toBe('unverified');
    expect(unknownAndSubstring[1]?.canonicalName).toBe('Mystery tonic');
  });

  it('handles openFDA generic_name fallback and empty cleanQuery safely', async () => {
    vi.stubEnv('OPENFDA_API_KEY', 'test-fda-key');
    const mockGenericFetch: FetchLike = vi.fn(async (input) => {
      const url = String(input);
      if (url.includes('/rxcui.json')) {
        return new Response(JSON.stringify({ idGroup: { rxnormId: ['197361'] } }), { status: 200 });
      }
      if (url.includes('/related.json')) {
        return new Response(JSON.stringify({ relatedGroup: {} }), { status: 200 });
      }
      expect(url).toContain('api_key=test-fda-key');
      return new Response(
        JSON.stringify({
          results: [
            {
              openfda: { generic_name: ['Amlodipine Besylate'], substance_name: ['AMLODIPINE'] },
              warnings: ['Monitor hypotension'],
            },
          ],
        }),
        { status: 200 },
      );
    });

    const verified = await verifyMedicationsAgainstApis(
      [
        {
          id: 'med-5',
          rawName: 'Norvasc',
          normalizedName: 'norvasc',
          activeIngredients: [],
          doseValue: 5,
          doseUnit: 'mg',
          dosesPerDay: 1,
          scheduleNote: 'daily',
          confidence: 'high',
          sourceSnippet: 'Norvasc 5mg',
        },
        {
          id: 'med-6',
          rawName: '!!!',
          normalizedName: '!!!',
          activeIngredients: [],
          doseValue: null,
          doseUnit: 'unknown',
          dosesPerDay: null,
          scheduleNote: '',
          confidence: 'low',
          sourceSnippet: '!!!',
        },
      ],
      mockGenericFetch,
    );
    expect(verified[0]?.canonicalName).toBe('Amlodipine Besylate');
    expect(verified[0]?.fdaWarnings[0]).toBe('Monitor hypotension');
    expect(verified[1]?.verificationSource).toBe('rxnorm_only');
    vi.unstubAllEnvs();
  });
});
