import { NextResponse } from 'next/server';
import { refineCaregiverQuestion } from '@/server/action-service';
import {
  errorToJsonResponse,
  methodNotAllowedResponse,
  parseJsonRequest,
} from '@/server/api-helpers';
import { RefineRequestSchema } from '@/server/schemas';

/**
 * Answers a caregiver's follow-up question strictly grounded in an active verified triage result.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const input = await parseJsonRequest(request, RefineRequestSchema);
    const refined = await refineCaregiverQuestion(input);
    return NextResponse.json(refined);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function GET(): Promise<NextResponse> {
  return methodNotAllowedResponse('POST');
}
