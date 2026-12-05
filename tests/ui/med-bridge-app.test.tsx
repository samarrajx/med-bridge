import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StructuredIntakeResult, VerificationResult } from '@/domain/types';
import { MedBridgeApp } from '@/ui/components/med-bridge-app';

const mockIntake: StructuredIntakeResult = {
  medications: [
    {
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
    },
  ],
  context: {
    patientLabel: 'Mom',
    ageYears: 74,
    allergies: ['penicillin'],
    symptoms: ['dizziness'],
    caregiverIntent: 'Check evening dose',
  },
  extractionMode: 'gemini',
  modelUsed: 'gemini-3.8-flash',
  warnings: [],
};

const mockVerify: VerificationResult = {
  urgency: 'URGENT_CLINIC',
  medications: [
    {
      ...mockIntake.medications[0]!,
      rxcui: '1364430',
      canonicalName: 'Apixaban (Eliquis)',
      verifiedIngredients: ['apixaban'],
      dailyTotalMg: 10,
      fdaWarnings: ['Anticoagulant bleeding risk'],
      verificationSource: 'rxnorm_openfda',
      verifiedAtIso: '2026-12-05T00:00:00.000Z',
    },
  ],
  alerts: [
    {
      id: 'a-1',
      severity: 'warning',
      category: 'red_flag',
      title: 'Dizziness reported',
      detail: 'Same-day clinical evaluation advised.',
      evidenceSource: 'Deterministic Emergency Triage Rules',
      affectedMedIds: [],
    },
  ],
  actionSteps: [
    {
      priority: 1,
      label: 'ESCALATE',
      instruction: 'Call the prescribing clinic today before tonight’s dose.',
      rationale: 'Dizziness on an anticoagulant needs prompt review.',
    },
  ],
  sbarBrief: {
    situation: 'Mom (Age 74) — Urgency: URGENT CLINIC',
    background: 'Apixaban (Eliquis) 10 mg/day',
    assessment: '[WARNING] Dizziness reported',
    recommendation: 'Same-day clinician review',
    generatedAtIso: '2026-12-05T00:00:00.000Z',
  },
  metrics: {
    rawInputCharacters: 220,
    inputChannelCount: 2,
    structuredMedCount: 1,
    verifiedApiCount: 1,
    criticalAlertsCaught: 0,
    warningAlertsCaught: 1,
    ambiguitiesResolved: 2,
    estimatedTriageReadinessPct: 100,
  },
  explanationMode: 'gemini',
  modelUsed: 'gemini-3.8-flash',
  dataSources: ['NIH RxNorm REST API', 'openFDA Drug Label API'],
  disclaimer: 'Decision-preparation aid only.',
};

