import { normalizeDrugKey } from '@/domain/units';
import { SERVER_CONFIG, getOpenFdaApiKey } from './config';
import { fetchJsonWithRetry, type FetchLike } from './http-client';

interface RxNormIdResponse {
  idGroup?: {
    rxnormId?: string[];
  };
}

interface RxNormRelatedResponse {
  relatedGroup?: {
    conceptGroup?: Array<{
      tty?: string;
      conceptProperties?: Array<{
        rxcui?: string;
        name?: string;
      }>;
    }>;
  };
}

interface OpenFdaLabelResponse {
  results?: Array<{
    openfda?: {
      generic_name?: string[];
      brand_name?: string[];
      substance_name?: string[];
    };
    boxed_warning?: string[];
    warnings?: string[];
    warnings_and_cautions?: string[];
  }>;
}

/**
 * Queries NIH RxNorm REST API for an RxCUI identifier matching a medication name.
 */
export async function fetchRxCui(name: string, fetchFn?: FetchLike): Promise<string | null> {
  const encoded = encodeURIComponent(name.trim());
  const url = `${SERVER_CONFIG.rxNormBaseUrl}/rxcui.json?name=${encoded}&search=2`;
  const data = await fetchJsonWithRetry<RxNormIdResponse>(url, { fetchFn, retries: 1 });
  return data.idGroup?.rxnormId?.[0] ?? null;
}

/**
 * Queries NIH RxNorm REST API for active ingredient names linked to an RxCUI.
 */
export async function fetchRxNormIngredients(
  rxcui: string,
  fetchFn?: FetchLike,
): Promise<string[]> {
  const url = `${SERVER_CONFIG.rxNormBaseUrl}/rxcui/${encodeURIComponent(rxcui)}/related.json?tty=IN`;
  const data = await fetchJsonWithRetry<RxNormRelatedResponse>(url, { fetchFn, retries: 0 });
  const groups = data.relatedGroup?.conceptGroup ?? [];
  const names: string[] = [];

  for (const group of groups) {
    for (const prop of group.conceptProperties ?? []) {
      if (prop.name) {
        names.push(normalizeDrugKey(prop.name));
      }
    }
  }
  return Array.from(new Set(names.filter(Boolean)));
}

/**
 * Queries U.S. openFDA Drug Label API for canonical names, active substances, and boxed warnings.
 */
export async function fetchOpenFdaLabel(
  name: string,
  fetchFn?: FetchLike,
): Promise<{ canonicalName: string | null; ingredients: string[]; warnings: string[] }> {
  const cleanQuery = name.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim();
  if (!cleanQuery) {
    return { canonicalName: null, ingredients: [], warnings: [] };
  }
  const encodedSearch = encodeURIComponent(
    `openfda.brand_name:"${cleanQuery}"+openfda.generic_name:"${cleanQuery}"`,
  );
  const apiKey = getOpenFdaApiKey();
  const keyParam = apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : '';
  const url = `${SERVER_CONFIG.openFdaBaseUrl}?search=${encodedSearch}&limit=1${keyParam}`;

  const data = await fetchJsonWithRetry<OpenFdaLabelResponse>(url, { fetchFn, retries: 0 });
  const top = data.results?.[0];
  if (!top) {
    return { canonicalName: null, ingredients: [], warnings: [] };
  }

  const canonicalName = top.openfda?.brand_name?.[0] ?? top.openfda?.generic_name?.[0] ?? null;
  const ingredients = (top.openfda?.substance_name ?? []).map(normalizeDrugKey);

  const rawWarnings = [
    ...(top.boxed_warning ?? []),
    ...(top.warnings_and_cautions ?? []),
    ...(top.warnings ?? []),
  ];

  const warnings = rawWarnings
    .map((text) => text.replace(/\s+/g, ' ').trim().slice(0, 220))
    .filter(Boolean)
    .slice(0, 2);

  return { canonicalName, ingredients, warnings };
}
