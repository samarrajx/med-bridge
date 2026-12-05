import { z } from 'zod';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_MEDICATIONS_PER_SESSION,
  MAX_REQUEST_BYTES,
  MAX_TEXT_CHARS,
} from '@/domain/constants';

export const DoseUnitSchema = z.enum(['mg', 'mcg', 'g', 'ml', 'unknown']);
export const ConfidenceSchema = z.enum(['high', 'medium', 'low']);

export const ImageUploadSchema = z.object({
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  base64Data: z
    .string()
    .min(8)
    .max(MAX_REQUEST_BYTES - 100_000)
    .regex(/^[A-Za-z0-9+/=]+$/, 'Image payload must be valid base64'),
});

export const IntakeRequestSchema = z
  .object({
    messyText: z.string().max(MAX_TEXT_CHARS).default(''),
    voiceTranscript: z.string().max(MAX_TEXT_CHARS).default(''),
    image: ImageUploadSchema.optional(),
  })
  .refine(
    (data) =>
      data.messyText.trim().length > 0 ||
      data.voiceTranscript.trim().length > 0 ||
      data.image !== undefined,
    { message: 'Provide messy notes, a voice transcript, or a bottle/history photo.' },
  );

export const ExtractedMedicationSchema = z.object({
  id: z.string().min(1).max(40),
  rawName: z.string().min(1).max(160),
  normalizedName: z.string().min(1).max(160),
  activeIngredients: z.array(z.string().min(1).max(120)).max(8),
  doseValue: z.number().positive().max(100_000).nullable(),
  doseUnit: DoseUnitSchema,
  dosesPerDay: z.number().positive().max(24).nullable(),
  scheduleNote: z.string().max(240),
  confidence: ConfidenceSchema,
  sourceSnippet: z.string().max(240),
});

export const ExtractedPatientContextSchema = z.object({
  patientLabel: z.string().min(1).max(80).default('Patient'),
  ageYears: z.number().int().min(0).max(120).nullable().default(null),
  allergies: z.array(z.string().min(1).max(100)).max(20).default([]),
  symptoms: z.array(z.string().min(1).max(160)).max(20).default([]),
  caregiverIntent: z.string().max(240).default('Medication safety verification'),
});

export const GeminiExtractionResponseSchema = z.object({
  medications: z.array(ExtractedMedicationSchema).max(MAX_MEDICATIONS_PER_SESSION),
  context: ExtractedPatientContextSchema,
  warnings: z.array(z.string().max(240)).max(10).default([]),
});

export const VerifyRequestSchema = z.object({
  medications: z.array(ExtractedMedicationSchema).min(1).max(MAX_MEDICATIONS_PER_SESSION),
  context: ExtractedPatientContextSchema,
  rawInputCharacters: z.number().int().min(0).max(50_000).default(0),
  inputChannelCount: z.number().int().min(1).max(5).default(1),
});

export const GeminiActionNarrativeSchema = z.object({
  plainLanguageActions: z
    .array(
      z.object({
        label: z.enum(['STOP', 'ESCALATE', 'VERIFY', 'SHARE']),
        instruction: z.string().min(5).max(320),
        rationale: z.string().min(5).max(320),
      }),
    )
    .min(1)
    .max(6),
});

export const RefineRequestSchema = z.object({
  question: z.string().trim().min(3).max(500),
  urgency: z.enum(['EMERGENCY_911', 'URGENT_CLINIC', 'PHARMACIST_REVIEW']),
  medicationsSummary: z.array(z.string().max(240)).max(MAX_MEDICATIONS_PER_SESSION),
  alertsSummary: z.array(z.string().max(280)).max(20),
  allergies: z.array(z.string().max(100)).max(20).default([]),
});

export const GeminiRefineResponseSchema = z.object({
  answer: z.string().min(10).max(900),
  clinicianQuestionToAsk: z.string().min(5).max(280),
});
