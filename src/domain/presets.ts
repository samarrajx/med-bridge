import type { IntakePreset } from './types';

/**
 * Three realistic messy caregiver intake scenarios covering emergency bleeding risk,
 * hidden duplicate active ingredient overdose, and routine polypharmacy reconciliation.
 */
export const INTAKE_PRESETS: ReadonlyArray<IntakePreset> = [
  {
    id: 'preset-bleeding-risk',
    title: 'ER Urgent: Blood Thinner + Knee Pain Pill + Dizziness',
    personaTag: 'Caregiver (Elderly Parent)',
    messyText:
      'Mom (74 yrs, allergic to penicillin) has been taking Eliquis 5mg twice a day after her hospital discharge. This morning her knee hurt so she took Advil 400mg three times today and also took an aspirin 325mg. Now she feels very dizzy and saw dark tarry stool. Should I give her evening Eliquis?',
    simulatedImageCaption:
      'Prescription bottles in bag: Apixaban (Eliquis) 5mg BID + OTC Ibuprofen (Advil) 400mg.',
  },
  {
    id: 'preset-hidden-acetaminophen',
    title: 'Hidden Overdose: Cold Syrup + Pain Pills Stack',
    personaTag: 'Home Caregiver',
    messyText:
      'Dad (68) has a bad flu and fever. Discharge sheet says Percocet (oxycodone/acetaminophen) 325mg every 6 hours (4 times a day). On top of that he took Tylenol 500mg 4 times a day and NyQuil 30ml twice today for cough. He seems unusually drowsy.',
    simulatedImageCaption:
      'Kitchen counter bottles: Tylenol Extra Strength 500mg, NyQuil Cold & Flu, Percocet discharge sheet.',
  },
  {
    id: 'preset-bp-reconciliation',
    title: 'Clinic Prep: Blood Pressure & Diabetes Bag Cleanup',
    personaTag: 'Adult Child Before Clinic Visit',
    messyText:
      'Bringing grandma (79) for her checkup. Her messy pill organizer has Lisinopril 20mg once daily, Spironolactone 25mg once daily, and Metformin 500mg twice daily. No chest pain or dizziness, just want a clean medication schedule and safety check for her doctor.',
    simulatedImageCaption: 'Weekly pill organizer + faded clinic printout.',
  },
];
