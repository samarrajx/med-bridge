import {
  DAILY_MAX_MG_LIMITS,
  DETERMINISTIC_INTERACTION_RULES,
  RED_FLAG_SYMPTOMS,
} from './constants';
import { buildDeterministicActionSteps, deriveUrgency, sortAlertsBySeverity } from './triage-steps';
import { normalizeDrugKey } from './units';
import type {
  ActionStep,
  ExtractedPatientContext,
  SafetyAlert,
  TriageUrgency,
  VerifiedMedication,
} from './types';

export interface TriageEvaluation {
  urgency: TriageUrgency;
  alerts: SafetyAlert[];
  actionSteps: ActionStep[];
}

interface IngredientGroup {
  medIds: string[];
  medNames: string[];
  knownDailyMg: number;
}

/**
 * Evaluates verified medications and patient context through deterministic clinical safety rules.
 * Checks red-flag symptoms, allergies, duplicate active ingredients, cumulative daily mg limits,
 * and pairwise FDA interaction rules.
 */
export function evaluateClinicalTriage(
  medications: VerifiedMedication[],
  context: ExtractedPatientContext,
): TriageEvaluation {
  const alerts: SafetyAlert[] = [
    ...detectRedFlagSymptoms(context.symptoms),
    ...detectAllergyConflicts(medications, context.allergies),
    ...detectDuplicateAndOverdoseIngredients(medications),
    ...detectPairwiseInteractions(medications),
  ];

  const sortedAlerts = sortAlertsBySeverity(alerts);
  const urgency = deriveUrgency(sortedAlerts);
  const actionSteps = buildDeterministicActionSteps(urgency, sortedAlerts, medications);

  return {
    urgency,
    alerts: sortedAlerts,
    actionSteps,
  };
}

function detectRedFlagSymptoms(symptoms: string[]): SafetyAlert[] {
  if (symptoms.length === 0) {
    return [];
  }
  const joined = symptoms.join(' | ');
  const alerts: SafetyAlert[] = [];

  for (const rule of RED_FLAG_SYMPTOMS) {
    if (!rule.pattern.test(joined)) {
      continue;
    }
    alerts.push({
      id: `redflag-${alerts.length + 1}`,
      severity: rule.urgency === 'EMERGENCY_911' ? 'critical' : 'warning',
      category: 'red_flag',
      title: rule.label,
      detail:
        rule.urgency === 'EMERGENCY_911'
          ? 'Immediate emergency medical evaluation is recommended based on reported symptoms.'
          : 'Prompt same-day clinician or urgent care evaluation is advised due to reported symptoms.',
      evidenceSource: 'Deterministic Emergency Triage Rules',
      affectedMedIds: [],
    });
  }
  return alerts;
}

function detectAllergyConflicts(
  medications: VerifiedMedication[],
  allergies: string[],
): SafetyAlert[] {
  if (allergies.length === 0) {
    return [];
  }
  const normalizedAllergies = allergies.map(normalizeDrugKey).filter((entry) => entry.length >= 3);
  const alerts: SafetyAlert[] = [];

  for (const med of medications) {
    const medTokens = [
      normalizeDrugKey(med.canonicalName),
      ...med.verifiedIngredients.map(normalizeDrugKey),
    ];
    for (const allergy of normalizedAllergies) {
      const matched = medTokens.some(
        (token) => token.includes(allergy) || (allergy.includes(token) && token.length >= 4),
      );
      if (!matched) {
        continue;
      }
      alerts.push({
        id: `allergy-${med.id}-${allergy}`,
        severity: 'critical',
        category: 'allergy',
        title: `Allergy Conflict: ${med.canonicalName} matches "${allergy}"`,
        detail: `Patient history lists an allergy to "${allergy}", which overlaps with ${med.canonicalName}. Hold dose until verified by a prescriber.`,
        evidenceSource: 'Patient Allergy Cross-Check',
        affectedMedIds: [med.id],
      });
    }
  }
  return alerts;
}

