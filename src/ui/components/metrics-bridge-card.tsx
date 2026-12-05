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
      <h3 id="metrics-heading" className="m-0">
        Before &rarr; After Bridge Impact
      </h3>
      <div className="grid-4">
        <div className="card metric-card">
          <div className="muted">Messy Raw Input</div>
          <div className="metric-value">
            {metrics.rawInputCharacters} chars / {metrics.inputChannelCount} ch
          </div>
        </div>
        <div className="card metric-card">
          <div className="muted">Verified via RxNorm/FDA</div>
          <div className="metric-value">
            {metrics.verifiedApiCount} / {metrics.structuredMedCount} meds
          </div>
        </div>
        <div className="card metric-card">
          <div className="muted">Safety Alerts Caught</div>
          <div className="metric-value">
            {metrics.criticalAlertsCaught} critical, {metrics.warningAlertsCaught} warn
          </div>
        </div>
        <div className="card metric-card">
          <div className="muted">Triage Readiness</div>
          <div className="metric-value">{metrics.estimatedTriageReadinessPct}%</div>
        </div>
      </div>
    </section>
  );
}
