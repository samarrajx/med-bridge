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
});
