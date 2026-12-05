import { NextResponse } from 'next/server';
import { verifyAndBuildActionPlan } from '@/server/action-service';
import {
  errorToJsonResponse,
  methodNotAllowedResponse,
  parseJsonRequest,
} from '@/server/api-helpers';
import { VerifyRequestSchema } from '@/server/schemas';

/**
 * Verifies user-confirmed medications against NIH RxNorm and openFDA, executes
 * deterministic clinical triage, and generates a verified Action Plan and SBAR brief.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const input = await parseJsonRequest(request, VerifyRequestSchema);
    const verified = await verifyAndBuildActionPlan(input);
    return NextResponse.json(verified);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function GET(): Promise<NextResponse> {
  return methodNotAllowedResponse('POST');
}
