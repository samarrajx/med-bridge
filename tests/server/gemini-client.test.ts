import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError } from '@/domain/errors';

const generateContentMock = vi.fn();

vi.mock('@google/genai', () => {
  class MockGoogleGenAI {
    models = {
      generateContent: generateContentMock,
    };
  }
  return { GoogleGenAI: MockGoogleGenAI };
});

import {
  createLiveGeminiAdapter,
  generateStructuredWithFailover,
  parseAndValidateModelJson,
} from '@/server/gemini-client';

describe('server/gemini-client', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    generateContentMock.mockReset();
  });

  it('parses fenced JSON cleanly and rejects malformed JSON or schema mismatches', () => {
    const schema = z.object({ ok: z.boolean() });
    expect(parseAndValidateModelJson('```json\n{"ok":true}\n```', schema)).toEqual({ ok: true });
    expect(() => parseAndValidateModelJson('{bad', schema)).toThrowError(AppError);
    expect(() => parseAndValidateModelJson('{"ok":"no"}', schema)).toThrowError(AppError);
  });

  it('handles live GoogleGenAI responses, empty text, AbortError timeouts, and generic errors', async () => {
    const adapter = createLiveGeminiAdapter('test-key');

    generateContentMock.mockResolvedValueOnce({ text: '{"ok":true}' });
    const text = await adapter.generateJson({
      model: 'gemini-3.8-flash',
      systemInstruction: 'sys',
      parts: [{ text: 'hi' }],
      responseJsonSchema: { type: 'object' },
      timeoutMs: 5000,
    });
    expect(text).toBe('{"ok":true}');

    generateContentMock.mockResolvedValueOnce({ text: '   ' });
    await expect(
      adapter.generateJson({
        model: 'gemini-3.8-flash',
        systemInstruction: 'sys',
        parts: [{ text: 'hi' }],
        responseJsonSchema: { type: 'object' },
      }),
    ).rejects.toMatchObject({ code: 'MODEL_OUTPUT_INVALID', statusCode: 502 });

    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    generateContentMock.mockRejectedValueOnce(abortErr);
    await expect(
      adapter.generateJson({
        model: 'gemini-3.8-flash',
        systemInstruction: 'sys',
        parts: [{ text: 'hi' }],
        responseJsonSchema: { type: 'object' },
      }),
    ).rejects.toMatchObject({ code: 'UPSTREAM_TIMEOUT', statusCode: 504 });

    generateContentMock.mockRejectedValueOnce(new Error('network boom'));
    await expect(
      adapter.generateJson({
        model: 'gemini-3.8-flash',
        systemInstruction: 'sys',
        parts: [{ text: 'hi' }],
        responseJsonSchema: { type: 'object' },
      }),
    ).rejects.toMatchObject({ code: 'UPSTREAM_ERROR', statusCode: 502 });
  });

  it('uses configured GEMINI_API_KEY when no custom adapter is passed and surfaces non-AppError failures', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'live-key-placeholder');
    generateContentMock.mockResolvedValueOnce({ text: '{"ok":true}' });

    const out = await generateStructuredWithFailover({
      systemInstruction: 'sys',
      parts: [{ text: 'hi' }],
      responseJsonSchema: { type: 'object' },
      schema: z.object({ ok: z.boolean() }),
    });
    expect(out.data.ok).toBe(true);

    const throwingAdapter = {
      async generateJson(): Promise<string> {
        throw 'raw failure string';
      },
    };
    await expect(
      generateStructuredWithFailover(
        {
          systemInstruction: 'sys',
          parts: [{ text: 'hi' }],
          responseJsonSchema: { type: 'object' },
          schema: z.object({ ok: z.boolean() }),
        },
        throwingAdapter,
      ),
    ).rejects.toMatchObject({ code: 'UPSTREAM_ERROR', statusCode: 502 });
  });
});
