'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  ExtractedMedication,
  ExtractedPatientContext,
  StructuredIntakeResult,
  VerificationResult,
} from '@/domain/types';
import { submitIntakeRequest, submitVerifyRequest } from '@/ui/api-client';
import type { WorkflowStep } from '@/ui/components/header-bar';
import type { StagedImage } from '@/ui/components/intake-panel';

interface WorkflowState {
  theme: 'light' | 'dark';
  step: WorkflowStep;
  messyText: string;
  voiceTranscript: string;
  stagedImage: StagedImage | null;
  intakeResult: StructuredIntakeResult | null;
  medications: ExtractedMedication[];
  context: ExtractedPatientContext;
  verificationResult: VerificationResult | null;
  loading: boolean;
  statusMessage: string;
  errorMessage: string;
}

const INITIAL_STATE: WorkflowState = {
  theme: 'light',
  step: 'intake',
  messyText: '',
  voiceTranscript: '',
  stagedImage: null,
  intakeResult: null,
  medications: [],
  context: {
    patientLabel: 'Patient',
    ageYears: null,
    allergies: [],
    symptoms: [],
    caregiverIntent: 'Medication safety reconciliation',
  },
  verificationResult: null,
  loading: false,
  statusMessage: '',
  errorMessage: '',
};

async function executeCancellable<T>(
  abortRef: React.MutableRefObject<AbortController | null>,
  patchState: (patch: Partial<WorkflowState>) => void,
  busyMsg: string,
  fallbackErr: string,
  task: (signal: AbortSignal) => Promise<T>,
  onSuccess: (data: T) => void,
) {
  abortRef.current?.abort();
  const controller = new AbortController();
  abortRef.current = controller;
  patchState({ loading: true, errorMessage: '', statusMessage: busyMsg });
  try {
    onSuccess(await task(controller.signal));
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return;
    if (abortRef.current === controller) {
      patchState({
        errorMessage: error instanceof Error ? error.message : fallbackErr,
        statusMessage: '',
      });
    }
  } finally {
    if (abortRef.current === controller) {
      patchState({ loading: false });
    }
  }
}

/**
 * Coordinates the 3-step MedBridge workflow state, AbortController cancellation,
 * light/dark theme attribute, and error/status live announcements.
 */
export function useMedBridgeWorkflow() {
  const [state, setState] = useState<WorkflowState>(INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const patchState = (patch: Partial<WorkflowState>) => setState((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state.theme]);
  useEffect(() => () => abortRef.current?.abort(), []);

  return {
    ...state,
    toggleTheme: () => patchState({ theme: state.theme === 'light' ? 'dark' : 'light' }),
    setStep: (step: WorkflowStep) => patchState({ step }),
    setMessyText: (messyText: string) => patchState({ messyText }),
    setVoiceTranscript: (voiceTranscript: string) => patchState({ voiceTranscript }),
    setStagedImage: (stagedImage: StagedImage | null) => patchState({ stagedImage }),
    setMedications: (medications: ExtractedMedication[]) => patchState({ medications }),
    setContext: (context: ExtractedPatientContext) => patchState({ context }),
    setErrorMessage: (errorMessage: string) => patchState({ errorMessage }),
    resetSession: () => {
      abortRef.current?.abort();
      setState({ ...INITIAL_STATE, theme: state.theme, statusMessage: 'Session cleared.' });
    },
    runIntake: () => startIntakeStep(state, abortRef, patchState),
    runVerification: () => startVerifyStep(state, abortRef, patchState),
  };
}

function startIntakeStep(
  state: WorkflowState,
  abortRef: React.MutableRefObject<AbortController | null>,
  patchState: (patch: Partial<WorkflowState>) => void,
) {
  if (!state.messyText.trim() && !state.voiceTranscript.trim() && !state.stagedImage) {
    patchState({
      errorMessage: 'Enter messy notes, dictate a voice note, or upload a photo first.',
    });
    return Promise.resolve();
  }
  return executeCancellable(
    abortRef,
    patchState,
    'Structuring messy inputs with Gemini...',
    'Failed to extract structured data.',
    (signal) =>
      submitIntakeRequest(
        {
          messyText: state.messyText,
          voiceTranscript: state.voiceTranscript,
          image: state.stagedImage
            ? { mimeType: state.stagedImage.mimeType, base64Data: state.stagedImage.base64Data }
            : undefined,
        },
        signal,
      ),
    (structured) =>
      patchState({
        intakeResult: structured,
        medications: structured.medications,
        context: structured.context,
        verificationResult: null,
        step: 'verify',
        statusMessage: `Extracted ${structured.medications.length} medication(s). Review and confirm before verification.`,
      }),
  );
}

function startVerifyStep(
  state: WorkflowState,
  abortRef: React.MutableRefObject<AbortController | null>,
  patchState: (patch: Partial<WorkflowState>) => void,
) {
  if (state.medications.length === 0) {
    patchState({ errorMessage: 'Add at least one medication before running verification.' });
    return Promise.resolve();
  }
  const channels =
    (state.messyText.trim() ? 1 : 0) +
    (state.voiceTranscript.trim() ? 1 : 0) +
    (state.stagedImage ? 1 : 0);
  return executeCancellable(
    abortRef,
    patchState,
    'Verifying medications against NIH RxNorm and openFDA...',
    'Medication verification failed.',
    (signal) =>
      submitVerifyRequest(
        {
          medications: state.medications,
          context: state.context,
          rawInputCharacters: state.messyText.trim().length + state.voiceTranscript.trim().length,
          inputChannelCount: Math.max(1, channels),
        },
        signal,
      ),
    (verified) =>
      patchState({
        verificationResult: verified,
        step: 'actions',
        statusMessage: `Verification complete. Urgency level: ${verified.urgency}.`,
      }),
  );
}