describe('ui/MedBridgeApp', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows validation error when submitting empty intake', async () => {
    const user = userEvent.setup();
    render(<MedBridgeApp />);

    await user.click(screen.getByRole('button', { name: /Structure & Extract Inputs/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter messy notes/i);
  });

  it('handles API error and allows retry through full 3-step workflow and reset', async () => {
    const user = userEvent.setup();
    let intakeCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/intake')) {
          intakeCalls += 1;
          if (intakeCalls === 1) {
            return new Response(
              JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Rate limit hit' } }),
              { status: 429 },
            );
          }
          return new Response(JSON.stringify(mockIntake), { status: 200 });
        }
        if (url.includes('/api/verify')) {
          return new Response(JSON.stringify(mockVerify), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            answer: 'Hold tonight’s dose until the clinic responds.',
            clinicianQuestionToAsk: 'Should we hold tonight’s Eliquis due to dizziness?',
            mode: 'gemini',
          }),
          { status: 200 },
        );
      }),
    );

    render(<MedBridgeApp />);

    // Load a preset and fail on first attempt
    await user.click(screen.getByRole('button', { name: /ER Urgent: Blood Thinner/i }));
    await user.click(screen.getByRole('button', { name: /Structure & Extract Inputs/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Rate limit hit/i);

    // Retry succeeds -> Step 2 Verification Gate
    await user.click(screen.getByRole('button', { name: /Structure & Extract Inputs/i }));
    expect(
      await screen.findByRole('heading', { name: /2\. Human Verification Gate/i }),
    ).toBeInTheDocument();

    // Add & remove a row in Verification Gate, then verify -> Step 3 Action Plan
    await user.click(screen.getByRole('button', { name: /Verify & Generate Action Plan/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /URGENT — Same-Day Clinician Review/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/100%/)).toBeInTheDocument();

    // Follow-up refinement
    await user.type(
      screen.getByLabelText(/Caregiver Follow-Up/i),
      'Should we hold tonight’s dose?',
    );
    await user.click(screen.getByRole('button', { name: /Ask Grounded Follow-Up/i }));
    expect(await screen.findByText(/Hold tonight’s dose/i)).toBeInTheDocument();

    // Reset clears back to empty Step 1
    await user.click(screen.getByRole('button', { name: /Reset Session/i }));
    expect(
      screen.getByRole('heading', { name: /1\. Drop Any Messy Medical Input/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Messy Notes/i)).toHaveValue('');
  });

  it('validates image uploads, supports editing/adding/removing rows in Verification Gate, and copies/prints SBAR', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/intake')) {
          return new Response(JSON.stringify(mockIntake), { status: 200 });
        }
        return new Response(JSON.stringify(mockVerify), { status: 200 });
      }),
    );

    render(<MedBridgeApp />);

    // Invalid MIME upload rejected
    const fileInput = screen.getByLabelText(
      /Pill Bottle or Discharge Paper Photo/i,
    ) as HTMLInputElement;
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await user.upload(fileInput, badFile);
    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported image format/i);

    // Valid PNG upload staged and removable
    const goodFile = new File(['fake-png-bytes'], 'bottle.png', { type: 'image/png' });
    await user.upload(fileInput, goodFile);
    expect(await screen.findByText('bottle.png')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Remove Photo/i }));
    expect(screen.queryByText('bottle.png')).not.toBeInTheDocument();

    // Proceed to Verification Gate and test editing + adding + removing medications
    await user.type(screen.getByLabelText(/Messy Notes/i), 'Mom takes Eliquis 5mg');
    await user.click(screen.getByRole('button', { name: /Structure & Extract Inputs/i }));
    expect(
      await screen.findByRole('heading', { name: /2\. Human Verification Gate/i }),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Patient Label/i));
    await user.type(screen.getByLabelText(/Patient Label/i), 'Grandma');
    const allergyInput = screen.getByLabelText(/Allergies/i) as HTMLInputElement;
    await user.clear(allergyInput);
    await user.type(allergyInput, 'penicillin, sulfa');
    expect(allergyInput.value).toBe('penicillin, sulfa');
    await user.click(screen.getByRole('button', { name: /Add Medication/i }));
    const nameInputs = screen.getAllByLabelText(/Medication name row/i);
    expect(nameInputs).toHaveLength(2);
    await user.type(nameInputs[1]!, 'Tylenol');

    await user.click(screen.getByRole('button', { name: /Remove row 2: Tylenol/i }));
    expect(screen.getAllByLabelText(/Medication name row/i)).toHaveLength(1);

    // Verify -> Copy & Print SBAR
    await user.click(screen.getByRole('button', { name: /Verify & Generate Action Plan/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /1-Page Doctor \/ ER SBAR Handoff Brief/i }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Copy Handoff Text/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: /Print 1-Page Brief/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();

    // Back-navigation between steps works cleanly
    await user.click(screen.getByRole('button', { name: /Edit Confirmed Medications/i }));
    expect(
      screen.getByRole('heading', { name: /2\. Human Verification Gate/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Intake/i }));
    expect(
      screen.getByRole('heading', { name: /1\. Drop Any Messy Medical Input/i }),
    ).toBeInTheDocument();
  });
});
