'use client';

import { useMedBridgeWorkflow } from '@/ui/hooks/use-med-bridge-workflow';
import { ActionPlanView } from './action-plan-view';
import { HeaderBar } from './header-bar';
import { IntakePanel } from './intake-panel';
import { VerificationGate } from './verification-gate';

/**
 * Root interactive MedBridge workspace coordinating Intake -> Verification Gate -> Action Plan.
 */
export function MedBridgeApp() {
  const wf = useMedBridgeWorkflow();

  return (
    <div className="app-shell stack-lg">
      <HeaderBar
        currentStep={wf.step}
        theme={wf.theme}
        onToggleTheme={wf.toggleTheme}
        onReset={wf.resetSession}
      />
      <div
        aria-live="polite"
        role="status"
        className="muted no-print"
        style={{ minHeight: '1.25rem' }}
      >
        {wf.statusMessage}
      </div>
      {wf.errorMessage && (
        <div role="alert" className="alert-banner alert-critical no-print">
          <strong>Action Needed:</strong> {wf.errorMessage}
        </div>
      )}
      <main id="main-content" tabIndex={-1} className="stack-lg">
        <WorkspaceStage wf={wf} />
      </main>
    </div>
  );
}

function WorkspaceStage({ wf }: { wf: ReturnType<typeof useMedBridgeWorkflow> }) {
  if (wf.step === 'verify' && wf.intakeResult) {
    return (
      <VerificationGate
        medications={wf.medications}
        context={wf.context}
        extractionMode={wf.intakeResult.extractionMode}
        modelUsed={wf.intakeResult.modelUsed}
        warnings={wf.intakeResult.warnings}
        loading={wf.loading}
        onMedicationsChange={wf.setMedications}
        onContextChange={wf.setContext}
        onBack={() => wf.setStep('intake')}
        onVerify={wf.runVerification}
      />
    );
  }
  if (wf.step === 'actions' && wf.verificationResult) {
    return (
      <ActionPlanView
        result={wf.verificationResult}
        context={wf.context}
        onBackToVerify={() => wf.setStep('verify')}
      />
    );
  }
  return (
    <IntakePanel
      messyText={wf.messyText}
      voiceTranscript={wf.voiceTranscript}
      stagedImage={wf.stagedImage}
      loading={wf.loading}
      onMessyTextChange={wf.setMessyText}
      onVoiceTranscriptChange={wf.setVoiceTranscript}
      onImageChange={wf.setStagedImage}
      onLocalError={wf.setErrorMessage}
      onSubmit={wf.runIntake}
    />
  );
}
