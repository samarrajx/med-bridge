'use client';

import { useEffect, useRef } from 'react';
import { AlertOctagon, AlertTriangle, ArrowLeft, CheckCircle, ShieldAlert } from 'lucide-react';
import type { ExtractedPatientContext, VerificationResult } from '@/domain/types';
import { FollowUpSection } from './follow-up-section';
import { MetricsBridgeCard } from './metrics-bridge-card';
import { SbarHandoffCard } from './sbar-handoff-card';

interface ActionPlanViewProps {
  result: VerificationResult;
  context: ExtractedPatientContext;
  onBackToVerify: () => void;
}

/**
 * Step 3: Displays verified life-saving actions, deterministic safety alerts, Before/After metrics,
 * RxNorm/openFDA medication table, interactive follow-up Q&A, and printable SBAR brief.
 */
export function ActionPlanView({ result, context, onBackToVerify }: ActionPlanViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [result]);

  const bannerClass =
    result.urgency === 'EMERGENCY_911'
      ? 'alert-critical'
      : result.urgency === 'URGENT_CLINIC'
        ? 'alert-warning'
        : 'alert-safe';

  const urgencyLabel =
    result.urgency === 'EMERGENCY_911'
      ? 'EMERGENCY — Call 911 / ER / Poison Control Immediately'
      : result.urgency === 'URGENT_CLINIC'
        ? 'URGENT — Same-Day Clinician Review Before Next Dose'
        : 'PHARMACIST REVIEW — Confirm Schedule & Strengths';

  return (
    <div className="stack-lg">
      <section aria-labelledby="actions-heading" className={`alert-banner ${bannerClass} stack-sm`}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div className="row-wrap">
            {result.urgency === 'EMERGENCY_911' ? (
              <AlertOctagon size={24} aria-hidden="true" />
            ) : result.urgency === 'URGENT_CLINIC' ? (
              <AlertTriangle size={24} aria-hidden="true" />
            ) : (
              <CheckCircle size={24} aria-hidden="true" />
            )}
            <h2
              id="actions-heading"
              ref={headingRef}
              tabIndex={-1}
              style={{ margin: 0, fontSize: '1.2rem' }}
            >
              {urgencyLabel}
            </h2>
          </div>

          <span className="badge">
            {result.explanationMode === 'gemini'
              ? `Explained via ${result.modelUsed}`
              : 'Deterministic Safety Engine'}
          </span>
        </div>
        <p style={{ margin: 0 }}>{result.disclaimer}</p>
      </section>

      <MetricsBridgeCard metrics={result.metrics} />

      <section aria-labelledby="steps-heading" className="card stack-sm">
        <h3 id="steps-heading" style={{ margin: 0 }}>
          Prioritized Life-Saving Actions
        </h3>
        <ol className="stack-sm" style={{ paddingLeft: '1.25rem', margin: 0 }}>
          {result.actionSteps.map((step) => (
            <li key={`${step.priority}-${step.label}`}>
              <div>
                <span className="badge" style={{ marginRight: '0.45rem' }}>
                  {step.label}
                </span>
                <strong>{step.instruction}</strong>
              </div>
              <p className="muted" style={{ margin: '0.2rem 0 0' }}>
                {step.rationale}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {result.alerts.length > 0 && (
        <section aria-labelledby="alerts-heading" className="card stack-sm">
          <h3 id="alerts-heading" style={{ margin: 0 }}>
            <ShieldAlert size={18} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} />{' '}
            Verified Safety Conflicts &amp; Red Flags ({result.alerts.length})
          </h3>
          <ul className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {result.alerts.map((alert) => (
              <li
                key={alert.id}
                className={`alert-banner ${
                  alert.severity === 'critical' ? 'alert-critical' : 'alert-warning'
                }`}
              >
                <div>
                  <strong>
                    [{alert.severity.toUpperCase()}] {alert.title}
                  </strong>
                </div>
                <p style={{ margin: '0.25rem 0' }}>{alert.detail}</p>
                <p className="muted" style={{ margin: 0, color: 'inherit' }}>
                  Source: {alert.evidenceSource}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="meds-verified-heading" className="card stack-sm">
        <h3 id="meds-verified-heading" style={{ margin: 0 }}>
          Verified Medication Reconciliation Table
        </h3>
        <div className="table-wrap">
          <table className="data-table" aria-labelledby="meds-verified-heading">
            <thead>
              <tr>
                <th scope="col">Canonical Name</th>
                <th scope="col">RxCUI</th>
                <th scope="col">Active Ingredients</th>
                <th scope="col">Daily Total</th>
                <th scope="col">Verification</th>
                <th scope="col">FDA Label Highlights</th>
              </tr>
            </thead>
            <tbody>
              {result.medications.map((med) => (
                <tr key={med.id}>
                  <td>
                    <strong>{med.canonicalName}</strong>
                  </td>
                  <td>{med.rxcui ?? 'N/A'}</td>
                  <td>{med.verifiedIngredients.join(', ')}</td>
                  <td>
                    {med.dailyTotalMg !== null ? `${med.dailyTotalMg} mg/day` : 'Unquantified'}
                  </td>
                  <td>
                    <span className="badge">{med.verificationSource}</span>
                  </td>
                  <td>{med.fdaWarnings[0] ?? 'No boxed warning returned'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <SbarHandoffCard brief={result.sbarBrief} />

      <FollowUpSection key={result.sbarBrief.generatedAtIso} result={result} context={context} />

      <footer className="row-wrap no-print" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="btn" onClick={onBackToVerify}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Edit Confirmed Medications</span>
        </button>
        <p className="muted" style={{ margin: 0 }}>
          Sources: {result.dataSources.join(' • ')}
        </p>
      </footer>
    </div>
  );
}
