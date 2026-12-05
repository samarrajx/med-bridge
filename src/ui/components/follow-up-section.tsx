'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import type { ExtractedPatientContext, VerificationResult } from '@/domain/types';
import { submitRefineRequest } from '@/ui/api-client';

interface FollowUpSectionProps {
  result: VerificationResult;
  context: ExtractedPatientContext;
}

/**
 * Interactive follow-up refinement widget strictly grounded in the verified triage snapshot.
 */
export function FollowUpSection({ result, context }: FollowUpSectionProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reply, setReply] = useState<{
    answer: string;
    clinicianQuestionToAsk: string;
    mode: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function handleAskFollowUp(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 3) {
      setError('Enter a short question (at least 3 characters).');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');

    try {
      const response = await submitRefineRequest(
        {
          question: trimmed,
          urgency: result.urgency,
          medicationsSummary: result.medications.map(
            (m) => `${m.canonicalName} (${m.dailyTotalMg ?? 'unquantified'} mg/day)`,
          ),
          alertsSummary: result.alerts.map((a) => `${a.severity}: ${a.title}`),
          allergies: context.allergies,
        },
        controller.signal,
      );
      if (abortRef.current === controller) setReply(response);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (abortRef.current === controller) {
        setError(err instanceof Error ? err.message : 'Unable to process follow-up.');
      }
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }

  return (
    <section aria-labelledby="refine-heading" className="card stack-sm no-print">
      <h3 id="refine-heading" style={{ margin: 0 }}>
        <MessageSquare size={18} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} /> Ask
        a Grounded Follow-Up Question
      </h3>
      <form onSubmit={handleAskFollowUp} className="stack-sm">
        <label htmlFor="refine-question-input" className="field-label">
          Caregiver Follow-Up (e.g., &ldquo;Should we skip tonight&rsquo;s dose?&rdquo; or
          &ldquo;What should I bring to the ER?&rdquo;)
        </label>
        <div className="row-wrap">
          <input
            id="refine-question-input"
            className="input"
            style={{ flex: '1 1 280px' }}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
            placeholder="Ask about next steps or what to tell the triage nurse..."
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Checking...' : 'Ask Grounded Follow-Up'}
          </button>
        </div>
      </form>
      {error && (
        <div role="alert" className="alert-banner alert-critical">
          {error}
        </div>
      )}
      {reply && (
        <div className="alert-banner alert-safe stack-sm" role="status" aria-live="polite">
          <p style={{ margin: 0 }}>
            <strong>Guidance:</strong> {reply.answer}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Question to ask clinician:</strong> &ldquo;{reply.clinicianQuestionToAsk}&rdquo;
          </p>
        </div>
      )}
    </section>
  );
}
