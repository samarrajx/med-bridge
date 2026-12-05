export type DoseUnit = 'mg' | 'mcg' | 'g' | 'ml' | 'unknown';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type TriageUrgency = 'EMERGENCY_911' | 'URGENT_CLINIC' | 'PHARMACIST_REVIEW';

export type VerificationSource = 'rxnorm_openfda' | 'rxnorm_only' | 'offline_rules' | 'unverified';

export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface ExtractedMedication {
  id: string;
  rawName: string;
  normalizedName: string;
  activeIngredients: string[];
  doseValue: number | null;
  doseUnit: DoseUnit;
  dosesPerDay: number | null;
  scheduleNote: string;
  confidence: ConfidenceLevel;
  sourceSnippet: string;
}

export interface ExtractedPatientContext {
  patientLabel: string;
  ageYears: number | null;
  allergies: string[];
  symptoms: string[];
  caregiverIntent: string;
}

export interface StructuredIntakeResult {
  medications: ExtractedMedication[];
  context: ExtractedPatientContext;
  extractionMode: 'gemini' | 'offline_deterministic';
  modelUsed: string;
  warnings: string[];
}

export interface VerifiedMedication extends ExtractedMedication {
  rxcui: string | null;
  canonicalName: string;
  verifiedIngredients: string[];
  dailyTotalMg: number | null;
  fdaWarnings: string[];
  verificationSource: VerificationSource;
  verifiedAtIso: string;
}

export interface SafetyAlert {
  id: string;
  severity: AlertSeverity;
  category: 'red_flag' | 'overdose' | 'duplicate_ingredient' | 'interaction' | 'allergy';
  title: string;
  detail: string;
  evidenceSource: string;
  affectedMedIds: string[];
}

export interface ActionStep {
  priority: number;
  label: 'STOP' | 'ESCALATE' | 'VERIFY' | 'SHARE';
  instruction: string;
  rationale: string;
}

export interface BeforeAfterMetrics {
  rawInputCharacters: number;
  inputChannelCount: number;
  structuredMedCount: number;
  verifiedApiCount: number;
  criticalAlertsCaught: number;
  warningAlertsCaught: number;
  ambiguitiesResolved: number;
  estimatedTriageReadinessPct: number;
}

export interface SbarBrief {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  generatedAtIso: string;
}

export interface VerificationResult {
  urgency: TriageUrgency;
  medications: VerifiedMedication[];
  alerts: SafetyAlert[];
  actionSteps: ActionStep[];
  sbarBrief: SbarBrief;
  metrics: BeforeAfterMetrics;
  explanationMode: 'gemini' | 'offline_deterministic';
  modelUsed: string;
  dataSources: string[];
  disclaimer: string;
}

export interface IntakePreset {
  id: string;
  title: string;
  personaTag: string;
  messyText: string;
  simulatedImageCaption: string;
}
