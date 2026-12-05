import { OFFLINE_DRUG_CATALOG } from './drug-catalog';
import type { DoseUnit, ExtractedMedication } from './types';

const UNIT_ALIASES: Readonly<Record<string, DoseUnit>> = {
  mg: 'mg',
  milligram: 'mg',
  milligrams: 'mg',
  mcg: 'mcg',
  ug: 'mcg',
  microgram: 'mcg',
  micrograms: 'mcg',
  g: 'g',
  gram: 'g',
  grams: 'g',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
};

const KNOWN_EXTRACTION_TOKENS = Object.keys(OFFLINE_DRUG_CATALOG);

/**
 * Normalizes messy medication unit strings into a canonical DoseUnit.
 * Returns 'unknown' when input cannot be mapped safely.
 */
export function normalizeDoseUnit(rawUnit: string | null | undefined): DoseUnit {
  if (!rawUnit) {
    return 'unknown';
  }
  const cleaned = rawUnit.trim().toLowerCase().replace(/\./g, '');
  return UNIT_ALIASES[cleaned] ?? 'unknown';
}

/**
 * Converts a single dose amount into milligrams when possible.
 * Returns null for non-mass units ('ml', 'unknown') or invalid/non-positive values.
 */
export function convertToMg(value: number | null, unit: DoseUnit): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  switch (unit) {
    case 'mg':
      return roundDose(value);
    case 'mcg':
      return roundDose(value / 1_000);
    case 'g':
      return roundDose(value * 1_000);
    case 'ml':
    case 'unknown':
      return null;
  }
}

/**
 * Computes total daily dose in mg given single dose value, unit, and frequency per day.
 * Returns null if any component is missing, invalid, or non-convertible to mg.
 */
export function computeDailyMg(
  doseValue: number | null,
  unit: DoseUnit,
  dosesPerDay: number | null,
): number | null {
  if (dosesPerDay === null || !Number.isFinite(dosesPerDay) || dosesPerDay <= 0) {
    return null;
  }
  const singleMg = convertToMg(doseValue, unit);
  if (singleMg === null) {
    return null;
  }
  return roundDose(singleMg * dosesPerDay);
}

/**
 * Normalizes a drug or ingredient string for deterministic matching.
 */
export function normalizeDrugKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses a messy text note deterministically to extract candidate drug mentions when offline.
 * Never invents numbers; marks unquantified entries with null doses.
 */
export function deterministicExtractMedsFromText(rawText: string): ExtractedMedication[] {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return [];
  }

  const found: ExtractedMedication[] = [];
  const seenKeys = new Set<string>();
  const clauses = cleaned
    .split(/[\n.;,]+|\band\b/i)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const clause of clauses) {
    for (const token of KNOWN_EXTRACTION_TOKENS) {
      const tokenMatch = clause.toLowerCase().match(new RegExp(`\\b${token}\\b`, 'i'));
      if (!tokenMatch || seenKeys.has(token)) {
        continue;
      }
      seenKeys.add(token);
      const tail = clause.slice((tokenMatch.index ?? 0) + token.length);
      found.push(buildExtractedMedication(found.length + 1, token, clause, tail));
    }
  }

  return found;
}

const WORD_COUNT_MAP: Readonly<Record<string, number>> = {
  once: 1,
  one: 1,
  twice: 2,
  two: 2,
  three: 3,
  four: 4,
};

function buildExtractedMedication(
  index: number,
  token: string,
  clause: string,
  tail: string,
): ExtractedMedication {
  const doseMatch = tail.match(/^\s*(?:\([^)]*\))?\s*(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml)\b/i);
  const freqMatch = tail.match(
    /(\d+|once|one|twice|two|three|four)\s*(?:x|times?)\s*(?:a\s*day|daily|today|\/day)|\b(twice|once)\s*(?:a\s*day|daily|today)\b/i,
  );

  const doseValue = doseMatch?.[1] ? Number.parseFloat(doseMatch[1]) : null;
  const doseUnit = normalizeDoseUnit(doseMatch?.[2]);
  const rawFreq = (freqMatch?.[1] ?? freqMatch?.[2])?.toLowerCase();
  let dosesPerDay: number | null = null;
  if (rawFreq) {
    const mapped = WORD_COUNT_MAP[rawFreq];
    dosesPerDay = mapped ?? Number.parseInt(rawFreq, 10);
  } else if (/\b(?:once daily|every morning|every night|at bedtime|daily)\b/i.test(tail)) {
    dosesPerDay = 1;
  }

  return {
    id: `med-${index}`,
    rawName: token,
    normalizedName: token,
    activeIngredients: [],
    doseValue,
    doseUnit,
    dosesPerDay,
    scheduleNote: clause.slice(0, 120),
    confidence: doseValue !== null ? 'medium' : 'low',
    sourceSnippet: clause.slice(0, 120),
  };
}

function roundDose(value: number): number {
  return Math.round(value * 1000) / 1000;
}
