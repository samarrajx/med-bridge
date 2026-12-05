'use client';

import { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, Copy, Printer } from 'lucide-react';
import type { SbarBrief } from '@/domain/types';

interface SbarHandoffCardProps {
  brief: SbarBrief;
}

/**
 * Printable and copyable 1-page clinical SBAR Handoff Card for urgent care or ER triage.
 */
export function SbarHandoffCard({ brief }: SbarHandoffCardProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const plainText = [
    'MEDBRIDGE VERIFIED CLINICAL SBAR BRIEF',
    `Generated: ${brief.generatedAtIso}`,
    `S - Situation: ${brief.situation}`,
    `B - Background: ${brief.background}`,
    `A - Assessment: ${brief.assessment}`,
    `R - Recommendation: ${brief.recommendation}`,
  ].join('\n');

  async function handleCopy() {
    if (!navigator.clipboard?.writeText) {
      setCopyStatus('failed');
      return;
    }
    try {
      await navigator.clipboard.writeText(plainText);
      setCopyStatus('copied');
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopyStatus('idle'), 2500);
    } catch {
      setCopyStatus('failed');
    }
  }

  return (
    <section aria-labelledby="sbar-heading" className="card stack-sm">
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <h3 id="sbar-heading" style={{ margin: 0 }}>
          1-Page Doctor / ER SBAR Handoff Brief
        </h3>
        <div className="row-wrap no-print">
          <button type="button" className="btn" onClick={handleCopy}>
            {copyStatus === 'copied' ? (
              <ClipboardCheck size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            <span>{copyStatus === 'copied' ? 'Copied!' : 'Copy Handoff Text'}</span>
          </button>
          <button type="button" className="btn" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" />
            <span>Print 1-Page Brief</span>
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {copyStatus === 'copied'
          ? 'SBAR brief copied to clipboard'
          : copyStatus === 'failed'
            ? 'Clipboard unavailable; use Print 1-Page Brief instead'
            : ''}
      </div>

      <dl className="stack-sm" style={{ margin: 0 }}>
        <div>
          <dt style={{ fontWeight: 700 }}>S — Situation</dt>
          <dd style={{ margin: '0.15rem 0 0' }}>{brief.situation}</dd>
        </div>
        <div>
          <dt style={{ fontWeight: 700 }}>B — Background (Medications &amp; Allergies)</dt>
          <dd style={{ margin: '0.15rem 0 0' }}>{brief.background}</dd>
        </div>
        <div>
          <dt style={{ fontWeight: 700 }}>A — Deterministic Safety Assessment</dt>
          <dd style={{ margin: '0.15rem 0 0' }}>{brief.assessment}</dd>
        </div>
        <div>
          <dt style={{ fontWeight: 700 }}>R — Immediate Recommendation</dt>
          <dd style={{ margin: '0.15rem 0 0' }}>{brief.recommendation}</dd>
        </div>
      </dl>
    </section>
  );
}
