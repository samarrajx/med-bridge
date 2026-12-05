'use client';

import { Sparkles } from 'lucide-react';
import { INTAKE_PRESETS } from '@/domain/presets';
import type { IntakePreset } from '@/domain/types';
import { IntakeVoiceAndPhoto } from './intake-multimodal-inputs';

export interface StagedImage {
  fileName: string;
  mimeType: string;
  base64Data: string;
}

interface IntakePanelProps {
  messyText: string;
  voiceTranscript: string;
  stagedImage: StagedImage | null;
  loading: boolean;
  onMessyTextChange: (value: string) => void;
  onVoiceTranscriptChange: (value: string) => void;
  onImageChange: (image: StagedImage | null) => void;
  onLocalError: (message: string) => void;
  onSubmit: () => void;
}

/**
 * Step 1: Unstructured multimodal intake accepting messy notes, voice dictation,
 * prescription bottle photos, and one-click realistic scenarios.
 */
export function IntakePanel(props: IntakePanelProps) {
  function applyPreset(preset: IntakePreset) {
    props.onMessyTextChange(preset.messyText);
    props.onVoiceTranscriptChange(`Photo/bag context: ${preset.simulatedImageCaption}`);
    props.onLocalError('');
  }

  return (
    <section aria-labelledby="intake-heading" className="card stack-md">
      <div>
        <h2 id="intake-heading" style={{ marginTop: 0, marginBottom: '0.25rem' }}>
          1. Drop Any Messy Medical Input
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          Paste scribbled notes, dictate a voice symptom report, or upload a pill bottle / discharge
          photo. MedBridge structures it first and lets you confirm before verification.
        </p>
      </div>
      <PresetBar loading={props.loading} onSelect={applyPreset} />
      <div>
        <label htmlFor="messy-notes-input" className="field-label">
          Messy Notes, Discharge Text, or Medication List
        </label>
        <textarea
          id="messy-notes-input"
          className="textarea"
          rows={4}
          placeholder="Example: Mom (74, allergic to penicillin) took Eliquis 5mg twice today and 3 Advil 400mg for her knee, now dizzy with dark stool..."
          value={props.messyText}
          onChange={(e) => props.onMessyTextChange(e.target.value)}
          disabled={props.loading}
        />
      </div>
      <IntakeVoiceAndPhoto
        voiceTranscript={props.voiceTranscript}
        stagedImage={props.stagedImage}
        loading={props.loading}
        onVoiceTranscriptChange={props.onVoiceTranscriptChange}
        onImageChange={props.onImageChange}
        onLocalError={props.onLocalError}
      />
      <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={props.onSubmit}
          disabled={props.loading}
        >
          {props.loading ? 'Structuring Inputs...' : 'Structure & Extract Inputs'}
        </button>
      </div>
    </section>
  );
}

function PresetBar({
  loading,
  onSelect,
}: {
  loading: boolean;
  onSelect: (p: IntakePreset) => void;
}) {
  return (
    <div className="stack-sm">
      <span className="field-label">Quick Demo Scenarios (1-Click Realistic Mess):</span>
      <div className="row-wrap">
        {INTAKE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="btn"
            onClick={() => onSelect(preset)}
            disabled={loading}
          >
            <Sparkles size={15} aria-hidden="true" />
            <span>{preset.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
