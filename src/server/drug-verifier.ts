import { OFFLINE_DRUG_CATALOG } from '@/domain/constants';
import { computeDailyMg, normalizeDrugKey } from '@/domain/units';
import type { ExtractedMedication, VerifiedMedication } from '@/domain/types';
import { TtlCache, buildCacheKey } from './cache';
import { fetchOpenFdaLabel, fetchRxCui, fetchRxNormIngredients } from './external-drug-apis';
import type { FetchLike } from './http-client';

interface CachedDrugLookup {
  rxcui: string | null;
  canonicalName: string;
  verifiedIngredients: string[];
  fdaWarnings: string[];
  verificationSource: VerifiedMedication['verificationSource'];
}

const drugLookupCache = new TtlCache<CachedDrugLookup>();

/**
 * Verifies an array of user-confirmed medications against NIH RxNorm and openFDA Drug Label APIs,
 * falling back cleanly to the offline clinical dictionary on timeout or upstream outage.
 */
export async function verifyMedicationsAgainstApis(
  medications: ExtractedMedication[],
  fetchFn?: FetchLike,
): Promise<VerifiedMedication[]> {
  const nowIso = new Date().toISOString();
  return Promise.all(medications.map((med) => verifySingleMedication(med, nowIso, fetchFn)));
}

async function verifySingleMedication(
  med: ExtractedMedication,
  nowIso: string,
  fetchFn?: FetchLike,
): Promise<VerifiedMedication> {
  const queryName = med.normalizedName.trim() || med.rawName.trim();
  const lookup = await resolveDrugMetadata(queryName, med.activeIngredients, fetchFn);
  const dailyTotalMg = computeDailyMg(med.doseValue, med.doseUnit, med.dosesPerDay);

  return {
    ...med,
    rxcui: lookup.rxcui,
    canonicalName: lookup.canonicalName,
    verifiedIngredients: lookup.verifiedIngredients,
    dailyTotalMg,
    fdaWarnings: lookup.fdaWarnings,
    verificationSource: lookup.verificationSource,
    verifiedAtIso: nowIso,
  };
}

async function resolveDrugMetadata(
  queryName: string,
  extractedIngredients: string[],
  fetchFn?: FetchLike,
): Promise<CachedDrugLookup> {
  const normalizedKey = normalizeDrugKey(queryName);
  const cacheKey = buildCacheKey('drug-lookup', normalizedKey);
  const cached = drugLookupCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const offlineEntry = findOfflineEntry(normalizedKey);
  const { rxcui, rxIngredients } = await tryResolveRxNorm(queryName, fetchFn);
  const fdaData = await tryResolveOpenFda(queryName, fetchFn);

  const mergedIngredients = deduplicateStrings([
    ...rxIngredients,
    ...fdaData.ingredients,
    ...(offlineEntry?.activeIngredients ?? []),
    ...extractedIngredients,
  ]);
  const mergedWarnings = deduplicateStrings([
    ...fdaData.warnings,
    ...(offlineEntry?.fdaWarnings ?? []),
  ]).slice(0, 3);

  const canonicalName =
    offlineEntry?.canonicalName ?? fdaData.canonicalName ?? capitalizeName(queryName);

  const verificationSource: CachedDrugLookup['verificationSource'] =
    rxcui && fdaData.warnings.length > 0
      ? 'rxnorm_openfda'
      : rxcui
        ? 'rxnorm_only'
        : offlineEntry
          ? 'offline_rules'
          : 'unverified';

  const result: CachedDrugLookup = {
    rxcui,
    canonicalName,
    verifiedIngredients: mergedIngredients.length > 0 ? mergedIngredients : [normalizedKey],
    fdaWarnings: mergedWarnings,
    verificationSource,
  };
  if (verificationSource === 'rxnorm_openfda' || verificationSource === 'rxnorm_only') {
    drugLookupCache.set(cacheKey, result);
  }
  return result;
}

async function tryResolveRxNorm(
  queryName: string,
  fetchFn?: FetchLike,
): Promise<{ rxcui: string | null; rxIngredients: string[] }> {
  try {
    const rxcui = await fetchRxCui(queryName, fetchFn);
    const rxIngredients = rxcui ? await fetchRxNormIngredients(rxcui, fetchFn) : [];
    return { rxcui, rxIngredients };
  } catch {
    return { rxcui: null, rxIngredients: [] };
  }
}

async function tryResolveOpenFda(
  queryName: string,
  fetchFn?: FetchLike,
): Promise<{ canonicalName: string | null; ingredients: string[]; warnings: string[] }> {
  try {
    return await fetchOpenFdaLabel(queryName, fetchFn);
  } catch {
    return { canonicalName: null, ingredients: [], warnings: [] };
  }
}

function findOfflineEntry(normalizedKey: string) {
  if (OFFLINE_DRUG_CATALOG[normalizedKey]) {
    return OFFLINE_DRUG_CATALOG[normalizedKey];
  }
  for (const [catalogKey, entry] of Object.entries(OFFLINE_DRUG_CATALOG)) {
    if (normalizedKey.includes(catalogKey)) {
      return entry;
    }
  }
  return undefined;
}

function deduplicateStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function capitalizeName(value: string): string {
  const trimmed = value.trim();
  return trimmed.length === 0
    ? 'Unknown Medication'
    : `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}`;
}

/**
 * Clears the in-memory RxNorm/openFDA metadata cache (used in tests).
 */
export function clearDrugVerifierCache(): void {
  drugLookupCache.clear();
}
