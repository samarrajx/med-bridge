import { NextResponse } from 'next/server';
import {
  errorToJsonResponse,
  methodNotAllowedResponse,
  parseJsonRequest,
} from '@/server/api-helpers';
import { structureMessyIntake } from '@/server/intake-service';
import { IntakeRequestSchema } from '@/server/schemas';

/**
 * Accepts unstructured caregiver notes, voice transcript, or bottle image and returns
 * structured medications and patient context for human verification.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const input = await parseJsonRequest(request, IntakeRequestSchema);
    const structured = await structureMessyIntake(input);
    return NextResponse.json(structured);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function GET(): Promise<NextResponse> {
  return methodNotAllowedResponse('POST');
}
