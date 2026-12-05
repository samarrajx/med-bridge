export interface OfflineDrugEntry {
  canonicalName: string;
  activeIngredients: string[];
  classTag: string;
  fdaWarnings: string[];
}

/**
 * Compact deterministic fallback drug catalog used when live RxNorm/openFDA APIs are unreachable
 * or when resolving well-known combination brand names offline.
 */
export const OFFLINE_DRUG_CATALOG: Readonly<Record<string, OfflineDrugEntry>> = {
  tylenol: {
    canonicalName: 'Acetaminophen (Tylenol)',
    activeIngredients: ['acetaminophen'],
    classTag: 'analgesic',
    fdaWarnings: [
      'Contains acetaminophen. Severe liver damage may occur if >4,000 mg in 24 hours.',
    ],
  },
  acetaminophen: {
    canonicalName: 'Acetaminophen',
    activeIngredients: ['acetaminophen'],
    classTag: 'analgesic',
    fdaWarnings: [
      'Severe liver damage may occur if combined with other acetaminophen products (>4,000 mg/day).',
    ],
  },
  paracetamol: {
    canonicalName: 'Acetaminophen (Paracetamol)',
    activeIngredients: ['acetaminophen'],
    classTag: 'analgesic',
    fdaWarnings: [
      'Paracetamol is identical to acetaminophen. Avoid duplicate dosing (>4,000 mg/day).',
    ],
  },
  nyquil: {
    canonicalName: 'NyQuil Cold & Flu (Acetaminophen / Dextromethorphan / Doxylamine)',
    activeIngredients: ['acetaminophen', 'dextromethorphan', 'doxylamine'],
    classTag: 'combination_cold',
    fdaWarnings: [
      'Contains hidden acetaminophen (650 mg per 30 mL dose) and sedating antihistamine.',
    ],
  },
  percocet: {
    canonicalName: 'Oxycodone / Acetaminophen (Percocet)',
    activeIngredients: ['oxycodone', 'acetaminophen'],
    classTag: 'opioid_combination',
    fdaWarnings: [
      'Boxed Warning: Respiratory depression and addiction risk. Contains acetaminophen.',
    ],
  },
  warfarin: {
    canonicalName: 'Warfarin Sodium',
    activeIngredients: ['warfarin'],
    classTag: 'anticoagulant',
    fdaWarnings: [
      'Boxed Warning: Can cause major or fatal bleeding. Avoid NSAIDs unless directed.',
    ],
  },
  coumadin: {
    canonicalName: 'Warfarin Sodium (Coumadin)',
    activeIngredients: ['warfarin'],
    classTag: 'anticoagulant',
    fdaWarnings: ['Boxed Warning: Major or fatal bleeding risk; monitor INR closely.'],
  },
  eliquis: {
    canonicalName: 'Apixaban (Eliquis)',
    activeIngredients: ['apixaban'],
    classTag: 'anticoagulant',
    fdaWarnings: [
      'Boxed Warning: Increases bleeding risk; avoid concurrent NSAIDs or aspirin without MD review.',
    ],
  },
  apixaban: {
    canonicalName: 'Apixaban',
    activeIngredients: ['apixaban'],
    classTag: 'anticoagulant',
    fdaWarnings: ['Anticoagulant: major bleeding risk when combined with NSAIDs or antiplatelets.'],
  },
  ibuprofen: {
    canonicalName: 'Ibuprofen',
    activeIngredients: ['ibuprofen'],
    classTag: 'nsaid',
    fdaWarnings: [
      'Boxed Warning: NSAIDs increase risk of serious GI bleeding and cardiovascular events.',
    ],
  },
  advil: {
    canonicalName: 'Ibuprofen (Advil)',
    activeIngredients: ['ibuprofen'],
    classTag: 'nsaid',
    fdaWarnings: ['NSAID: GI bleeding risk; dangerous with anticoagulants (warfarin, apixaban).'],
  },
  motrin: {
    canonicalName: 'Ibuprofen (Motrin)',
    activeIngredients: ['ibuprofen'],
    classTag: 'nsaid',
    fdaWarnings: ['NSAID: GI bleeding and kidney injury risk, especially in older adults.'],
  },
  naproxen: {
    canonicalName: 'Naproxen',
    activeIngredients: ['naproxen'],
    classTag: 'nsaid',
    fdaWarnings: ['Boxed Warning: Serious GI bleeding and cardiovascular thrombotic risk.'],
  },
  aspirin: {
    canonicalName: 'Aspirin',
    activeIngredients: ['aspirin'],
    classTag: 'nsaid_antiplatelet',
    fdaWarnings: [
      'Antiplatelet/NSAID: increases bleeding risk with anticoagulants or additional NSAIDs.',
    ],
  },
  lisinopril: {
    canonicalName: 'Lisinopril',
    activeIngredients: ['lisinopril'],
    classTag: 'ace_inhibitor',
    fdaWarnings: [
      'Monitor blood pressure, kidney function, and potassium. Avoid potassium-sparing overlap.',
    ],
  },
  spironolactone: {
    canonicalName: 'Spironolactone',
    activeIngredients: ['spironolactone'],
    classTag: 'potassium_sparing_diuretic',
    fdaWarnings: [
      'Risk of hyperkalemia (high blood potassium), especially with ACE inhibitors/ARBs.',
    ],
  },
  furosemide: {
    canonicalName: 'Furosemide (Lasix)',
    activeIngredients: ['furosemide'],
    classTag: 'loop_diuretic',
    fdaWarnings: [
      'Loop diuretic: excess dosing may cause dehydration, low blood pressure, and dizziness.',
    ],
  },
  lasix: {
    canonicalName: 'Furosemide (Lasix)',
    activeIngredients: ['furosemide'],
    classTag: 'loop_diuretic',
    fdaWarnings: [
      'Loop diuretic: monitor for dehydration, orthostatic dizziness, and low potassium.',
    ],
  },
  metformin: {
    canonicalName: 'Metformin Hydrochloride',
    activeIngredients: ['metformin'],
    classTag: 'biguanide',
    fdaWarnings: [
      'Boxed Warning: Rare lactic acidosis risk in severe kidney impairment or dehydration.',
    ],
  },
  nitroglycerin: {
    canonicalName: 'Nitroglycerin',
    activeIngredients: ['nitroglycerin'],
    classTag: 'nitrate',
    fdaWarnings: [
      'Contraindicated with PDE5 inhibitors (sildenafil/tadalafil) due to severe hypotension.',
    ],
  },
  sildenafil: {
    canonicalName: 'Sildenafil',
    activeIngredients: ['sildenafil'],
    classTag: 'pde5_inhibitor',
    fdaWarnings: [
      'Contraindicated with organic nitrates (nitroglycerin) due to life-threatening BP drop.',
    ],
  },
};

