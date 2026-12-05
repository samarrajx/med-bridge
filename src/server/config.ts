export const SERVER_CONFIG = {
  primaryModel: process.env.GEMINI_PRIMARY_MODEL?.trim() || 'gemini-3.8-flash',
  fallbackModel: process.env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash-lite',
  geminiTimeoutMs: 18_000,
  externalApiTimeoutMs: 6_500,
  cacheTtlMs: 15 * 60 * 1000,
  maxCacheEntries: 200,
  rateLimitWindowMs: 60_000,
  rateLimitMaxRequests: 30,
  rxNormBaseUrl: 'https://rxnav.nlm.nih.gov/REST',
  openFdaBaseUrl: 'https://api.fda.gov/drug/label.json',
  userAgent: 'MedBridge/1.0 (PromptWars-Societal-Benefit)',
} as const;

/**
 * Returns the server-only Gemini API key if configured, or null when running offline.
 */
export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

/**
 * Returns the optional openFDA API key if configured.
 */
export function getOpenFdaApiKey(): string | null {
  const key = process.env.OPENFDA_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}
