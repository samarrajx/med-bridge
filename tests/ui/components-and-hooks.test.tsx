import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ExtractedMedication,
  ExtractedPatientContext,
  VerificationResult,
} from '@/domain/types';
import { ActionPlanView } from '@/ui/components/action-plan-view';
import { FollowUpSection } from '@/ui/components/follow-up-section';
import { IntakeVoiceAndPhoto } from '@/ui/components/intake-multimodal-inputs';
import { MedicationRowEditor } from '@/ui/components/medication-row-editor';
import { PatientContextFields } from '@/ui/components/patient-context-fields';
import { SbarHandoffCard } from '@/ui/components/sbar-handoff-card';
import { VerificationGate } from '@/ui/components/verification-gate';
import { useSpeechInput } from '@/ui/hooks/use-speech-input';

const baseMed: ExtractedMedication = {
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

const baseContext: ExtractedPatientContext = {
  patientLabel: 'Mom',
  ageYears: 74,
  allergies: ['penicillin'],
  symptoms: ['dizziness'],
  caregiverIntent: 'Check safety',
};

const emergencyResult: VerificationResult = {
  urgency: 'EMERGENCY_911',
  medications: [
    {
      ...baseMed,
      rxcui: null,
      canonicalName: 'Apixaban',
      verifiedIngredients: ['apixaban'],
      dailyTotalMg: null,
      fdaWarnings: [],
      verificationSource: 'offline_rules',
      verifiedAtIso: '2026-12-05T00:00:00.000Z',
    },
  ],
  alerts: [
    {
      id: 'a-crit',
      severity: 'critical',
      category: 'red_flag',
      title: 'Critical Bleeding Risk',
      detail: 'Seek emergency care.',
      evidenceSource: 'Rules',
      affectedMedIds: ['med-1'],
    },
    {
      id: 'a-warn',
      severity: 'warning',
      category: 'duplicate_ingredient',
      title: 'Duplicate Ingredient',
      detail: 'Overlapping source.',
      evidenceSource: 'Rules',
      affectedMedIds: ['med-1'],
    },
  ],
  actionSteps: [
    { priority: 1, label: 'ESCALATE', instruction: 'Call 911', rationale: 'Immediate safety' },
  ],
  sbarBrief: {
    situation: 'Mom (Age 74) — EMERGENCY 911',
    background: 'Apixaban',
    assessment: 'Critical Bleeding Risk',
    recommendation: 'Call 911',
    generatedAtIso: '2026-12-05T00:00:00.000Z',
  },
  metrics: {
    rawInputCharacters: 120,
    inputChannelCount: 1,
    structuredMedCount: 1,
    verifiedApiCount: 0,
    criticalAlertsCaught: 1,
    warningAlertsCaught: 1,
    ambiguitiesResolved: 0,
    estimatedTriageReadinessPct: 30,
  },
  explanationMode: 'gemini',
  modelUsed: 'gemini-3.8-flash',
  dataSources: ['Deterministic Clinical Rule Engine'],
  disclaimer: 'Decision-preparation aid only.',
};

function ContextHarness() {
  const [ctx, setCtx] = useState<ExtractedPatientContext>(baseContext);
  return (
    <>
      <PatientContextFields context={ctx} loading={false} onChange={setCtx} />
      <output data-testid="ctx-out">{JSON.stringify(ctx)}</output>
    </>
  );
}

function MedRowHarness() {
  const [med, setMed] = useState<ExtractedMedication>(baseMed);
  return (
    <table>
      <tbody>
        <MedicationRowEditor
          med={med}
          index={0}
          loading={false}
          onUpdate={(patch) => setMed((prev) => ({ ...prev, ...patch }))}
          onRemove={() => {}}
        />
      </tbody>
    </table>
  );
}

function SpeechHarness() {
  const [lines, setLines] = useState<string[]>([]);
  const { supported, listening, toggleListening } = useSpeechInput((text) =>
    setLines((prev) => [...prev, text]),
  );
  return (
    <div>
      <span>{supported ? 'speech-yes' : 'speech-no'}</span>
      <span>{listening ? 'listening-on' : 'listening-off'}</span>
      <button type="button" onClick={toggleListening}>
        Toggle Speech
      </button>
      <output>{lines.join('|')}</output>
    </div>
  );
}

describe('ui/components & hooks edge coverage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  it('edits patient context age/symptoms and medication dose/unit/frequency including blank clear', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <ContextHarness />
        <MedRowHarness />
      </div>,
    );

    const ageInput = screen.getByLabelText(/Age \(Years\)/i);
    await user.clear(ageInput);
    expect(screen.getByTestId('ctx-out')).toHaveTextContent('"ageYears":null');
    await user.type(ageInput, '81');
    expect(screen.getByTestId('ctx-out')).toHaveTextContent('"ageYears":81');

    const symptomsInput = screen.getByLabelText(/Symptoms \(comma-separated\)/i);
    await user.clear(symptomsInput);
    await user.type(symptomsInput, 'chest pain, nausea');
    expect(screen.getByTestId('ctx-out')).toHaveTextContent('"symptoms":["chest pain","nausea"]');

    const doseInput = screen.getByLabelText(/Dose amount row 1/i);
    await user.clear(doseInput);
    await user.type(doseInput, '10');
    expect(doseInput).toHaveValue(10);

    const freqInput = screen.getByLabelText(/Doses per day row 1/i);
    await user.clear(freqInput);
    await user.type(freqInput, '3');
    expect(freqInput).toHaveValue(3);

    await user.selectOptions(screen.getByLabelText(/Dose unit row 1/i), 'mcg');
    expect(screen.getByLabelText(/Dose unit row 1/i)).toHaveValue('mcg');
  });

  it('renders emergency ActionPlanView, offline VerificationGate notes, FollowUp validation/error, and clipboard failure', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { message: 'Server busy' } }), { status: 503 }),
      ),
    );
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
      configurable: true,
    });

    const onBack = vi.fn();
    const onBackToVerify = vi.fn();

    render(
      <div>
        <VerificationGate
          medications={[baseMed]}
          context={baseContext}
          extractionMode="offline_deterministic"
          modelUsed="offline"
          warnings={['Could not read bottle OCR']}
          loading={false}
          onMedicationsChange={() => {}}
          onContextChange={() => {}}
          onBack={onBack}
          onVerify={() => {}}
        />
        <ActionPlanView
          result={emergencyResult}
          context={baseContext}
          onBackToVerify={onBackToVerify}
        />
        <SbarHandoffCard brief={emergencyResult.sbarBrief} />
        <FollowUpSection result={emergencyResult} context={baseContext} />
      </div>,
    );

    expect(screen.getByText(/Offline Deterministic Parser/i)).toBeInTheDocument();
    expect(screen.getByText(/Could not read bottle OCR/i)).toBeInTheDocument();
    expect(screen.getByText(/No boxed warning returned/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Intake/i }));
    await user.click(screen.getByRole('button', { name: /Edit Confirmed Medications/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onBackToVerify).toHaveBeenCalledTimes(1);

    await user.click(screen.getAllByRole('button', { name: /Copy Handoff Text/i })[0]!);
    expect(await screen.findByText(/Clipboard unavailable/i)).toBeInTheDocument();

    // Short follow-up triggers validation error
    await user.type(screen.getAllByLabelText(/Caregiver Follow-Up/i)[0]!, 'hi');
    await user.click(screen.getAllByRole('button', { name: /Ask Grounded Follow-Up/i })[0]!);
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 3 characters/i);

    // API failure shows alert
    await user.type(screen.getAllByLabelText(/Caregiver Follow-Up/i)[0]!, ' is tonight okay?');
    await user.click(screen.getAllByRole('button', { name: /Ask Grounded Follow-Up/i })[0]!);
    expect(await screen.findByText(/Server busy/i)).toBeInTheDocument();
  });

  it('rejects >2.4 MB photos and drives Web Speech recognition lifecycle cleanly', async () => {
    const user = userEvent.setup();
    const instances: Array<{
      onresult: ((e: unknown) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }> = [];

    let shouldThrowOnStart = false;
    class FakeSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = '';
      onresult: ((e: unknown) => void) | null = null;
      onerror: (() => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => {
        if (shouldThrowOnStart) throw new Error('mic blocked');
      });
      stop = vi.fn();
      constructor() {
        instances.push(this);
      }
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeSpeechRecognition;

    const onLocalError = vi.fn();
    const onVoiceChange = vi.fn();
    render(
      <div>
        <IntakeVoiceAndPhoto
          voiceTranscript="Initial note"
          stagedImage={null}
          loading={false}
          onVoiceTranscriptChange={onVoiceChange}
          onImageChange={() => {}}
          onLocalError={onLocalError}
        />
        <SpeechHarness />
      </div>,
    );

    const hugeFile = new File([new Uint8Array(2_400_005)], 'huge.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText(/Pill Bottle or Discharge Paper Photo/i), hugeFile);
    expect(onLocalError).toHaveBeenCalledWith(expect.stringContaining('2.4 MB'));

    await user.type(screen.getAllByLabelText(/Voice Symptom Note/i)[0]!, ' extra');
    expect(onVoiceChange).toHaveBeenCalled();

    // Dictate Voice button appears when SpeechRecognition exists
    expect(screen.getByText('speech-yes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Toggle Speech/i }));
    expect(screen.getByText('listening-on')).toBeInTheDocument();

    act(() => {
      instances[0]?.onresult?.({
        resultIndex: 0,
        results: [[{ transcript: 'feels dizzy' }]],
      });
    });
    expect(screen.getByText('feels dizzy')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Toggle Speech/i }));
    expect(screen.getByText('listening-off')).toBeInTheDocument();
    expect(instances[0]?.stop).toHaveBeenCalled();

    // Re-open speech and exercise Dictate Voice button + onerror / throwing start()
    await user.click(screen.getByRole('button', { name: /Dictate Voice/i }));
    expect(instances.length).toBeGreaterThanOrEqual(2);
    act(() => {
      instances[1]?.onresult?.({
        resultIndex: 0,
        results: [[{ transcript: 'blurred vision' }]],
      });
      instances[1]?.onerror?.();
    });
    expect(onVoiceChange).toHaveBeenCalledWith('Initial note blurred vision');

    shouldThrowOnStart = true;
    await user.click(screen.getByRole('button', { name: /Toggle Speech/i }));
    expect(screen.getByText('listening-off')).toBeInTheDocument();

    // Clipboard missing entirely -> Clipboard unavailable alert status
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    render(<SbarHandoffCard brief={emergencyResult.sbarBrief} />);
    await user.click(screen.getByRole('button', { name: /Copy Handoff Text/i }));
    expect(await screen.findByText(/Clipboard unavailable/i)).toBeInTheDocument();
  });
});