export interface InteractionRule {
  id: string;
  pairA: string[];
  pairB: string[];
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  evidenceSource: string;
}

/**
 * Deterministic high-severity drug class/ingredient interaction rules backed by FDA Boxed Warnings.
 */
export const DETERMINISTIC_INTERACTION_RULES: ReadonlyArray<InteractionRule> = [
  {
    id: 'int-anticoag-nsaid',
    pairA: ['warfarin', 'apixaban', 'rivaroxaban', 'dabigatran'],
    pairB: ['ibuprofen', 'naproxen', 'aspirin', 'diclofenac', 'celecoxib'],
    severity: 'critical',
    title: 'Major Bleeding Risk: Anticoagulant + NSAID/Antiplatelet',
    detail:
      'Combining a blood thinner with an NSAID sharply raises the risk of severe stomach or internal bleeding.',
    evidenceSource: 'FDA Boxed Warning (Anticoagulant / NSAID class interaction)',
  },
  {
    id: 'int-nitrate-pde5',
    pairA: ['nitroglycerin', 'isosorbide'],
    pairB: ['sildenafil', 'tadalafil', 'vardenafil'],
    severity: 'critical',
    title: 'Life-Threatening Blood Pressure Drop: Nitrate + PDE5 Inhibitor',
    detail: 'Nitrates combined with PDE5 inhibitors can cause sudden, fatal hypotension.',
    evidenceSource: 'FDA Contraindication Labeling',
  },
  {
    id: 'int-ace-kdiuretic',
    pairA: ['lisinopril', 'enalapril', 'ramipril', 'losartan'],
    pairB: ['spironolactone', 'eplerenone', 'triamterene'],
    severity: 'warning',
    title: 'Hyperkalemia Risk: ACE Inhibitor/ARB + Potassium-Sparing Diuretic',
    detail:
      'Concurrent use can elevate serum potassium and stress kidney function; clinician lab monitoring is advised.',
    evidenceSource: 'FDA Renal & Electrolyte Monitoring Guidance',
  },
  {
    id: 'int-opioid-sedative',
    pairA: ['oxycodone', 'hydrocodone', 'tramadol', 'morphine'],
    pairB: ['doxylamine', 'diphenhydramine', 'lorazepam', 'alprazolam', 'zolpidem'],
    severity: 'critical',
    title: 'CNS & Respiratory Depression Risk: Opioid + Sedating Agent',
    detail:
      'Combining opioid pain medications with sedating antihistamines or benzodiazepines increases oversedation and breathing suppression risk.',
    evidenceSource: 'FDA Boxed Warning (Opioid / CNS Depressant)',
  },
];
