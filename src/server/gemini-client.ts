import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { AppError } from '@/domain/errors';
import { SERVER_CONFIG, getGeminiApiKey } from './config';

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiGenerateInput {
  model: string;
  systemInstruction: string;
  parts: GeminiPart[];
  responseJsonSchema: Record<string, unknown>;
  timeoutMs?: number;
}

export interface GeminiClientAdapter {
  generateJson(input: GeminiGenerateInput): Promise<string>;
}

/**
 * Wraps untrusted user-supplied text in explicit XML delimiters and neutralizes closing tags
 * to mitigate prompt-injection payloads.
 */
export function wrapUntrustedInput(label: string, rawText: string): string {
  const safeTag = label.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitized = rawText.replace(/<\/?untrusted_[^>]*>/gi, '[filtered_tag]');
  return `<untrusted_${safeTag}>\n${sanitized}\n</untrusted_${safeTag}>`;
}

/**
 * Parses and validates JSON returned by Gemini against a Zod schema.
 * Throws a typed AppError if JSON is malformed or violates the expected schema.
 */
export function parseAndValidateModelJson<T>(rawText: string, schema: z.ZodType<T>): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (error) {
    throw new AppError({
      code: 'MODEL_OUTPUT_INVALID',
      message: 'Model returned malformed JSON output',
      statusCode: 502,
      cause: error,
    });
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new AppError({
      code: 'MODEL_OUTPUT_INVALID',
      message: 'Model response violated the required structured schema',
      statusCode: 502,
      cause: result.error,
    });
  }

  return result.data;
}

/**
 * Creates a live server-side GoogleGenAI adapter using the configured API key.
 */
export function createLiveGeminiAdapter(apiKey: string): GeminiClientAdapter {
  const ai = new GoogleGenAI({ apiKey });

  return {
    async generateJson(input: GeminiGenerateInput): Promise<string> {
      const controller = new AbortController();
      const timeoutMs = input.timeoutMs ?? SERVER_CONFIG.geminiTimeoutMs;
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await ai.models.generateContent({
          model: input.model,
          contents: [{ role: 'user', parts: input.parts }],
          config: {
            systemInstruction: input.systemInstruction,
            responseMimeType: 'application/json',
            responseJsonSchema: input.responseJsonSchema,
            temperature: 0.1,
            abortSignal: controller.signal,
          },
        });

        const text = response.text;
        if (!text || text.trim().length === 0) {
          throw new AppError({
            code: 'MODEL_OUTPUT_INVALID',
            message: 'Model returned an empty response',
            statusCode: 502,
          });
        }
        return text;
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        if (error instanceof Error && error.name === 'AbortError') {
          throw new AppError({
            code: 'UPSTREAM_TIMEOUT',
            message: `Gemini request timed out on model ${input.model}`,
            statusCode: 504,
            cause: error,
          });
        }
        throw new AppError({
          code: 'UPSTREAM_ERROR',
          message: `Gemini request failed on model ${input.model}`,
          statusCode: 502,
          cause: error,
        });
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Executes a Gemini structured JSON request using the primary model and automatically fails over
 * to the fallback model on timeout, upstream failure, or invalid schema output.
 */
export async function generateStructuredWithFailover<T>(
  params: {
    systemInstruction: string;
    parts: GeminiPart[];
    responseJsonSchema: Record<string, unknown>;
    schema: z.ZodType<T>;
    timeoutMs?: number;
  },
  adapter?: GeminiClientAdapter,
): Promise<{ data: T; modelUsed: string }> {
  const resolvedAdapter = adapter ?? buildConfiguredAdapter();
  if (!resolvedAdapter) {
    throw new AppError({
      code: 'UPSTREAM_ERROR',
      message: 'GEMINI_API_KEY is not configured',
      statusCode: 503,
    });
  }

  const models = [SERVER_CONFIG.primaryModel, SERVER_CONFIG.fallbackModel];
  let lastError: AppError | null = null;

  for (const model of models) {
    try {
      const rawText = await resolvedAdapter.generateJson({
        model,
        systemInstruction: params.systemInstruction,
        parts: params.parts,
        responseJsonSchema: params.responseJsonSchema,
        timeoutMs: params.timeoutMs,
      });
      const data = parseAndValidateModelJson(rawText, params.schema);
      return { data, modelUsed: model };
    } catch (error) {
      lastError =
        error instanceof AppError
          ? error
          : new AppError({
              code: 'UPSTREAM_ERROR',
              message: 'Unexpected Gemini execution failure',
              statusCode: 502,
              cause: error,
            });
    }
  }

  throw (
    lastError ??
    new AppError({
      code: 'UPSTREAM_ERROR',
      message: 'All configured Gemini models failed',
      statusCode: 502,
    })
  );
}

function buildConfiguredAdapter(): GeminiClientAdapter | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return null;
  }
  return createLiveGeminiAdapter(apiKey);
}
