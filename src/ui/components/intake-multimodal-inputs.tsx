'use client';

import { FileImage, Mic, MicOff, Upload } from 'lucide-react';
import { ALLOWED_IMAGE_MIME_TYPES } from '@/domain/constants';
import { useSpeechInput } from '@/ui/hooks/use-speech-input';
import type { StagedImage } from './intake-panel';

/** Max binary image size (2.4 MB binary -> ~3.2 MB base64 JSON, safely below 3.5 MB API cap). */
const MAX_IMAGE_BINARY_BYTES = 2_400_000;

interface VoiceAndPhotoProps {
  voiceTranscript: string;
  stagedImage: StagedImage | null;
  loading: boolean;
  onVoiceTranscriptChange: (value: string) => void;
  onImageChange: (image: StagedImage | null) => void;
  onLocalError: (message: string) => void;
}

/**
 * Renders the voice dictation box and bottle-photo uploader side-by-side.
 */
export function IntakeVoiceAndPhoto(props: VoiceAndPhotoProps) {
  return (
    <div className="grid-2">
      <VoiceTranscriptField
        voiceTranscript={props.voiceTranscript}
        loading={props.loading}
        onChange={props.onVoiceTranscriptChange}
      />
      <PhotoUploadField
        stagedImage={props.stagedImage}
        loading={props.loading}
        onImageChange={props.onImageChange}
        onLocalError={props.onLocalError}
      />
    </div>
  );
}

function VoiceTranscriptField({
  voiceTranscript,
  loading,
  onChange,
}: {
  voiceTranscript: string;
  loading: boolean;
  onChange: (value: string) => void;
}) {
  const { supported, listening, toggleListening } = useSpeechInput((spoken) => {
    onChange(voiceTranscript.trim() ? `${voiceTranscript.trim()} ${spoken}` : spoken);
  });

  return (
    <div className="stack-sm">
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <label htmlFor="voice-transcript-input" className="field-label" style={{ margin: 0 }}>
          Voice Symptom Note
        </label>
        {supported && (
          <button
            type="button"
            className="btn"
            onClick={toggleListening}
            aria-pressed={listening}
            disabled={loading}
          >
            {listening ? (
              <MicOff size={16} aria-hidden="true" />
            ) : (
              <Mic size={16} aria-hidden="true" />
            )}
            <span>{listening ? 'Stop Mic' : 'Dictate Voice'}</span>
          </button>
        )}
      </div>
      <textarea
        id="voice-transcript-input"
        className="textarea"
        rows={3}
        placeholder="Speak via mic (supported browsers) or type a quick caregiver voice note..."
        value={voiceTranscript}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading}
      />
    </div>
  );
}

async function validateAndReadImage(
  file: File | undefined,
  onLocalError: (message: string) => void,
): Promise<StagedImage | null> {
  if (!file) return null;
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    onLocalError('Unsupported image format. Please choose a JPEG, PNG, or WebP photo.');
    return null;
  }
  if (file.size > MAX_IMAGE_BINARY_BYTES) {
    onLocalError('Image exceeds 2.4 MB limit. Please upload a smaller or compressed photo.');
    return null;
  }
  const base64Data = await readFileAsBase64(file);
  onLocalError('');
  return { fileName: file.name, mimeType: file.type, base64Data };
}

function PhotoUploadField({
  stagedImage,
  loading,
  onImageChange,
  onLocalError,
}: {
  stagedImage: StagedImage | null;
  loading: boolean;
  onImageChange: (image: StagedImage | null) => void;
  onLocalError: (message: string) => void;
}) {
  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    const staged = await validateAndReadImage(file, onLocalError);
    if (staged) onImageChange(staged);
  }

  return (
    <div className="stack-sm">
      <label htmlFor="bottle-photo-input" className="field-label">
        Pill Bottle or Discharge Paper Photo (JPEG/PNG/WebP, &le; 2.4 MB)
      </label>
      <input
        id="bottle-photo-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        disabled={loading}
        className="input"
      />
      {stagedImage ? (
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <span className="badge">
            <FileImage size={14} aria-hidden="true" />
            <span>{stagedImage.fileName}</span>
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => onImageChange(null)}
            disabled={loading}
          >
            Remove Photo
          </button>
        </div>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          <Upload size={14} aria-hidden="true" /> Processed in memory only; never stored on disk.
        </p>
      )}
    </div>
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}
