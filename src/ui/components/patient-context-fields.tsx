'use client';

import { useState } from 'react';
import type { ExtractedPatientContext } from '@/domain/types';

interface PatientContextFieldsProps {
  context: ExtractedPatientContext;
  loading: boolean;
  onChange: (context: ExtractedPatientContext) => void;
}

/**
 * Editable patient demographics, allergies, and symptoms fields in the Verification Gate.
 */
export function PatientContextFields({ context, loading, onChange }: PatientContextFieldsProps) {
  const [allergiesDraft, setAllergiesDraft] = useState(() => context.allergies.join(', '));
  const [symptomsDraft, setSymptomsDraft] = useState(() => context.symptoms.join(', '));

  return (
    <div className="grid-2">
      <div>
        <label htmlFor="patient-label-input" className="field-label">
          Patient Label
        </label>
        <input
          id="patient-label-input"
          className="input"
          value={context.patientLabel}
          onChange={(e) => onChange({ ...context, patientLabel: e.target.value })}
          disabled={loading}
        />
      </div>
      <div>
        <label htmlFor="patient-age-input" className="field-label">
          Age (Years)
        </label>
        <input
          id="patient-age-input"
          type="number"
          min={0}
          max={120}
          className="input"
          value={context.ageYears ?? ''}
          onChange={(e) => onChange({ ...context, ageYears: parseSafeInt(e.target.value) })}
          disabled={loading}
        />
      </div>
      <div>
        <label htmlFor="patient-allergies-input" className="field-label">
          Allergies (comma-separated)
        </label>
        <input
          id="patient-allergies-input"
          className="input"
          value={allergiesDraft}
          onChange={(e) => {
            setAllergiesDraft(e.target.value);
            onChange({ ...context, allergies: splitCommaList(e.target.value) });
          }}
          disabled={loading}
        />
      </div>
      <div>
        <label htmlFor="patient-symptoms-input" className="field-label">
          Symptoms (comma-separated)
        </label>
        <input
          id="patient-symptoms-input"
          className="input"
          value={symptomsDraft}
          onChange={(e) => {
            setSymptomsDraft(e.target.value);
            onChange({ ...context, symptoms: splitCommaList(e.target.value) });
          }}
          disabled={loading}
        />
      </div>
    </div>
  );
}

function parseSafeInt(raw: string): number | null {
  if (raw.trim() === '') return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function splitCommaList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
