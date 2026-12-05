import { AppError, type ErrorCode } from '@/domain/errors';
import type {
  ExtractedMedication,
  ExtractedPatientContext,
  StructuredIntakeResult,
  VerificationResult,
} from '@/domain/types';

interface ApiErrorBody {
  error?: {
    code?: ErrorCode;
    message?: string;
    retryAfterSec?: number;
  };
}

/**
 * Sends a JSON POST request to a MedBridge API endpoint with AbortSignal support
 * and converts non-2xx responses into typed AppError instances.
 */
async function postJson<TResponse>(
  url: string,
  payload: unknown,
  signal?: AbortSignal,
): Promise<TResponse> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (response.ok) {
    return (await response.json()) as TResponse;
  }

  let errorData: ApiErrorBody = {};
  try {
    errorData = (await response.json()) as ApiErrorBody;
  } catch {
    errorData = {};
  }

  throw new AppError({
    code: errorData.error?.code ?? 'UPSTREAM_ERROR',
    message: errorData.error?.message ?? `Request failed (HTTP ${response.status})`,
    statusCode: response.status,
    retryAfterSec: errorData.error?.retryAfterSec,
  });
}

export async function submitIntakeRequest(
  payload: {
    messyText: string;
    voiceTranscript: string;
    image?: { mimeType: string; base64Data: string };
  },
  signal?: AbortSignal,
): Promise<StructuredIntakeResult> {
  return postJson<StructuredIntakeResult>('/api/intake', payload, signal);
}

export async function submitVerifyRequest(
  payload: {
    medications: ExtractedMedication[];
    context: ExtractedPatientContext;
    rawInputCharacters: number;
    inputChannelCount: number;
  },
  signal?: AbortSignal,
): Promise<VerificationResult> {
  return postJson<VerificationResult>('/api/verify', payload, signal);
}

export async function submitRefineRequest(
  payload: {
    question: string;
    urgency: VerificationResult['urgency'];
    medicationsSummary: string[];
    alertsSummary: string[];
    allergies: string[];
  },
  signal?: AbortSignal,
): Promise<{ answer: string; clinicianQuestionToAsk: string; mode: string }> {
  return postJson('/api/refine', payload, signal);
}
