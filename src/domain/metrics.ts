import type {
  BeforeAfterMetrics,
  ExtractedPatientContext,
  SafetyAlert,
  SbarBrief,
  TriageUrgency,
  VerifiedMedication,
} from './types';

export interface MetricsInput {
  rawInputCharacters: number;
  inputChannelCount: number;
  medications: VerifiedMedication[];
  alerts: SafetyAlert[];
}

/**
 * Computes deterministic Before/After impact metrics showing how messy unstructured input
 * was converted into structured, API-verified clinical actions.
 */
export function buildBeforeAfterMetrics(input: MetricsInput): BeforeAfterMetrics {
  const structuredMedCount = input.medications.length;
  const verifiedApiCount = input.medications.filter(
    (m) => m.verificationSource === 'rxnorm_openfda' || m.verificationSource === 'rxnorm_only',
  ).length;
  const criticalAlertsCaught = input.alerts.filter((a) => a.severity === 'critical').length;
  const warningAlertsCaught = input.alerts.filter((a) => a.severity === 'warning').length;

  const quantifiedDoseCount = input.medications.filter((m) => m.dailyTotalMg !== null).length;
  const ambiguitiesResolved = verifiedApiCount + quantifiedDoseCount;

  const readinessScore =
    structuredMedCount === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            ((verifiedApiCount + quantifiedDoseCount) / (structuredMedCount * 2)) * 70 + 30,
          ),
        );

  return {
    rawInputCharacters: Math.max(0, input.rawInputCharacters),
    inputChannelCount: Math.max(1, input.inputChannelCount),
    structuredMedCount,
    verifiedApiCount,
    criticalAlertsCaught,
    warningAlertsCaught,
    ambiguitiesResolved,
    estimatedTriageReadinessPct: readinessScore,
  };
}

/**
 * Formats a concise clinical SBAR (Situation, Background, Assessment, Recommendation)
 * handoff brief suitable for printing or pasting into an urgent care portal.
 */
export function formatSbarBrief(
  urgency: TriageUrgency,
  context: ExtractedPatientContext,
  medications: VerifiedMedication[],
  alerts: SafetyAlert[],
  nowIso: string = new Date().toISOString(),
): SbarBrief {
  const patient = context.patientLabel.trim() || 'Patient';
  const ageSuffix = context.ageYears !== null ? ` (Age ${context.ageYears})` : '';
  const symptomSummary =
    context.symptoms.length > 0 ? context.symptoms.join('; ') : 'No acute symptoms listed';

  const situation = `${patient}${ageSuffix} — Urgency: ${urgency.replace(/_/g, ' ')}. Reported concern: ${symptomSummary}. Intent: ${context.caregiverIntent || 'Medication safety reconciliation'}.`;

  const medLines =
    medications.length > 0
      ? medications
          .map((m) => {
            const dose =
              m.dailyTotalMg !== null
                ? `${m.dailyTotalMg} mg/day`
                : m.scheduleNote || 'dose unverified';
            const rxcui = m.rxcui ? ` [RxCUI ${m.rxcui}]` : '';
            return `${m.canonicalName}${rxcui} (${dose})`;
          })
          .join('; ')
      : 'No medications confirmed';

  const allergyLine = context.allergies.length > 0 ? context.allergies.join(', ') : 'None reported';

  const background = `Active/Reported Medications: ${medLines}. Allergies: ${allergyLine}.`;

  const assessment =
    alerts.length > 0
      ? alerts.map((a) => `[${a.severity.toUpperCase()}] ${a.title}`).join(' | ')
      : 'No deterministic conflicts or dosage ceiling breaches detected across verified entries.';

  const recommendation =
    urgency === 'EMERGENCY_911'
      ? 'Immediate emergency evaluation (911 / ER / Poison Control) before any additional doses.'
      : urgency === 'URGENT_CLINIC'
        ? 'Same-day clinician review; hold flagged conflicting medications until evaluated.'
        : 'Review medication list and confirm unquantified bottle strengths with a pharmacist.';

  return {
    situation,
    background,
    assessment,
    recommendation,
    generatedAtIso: nowIso,
  };
}
