import type { ActionStep, SafetyAlert, TriageUrgency, VerifiedMedication } from './types';

export function sortAlertsBySeverity(alerts: SafetyAlert[]): SafetyAlert[] {
  const rank: Record<SafetyAlert['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  return [...alerts].sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function deriveUrgency(alerts: SafetyAlert[]): TriageUrgency {
  const hasEmergencySymptom = alerts.some(
    (a) => a.category === 'red_flag' && a.severity === 'critical',
  );
  const hasCriticalAlert = alerts.some((a) => a.severity === 'critical');

  if (hasEmergencySymptom || alerts.some((a) => a.category === 'overdose')) {
    return 'EMERGENCY_911';
  }
  if (hasCriticalAlert || alerts.some((a) => a.category === 'red_flag')) {
    return 'URGENT_CLINIC';
  }
  return 'PHARMACIST_REVIEW';
}

export function buildDeterministicActionSteps(
  urgency: TriageUrgency,
  alerts: SafetyAlert[],
  medications: VerifiedMedication[],
): ActionStep[] {
  const steps: ActionStep[] = [];

  if (urgency === 'EMERGENCY_911') {
    steps.push({
      priority: 1,
      label: 'ESCALATE',
      instruction:
        'Call emergency services (911 / local emergency number) or Poison Control (1-800-222-1222 in US) immediately.',
      rationale: 'Critical red-flag symptom or unsafe cumulative medication dose detected.',
    });
  } else if (urgency === 'URGENT_CLINIC') {
    steps.push({
      priority: 1,
      label: 'ESCALATE',
      instruction:
        'Contact the prescribing clinician or visit an urgent care clinic today before giving the next scheduled dose.',
      rationale: 'High-severity drug interaction, allergy conflict, or urgent symptom identified.',
    });
  }

  const holdAlerts = alerts.filter(
    (a) =>
      a.category === 'overdose' ||
      a.category === 'interaction' ||
      a.category === 'allergy' ||
      a.category === 'duplicate_ingredient',
  );
  if (holdAlerts.length > 0) {
    steps.push({
      priority: steps.length + 1,
      label: 'STOP',
      instruction: `Pause overlapping or conflicting doses flagged in "${holdAlerts[0]?.title}" until a clinician or pharmacist confirms.`,
      rationale: holdAlerts[0]?.evidenceSource ?? 'Deterministic safety cross-check.',
    });
  }

  const unquantifiedCount = medications.filter((m) => m.dailyTotalMg === null).length;
  if (unquantifiedCount > 0) {
    steps.push({
      priority: steps.length + 1,
      label: 'VERIFY',
      instruction: `Confirm exact mg strength and daily pill count on the physical bottle for ${unquantifiedCount} medication(s) with incomplete dose data.`,
      rationale: 'Missing strength or frequency prevents complete cumulative dose calculation.',
    });
  }

  steps.push({
    priority: steps.length + 1,
    label: 'SHARE',
    instruction:
      'Copy or print the 1-page SBAR Handoff Brief below and hand it directly to the triage nurse, doctor, or pharmacist.',
    rationale: 'Eliminates verbal recall errors during high-stress clinical intake.',
  });

  return steps;
}
