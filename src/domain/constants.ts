import type { TriageUrgency } from './types';

export {
  DETERMINISTIC_INTERACTION_RULES,
  OFFLINE_DRUG_CATALOG,
  type InteractionRule,
  type OfflineDrugEntry,
} from './drug-catalog';

/** Maximum payload size accepted from clients (kept safely under Vercel's 4.5 MB limit). */
export const MAX_REQUEST_BYTES = 3_500_000;

/** Maximum free-text intake length in characters. */
export const MAX_TEXT_CHARS = 8_000;

/** Maximum medications evaluated in a single verification pass. */
export const MAX_MEDICATIONS_PER_SESSION = 20;

/** Supported image MIME types for bottle/discharge photo intake. */
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const CLINICAL_DISCLAIMER =
  'Decision-preparation aid only — NOT a medical diagnosis or substitute for emergency care. Verify all labels with a licensed clinician or pharmacist.';

/**
 * Daily adult maximum active-ingredient limits in mg/day.
 * Sources: FDA Drug Safety Communications & NIH DailyMed prescribing labels.
 */
export const DAILY_MAX_MG_LIMITS: Readonly<Record<string, { maxMg: number; source: string }>> = {
  acetaminophen: {
    maxMg: 4_000,
    source: 'FDA OTC/Rx Acetaminophen Guidance (4,000 mg/day adult ceiling)',
  },
  ibuprofen: {
    maxMg: 3_200,
    source: 'FDA Ibuprofen Label (3,200 mg/day max Rx; 1,200 mg/day OTC)',
  },
  naproxen: {
    maxMg: 1_500,
    source: 'FDA Naproxen Prescribing Information (1,500 mg/day ceiling)',
  },
  aspirin: {
    maxMg: 4_000,
    source: 'FDA Aspirin Professional Labeling (4,000 mg/day max)',
  },
  metformin: {
    maxMg: 2_550,
    source: 'FDA Glucophage (Metformin) Label (2,550 mg/day adult max)',
  },
  atorvastatin: {
    maxMg: 80,
    source: 'FDA Lipitor (Atorvastatin) Label (80 mg/day max)',
  },
  lisinopril: {
    maxMg: 80,
    source: 'FDA Zestril (Lisinopril) Label (80 mg/day hypertension max)',
  },
};

/**
 * Deterministic symptom keywords that require immediate emergency escalation.
 */
export const RED_FLAG_SYMPTOMS: ReadonlyArray<{
  pattern: RegExp;
  label: string;
  urgency: TriageUrgency;
}> = [
  {
    pattern: /\b(chest pain|chest tightness|crushing pain|heart attack)\b/i,
    label: 'Chest pain or pressure reported',
    urgency: 'EMERGENCY_911',
  },
  {
    pattern:
      /\b(can't breathe|cannot breathe|shortness of breath|trouble breathing|difficulty breathing|hard to breathe|wheezing badly)\b/i,
    label: 'Acute breathing difficulty reported',
    urgency: 'EMERGENCY_911',
  },
  {
    pattern: /\b(fainted|passed out|unconscious|unresponsive|seizure|slurred speech|face droop)\b/i,
    label: 'Neurological / syncope red flag reported',
    urgency: 'EMERGENCY_911',
  },
  {
    pattern: /\b(vomiting blood|black stool|tarry stool|coughing blood|heavy bleeding)\b/i,
    label: 'Possible acute GI or internal bleeding sign',
    urgency: 'EMERGENCY_911',
  },
  {
    pattern: /\b(swollen tongue|swollen lips|throat closing|anaphylaxis|hives all over)\b/i,
    label: 'Possible severe allergic reaction / airway risk',
    urgency: 'EMERGENCY_911',
  },
  {
    pattern: /\b(dizzy|dizziness|lightheaded|very confused|confusion|fell|fall)\b/i,
    label: 'Dizziness, fall risk, or acute confusion reported',
    urgency: 'URGENT_CLINIC',
  },
];
