import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MedBridgeApp } from '@/ui/components/med-bridge-app';
import { VerificationGate } from '@/ui/components/verification-gate';
import { ActionPlanView } from '@/ui/components/action-plan-view';
import type {
  ExtractedMedication,
  ExtractedPatientContext,
  VerificationResult,
} from '@/domain/types';

const sampleMed: ExtractedMedication = {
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
};

const sampleContext: ExtractedPatientContext = {
  patientLabel: 'Mom',
  ageYears: 74,
  allergies: ['penicillin'],
  symptoms: ['dizziness'],
  caregiverIntent: 'Check medication safety',
};

const sampleResult: VerificationResult = {
  urgency: 'PHARMACIST_REVIEW',
  medications: [
    {
      ...sampleMed,
      rxcui: '1364430',
      canonicalName: 'Apixaban (Eliquis)',
      verifiedIngredients: ['apixaban'],
      dailyTotalMg: 10,
      fdaWarnings: ['Monitor bleeding signs'],
      verificationSource: 'rxnorm_openfda',
      verifiedAtIso: '2026-12-05T00:00:00.000Z',
    },
  ],
  alerts: [],
  actionSteps: [
    {
      priority: 1,
      label: 'SHARE',
      instruction: 'Share SBAR brief with pharmacist.',
      rationale: 'Ensures accurate medication list.',
    },
  ],
  sbarBrief: {
    situation: 'Mom (Age 74) — PHARMACIST REVIEW',
    background: 'Apixaban (Eliquis) 10 mg/day',
    assessment: 'No critical conflicts',
    recommendation: 'Confirm bottle strengths',
    generatedAtIso: '2026-12-05T00:00:00.000Z',
  },
  metrics: {
    rawInputCharacters: 120,
    inputChannelCount: 1,
    structuredMedCount: 1,
    verifiedApiCount: 1,
    criticalAlertsCaught: 0,
    warningAlertsCaught: 0,
    ambiguitiesResolved: 2,
    estimatedTriageReadinessPct: 100,
  },
  explanationMode: 'offline_deterministic',
  modelUsed: 'deterministic-safety-engine',
  dataSources: ['NIH RxNorm REST API'],
  disclaimer: 'Decision-preparation aid only.',
};

async function runAxeNoColorContrast(container: HTMLElement) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  return axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
    },
  });
}

describe('ui/accessibility (axe-core)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has zero axe accessibility violations on Intake view in light and dark themes', async () => {
    const user = userEvent.setup();
    const { container } = render(<MedBridgeApp />);

    const lightAudit = await runAxeNoColorContrast(container);
    expect(lightAudit.violations).toEqual([]);

    await user.click(screen.getByRole('button', { name: /Switch to dark theme/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const darkAudit = await runAxeNoColorContrast(container);
    expect(darkAudit.violations).toEqual([]);
  });

  it('has zero axe accessibility violations on Verification Gate view', async () => {
    const { container } = render(
      <main>
        <VerificationGate
          medications={[sampleMed]}
          context={sampleContext}
          extractionMode="gemini"
          modelUsed="gemini-3.8-flash"
          warnings={[]}
          loading={false}
          onMedicationsChange={() => {}}
          onContextChange={() => {}}
          onBack={() => {}}
          onVerify={() => {}}
        />
      </main>,
    );
    const audit = await runAxeNoColorContrast(container);
    expect(audit.violations).toEqual([]);
  });

  it('has zero axe accessibility violations on Action Plan view and moves focus to heading', async () => {
    const { container } = render(
      <main>
        <ActionPlanView result={sampleResult} context={sampleContext} onBackToVerify={() => {}} />
      </main>,
    );
    const heading = screen.getByRole('heading', { name: /PHARMACIST REVIEW/i });
    expect(document.activeElement).toBe(heading);

    const audit = await runAxeNoColorContrast(container);
    expect(audit.violations).toEqual([]);
  });
});
