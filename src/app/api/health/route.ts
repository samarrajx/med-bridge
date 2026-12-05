import { NextResponse } from 'next/server';
import { SERVER_CONFIG, getGeminiApiKey } from '@/server/config';
import { methodNotAllowedResponse } from '@/server/api-helpers';

/**
 * Returns runtime configuration health status without exposing any API secrets.
 */
export async function GET(): Promise<NextResponse> {
  const geminiConfigured = getGeminiApiKey() !== null;
  return NextResponse.json({
    status: 'ok',
    service: 'medbridge',
    geminiMode: geminiConfigured ? 'live' : 'offline_fallback',
    primaryModel: SERVER_CONFIG.primaryModel,
    fallbackModel: SERVER_CONFIG.fallbackModel,
    timestamp: new Date().toISOString(),
  });
}

export async function POST(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET');
}