function detectDuplicateAndOverdoseIngredients(medications: VerifiedMedication[]): SafetyAlert[] {
  const byIngredient = groupMedicationsByIngredient(medications);
  const alerts: SafetyAlert[] = [];

  for (const [ingredient, group] of byIngredient.entries()) {
    if (group.medIds.length > 1) {
      alerts.push({
        id: `dup-${ingredient}`,
        severity: 'warning',
        category: 'duplicate_ingredient',
        title: `Duplicate Active Ingredient: ${capitalize(ingredient)} (${group.medIds.length} sources)`,
        detail: `Found ${ingredient} across multiple medications: ${group.medNames.join(', ')}. Combined daily dose is ${group.knownDailyMg > 0 ? `${group.knownDailyMg} mg/day` : 'not fully quantified'}.`,
        evidenceSource: 'Deterministic Ingredient Deduplication Engine',
        affectedMedIds: group.medIds,
      });
    }

    const limit = DAILY_MAX_MG_LIMITS[ingredient];
    if (limit && group.knownDailyMg > limit.maxMg) {
      alerts.push({
        id: `overdose-${ingredient}`,
        severity: 'critical',
        category: 'overdose',
        title: `Daily Limit Exceeded: ${capitalize(ingredient)} (${group.knownDailyMg} mg vs ${limit.maxMg} mg/day max)`,
        detail: `Cumulative quantified ${ingredient} intake (${group.knownDailyMg} mg/day) exceeds the adult ceiling of ${limit.maxMg} mg/day. Stop additional doses and contact Poison Control or a clinician.`,
        evidenceSource: limit.source,
        affectedMedIds: group.medIds,
      });
    }
  }
  return alerts;
}

function groupMedicationsByIngredient(
  medications: VerifiedMedication[],
): Map<string, IngredientGroup> {
  const byIngredient = new Map<string, IngredientGroup>();

  for (const med of medications) {
    const ingredients =
      med.verifiedIngredients.length > 0
        ? med.verifiedIngredients
        : [normalizeDrugKey(med.canonicalName)];

    for (const rawIng of ingredients) {
      const ing = normalizeDrugKey(rawIng);
      if (!ing) {
        continue;
      }
      const entry = byIngredient.get(ing) ?? {
        medIds: [],
        medNames: [],
        knownDailyMg: 0,
      };
      entry.medIds.push(med.id);
      entry.medNames.push(med.canonicalName);
      if (med.dailyTotalMg !== null) {
        entry.knownDailyMg += med.dailyTotalMg;
      }
      byIngredient.set(ing, entry);
    }
  }
  return byIngredient;
}

function detectPairwiseInteractions(medications: VerifiedMedication[]): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const medIngredientSets = medications.map((med) => ({
    med,
    ingredients: new Set(
      [
        normalizeDrugKey(med.canonicalName),
        ...med.verifiedIngredients.map(normalizeDrugKey),
      ].filter(Boolean),
    ),
  }));

  for (const rule of DETERMINISTIC_INTERACTION_RULES) {
    const matchesA = medIngredientSets.filter((entry) =>
      rule.pairA.some((key) => entry.ingredients.has(key)),
    );
    const matchesB = medIngredientSets.filter((entry) =>
      rule.pairB.some((key) => entry.ingredients.has(key)),
    );

    if (matchesA.length === 0 || matchesB.length === 0) {
      continue;
    }

    const affectedIds = Array.from(
      new Set([...matchesA.map((m) => m.med.id), ...matchesB.map((m) => m.med.id)]),
    );
    const namesA = matchesA.map((m) => m.med.canonicalName).join(', ');
    const namesB = matchesB.map((m) => m.med.canonicalName).join(', ');

    alerts.push({
      id: rule.id,
      severity: rule.severity,
      category: 'interaction',
      title: rule.title,
      detail: `${rule.detail} Detected combination: ${namesA} + ${namesB}.`,
      evidenceSource: rule.evidenceSource,
      affectedMedIds: affectedIds,
    });
  }

  return alerts;
}

function capitalize(value: string): string {
  return value.length === 0 ? value : `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}
