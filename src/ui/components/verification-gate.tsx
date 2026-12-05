'use client';

import { ArrowLeft, CheckCircle2, Plus } from 'lucide-react';
import type { ExtractedMedication, ExtractedPatientContext } from '@/domain/types';
import { MedicationRowEditor } from './medication-row-editor';
import { PatientContextFields } from './patient-context-fields';

interface VerificationGateProps {
  medications: ExtractedMedication[];
  context: ExtractedPatientContext;
  extractionMode: 'gemini' | 'offline_deterministic';
  modelUsed: string;
  warnings: string[];
  loading: boolean;
  onMedicationsChange: (meds: ExtractedMedication[]) => void;
  onContextChange: (context: ExtractedPatientContext) => void;
  onBack: () => void;
  onVerify: () => void;
}

/**
 * Step 2: Human-in-the-loop verification gate allowing the caregiver to confirm or fix
 * Gemini's extracted medication names, strengths, and frequencies before safety verification.
 */
export function VerificationGate(props: VerificationGateProps) {
  function addBlankMedication() {
    props.onMedicationsChange([
      ...props.medications,
      createBlankMedication(props.medications.length),
    ]);
  }

  return (
    <section aria-labelledby="verify-heading" className="card stack-md">
      <GateHeader
        extractionMode={props.extractionMode}
        modelUsed={props.modelUsed}
        warnings={props.warnings}
      />
      <PatientContextFields
        context={props.context}
        loading={props.loading}
        onChange={props.onContextChange}
      />
      <MedicationsEditableTable
        medications={props.medications}
        loading={props.loading}
        onChange={props.onMedicationsChange}
      />
      <GateFooter
        loading={props.loading}
        hasMeds={props.medications.length > 0}
        onBack={props.onBack}
        onAdd={addBlankMedication}
        onVerify={props.onVerify}
      />
    </section>
  );
}

function createBlankMedication(currentLength: number): ExtractedMedication {
  return {
    id: `med-${currentLength + 1}-${Date.now()}`,
    rawName: '',
    normalizedName: '',
    activeIngredients: [],
    doseValue: null,
    doseUnit: 'mg',
    dosesPerDay: 1,
    scheduleNote: 'Manually added',
    confidence: 'medium',
    sourceSnippet: 'Caregiver entry',
  };
}

function GateHeader({
  extractionMode,
  modelUsed,
  warnings,
}: {
  extractionMode: 'gemini' | 'offline_deterministic';
  modelUsed: string;
  warnings: string[];
}) {
  return (
    <>
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 id="verify-heading" style={{ marginTop: 0, marginBottom: '0.25rem' }}>
            2. Human Verification Gate
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Confirm or edit extracted items before running NIH RxNorm &amp; openFDA checks.
          </p>
        </div>
        <span className="badge">
          {extractionMode === 'gemini'
            ? `Structured via ${modelUsed}`
            : 'Offline Deterministic Parser'}
        </span>
      </div>
      {warnings.length > 0 && (
        <div className="alert-banner alert-warning" role="status">
          <strong>Extraction Notes:</strong> {warnings.join(' ')}
        </div>
      )}
    </>
  );
}

function GateFooter({
  loading,
  hasMeds,
  onBack,
  onAdd,
  onVerify,
}: {
  loading: boolean;
  hasMeds: boolean;
  onBack: () => void;
  onAdd: () => void;
  onVerify: () => void;
}) {
  return (
    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
      <div className="row-wrap">
        <button type="button" className="btn" onClick={onBack} disabled={loading}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to Intake</span>
        </button>
        <button type="button" className="btn" onClick={onAdd} disabled={loading}>
          <Plus size={16} aria-hidden="true" />
          <span>Add Medication</span>
        </button>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={onVerify}
        disabled={loading || !hasMeds}
      >
        <CheckCircle2 size={16} aria-hidden="true" />
        <span>{loading ? 'Verifying with RxNorm & FDA...' : 'Verify & Generate Action Plan'}</span>
      </button>
    </div>
  );
}

function MedicationsEditableTable({
  medications,
  loading,
  onChange,
}: {
  medications: ExtractedMedication[];
  loading: boolean;
  onChange: (meds: ExtractedMedication[]) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <caption className="field-label" style={{ textAlign: 'left' }}>
          Extracted Medications ({medications.length})
        </caption>
        <thead>
          <tr>
            <th scope="col">Medication Name</th>
            <th scope="col">Dose</th>
            <th scope="col">Unit</th>
            <th scope="col">Doses / Day</th>
            <th scope="col">Confidence</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {medications.map((med, idx) => (
            <MedicationRowEditor
              key={med.id}
              med={med}
              index={idx}
              loading={loading}
              onUpdate={(patch) =>
                onChange(medications.map((m, i) => (i === idx ? { ...m, ...patch } : m)))
              }
              onRemove={() => onChange(medications.filter((_, i) => i !== idx))}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
