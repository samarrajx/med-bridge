'use client';

import type { BeforeAfterMetrics } from '@/domain/types';

interface MetricsBridgeCardProps {
  metrics: BeforeAfterMetrics;
}

/**
 * Displays quantified Before -> After transformation metrics from messy input to verified triage.
 */
export function MetricsBridgeCard({ metrics }: MetricsBridgeCardProps) {
  return (
    <section aria-labelledby="metrics-heading" className="card stack-sm no-print">
      <h3 id="metrics-heading" style={{ margin: 0 }}>
        Before &rarr; After Bridge Impact
      </h3>
      <div className="grid-4">
        <div className="card" style={{ padding: '0.75rem' }}>
          <div className="muted">Messy Raw Input</div>
          <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>
            {metrics.rawInputCharacters} chars / {metrics.inputChannelCount} ch
          </div>
        </div>
        <div className="card" style={{ padding: '0.75rem' }}>
          <div className="muted">Verified via RxNorm/FDA</div>
          <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>
            {metrics.verifiedApiCount} / {metrics.structuredMedCount} meds
          </div>
        </div>
        <div className="card" style={{ padding: '0.75rem' }}>
          <div className="muted">Safety Alerts Caught</div>
          <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>
            {metrics.criticalAlertsCaught} critical, {metrics.warningAlertsCaught} warn
          </div>
        </div>
        <div className="card" style={{ padding: '0.75rem' }}>
          <div className="muted">Triage Readiness</div>
          <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>
            {metrics.estimatedTriageReadinessPct}%
          </div>
        </div>
      </div>
    </section>
  );
}
