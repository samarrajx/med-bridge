'use client';

import { Trash2 } from 'lucide-react';
import type { DoseUnit, ExtractedMedication } from '@/domain/types';

const DOSE_UNITS: DoseUnit[] = ['mg', 'mcg', 'g', 'ml', 'unknown'];

interface MedicationRowEditorProps {
  med: ExtractedMedication;
  index: number;
  loading: boolean;
  onUpdate: (patch: Partial<ExtractedMedication>) => void;
  onRemove: () => void;
}

/**
 * Editable table row for confirming or correcting one extracted medication entry.
 */
export function MedicationRowEditor({
  med,
  index,
  loading,
  onUpdate,
  onRemove,
}: MedicationRowEditorProps) {
  return (
    <tr>
      <td>
        <label htmlFor={`med-name-${med.id}`} className="sr-only">
          Medication name row {index + 1}
        </label>
        <input
          id={`med-name-${med.id}`}
          className="input"
          value={med.normalizedName}
          onChange={(e) => onUpdate({ rawName: e.target.value, normalizedName: e.target.value })}
          disabled={loading}
        />
      </td>
      <NumericDoseCell
        id={`med-dose-${med.id}`}
        label={`Dose amount row ${index + 1}`}
        value={med.doseValue}
        step="any"
        loading={loading}
        onChange={(doseValue) => onUpdate({ doseValue })}
      />
      <td>
        <UnitSelect med={med} index={index} loading={loading} onUpdate={onUpdate} />
      </td>
      <NumericDoseCell
        id={`med-freq-${med.id}`}
        label={`Doses per day row ${index + 1}`}
        value={med.dosesPerDay}
        max={24}
        loading={loading}
        onChange={(dosesPerDay) => onUpdate({ dosesPerDay })}
      />
      <td>
        <span className="badge">{med.confidence}</span>
      </td>
      <td>
        <button
          type="button"
          className="btn"
          onClick={onRemove}
          aria-label={`Remove row ${index + 1}: ${med.normalizedName || 'medication'}`}
          disabled={loading}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}

function NumericDoseCell({
  id,
  label,
  value,
  step,
  max,
  loading,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  step?: string;
  max?: number;
  loading: boolean;
  onChange: (next: number | null) => void;
}) {
  return (
    <td>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={0}
        max={max}
        step={step}
        className="input"
        value={value ?? ''}
        onChange={(e) => onChange(parseOptionalNumber(e.target.value))}
        disabled={loading}
      />
    </td>
  );
}

function UnitSelect({
  med,
  index,
  loading,
  onUpdate,
}: {
  med: ExtractedMedication;
  index: number;
  loading: boolean;
  onUpdate: (patch: Partial<ExtractedMedication>) => void;
}) {
  return (
    <>
      <label htmlFor={`med-unit-${med.id}`} className="sr-only">
        Dose unit row {index + 1}
      </label>
      <select
        id={`med-unit-${med.id}`}
        className="select"
        value={med.doseUnit}
        onChange={(e) => onUpdate({ doseUnit: e.target.value as DoseUnit })}
        disabled={loading}
      >
        {DOSE_UNITS.map((unit) => (
          <option key={unit} value={unit}>
            {unit}
          </option>
        ))}
      </select>
    </>
  );
}

function parseOptionalNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : null;
}
