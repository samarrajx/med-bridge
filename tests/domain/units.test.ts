import { describe, expect, it } from 'vitest';
import {
  computeDailyMg,
  convertToMg,
  deterministicExtractMedsFromText,
  normalizeDoseUnit,
  normalizeDrugKey,
} from '@/domain/units';

describe('domain/units', () => {
  it('normalizes known unit aliases and rejects unknown units', () => {
    expect(normalizeDoseUnit('MG')).toBe('mg');
    expect(normalizeDoseUnit('milligrams')).toBe('mg');
    expect(normalizeDoseUnit('ug')).toBe('mcg');
    expect(normalizeDoseUnit('grams')).toBe('g');
    expect(normalizeDoseUnit('mL.')).toBe('ml');
    expect(normalizeDoseUnit('puffs')).toBe('unknown');
    expect(normalizeDoseUnit(null)).toBe('unknown');
  });

  it('converts mg, mcg, and g accurately while returning null for invalid or volume units', () => {
    expect(convertToMg(500, 'mg')).toBe(500);
    expect(convertToMg(500, 'mcg')).toBe(0.5);
    expect(convertToMg(1.5, 'g')).toBe(1500);
    expect(convertToMg(30, 'ml')).toBeNull();
    expect(convertToMg(0, 'mg')).toBeNull();
    expect(convertToMg(-10, 'mg')).toBeNull();
    expect(convertToMg(Number.NaN, 'mg')).toBeNull();
  });

  it('computes daily mg totals and handles missing frequency or invalid numbers', () => {
    expect(computeDailyMg(500, 'mg', 4)).toBe(2000);
    expect(computeDailyMg(250, 'mcg', 2)).toBe(0.5);
    expect(computeDailyMg(500, 'mg', 0)).toBeNull();
    expect(computeDailyMg(500, 'mg', null)).toBeNull();
    expect(computeDailyMg(null, 'mg', 2)).toBeNull();
  });

  it('normalizes drug keys by stripping parenthetical brand aliases and punctuation', () => {
    expect(normalizeDrugKey(' Acetaminophen (Tylenol) 500mg! ')).toBe('acetaminophen 500mg');
    expect(normalizeDrugKey('  Eliquis  ')).toBe('eliquis');
  });

  it('extracts candidate medications and frequencies deterministically from messy text', () => {
    const meds = deterministicExtractMedsFromText(
      'Mom took Tylenol 500mg 4 times a day, plus Eliquis 5mg twice daily and Ibuprofen.',
    );
    expect(meds.map((m) => m.normalizedName)).toEqual(['tylenol', 'eliquis', 'ibuprofen']);
    expect(meds[0]?.doseValue).toBe(500);
    expect(meds[0]?.dosesPerDay).toBe(4);
    expect(meds[1]?.dosesPerDay).toBe(2);
    expect(meds[2]?.doseValue).toBeNull();
    expect(meds[2]?.confidence).toBe('low');
  });

  it('returns empty array for empty or whitespace-only text', () => {
    expect(deterministicExtractMedsFromText('   ')).toEqual([]);
  });

  it('parses word-based frequencies such as twice today and three times today', () => {
    const meds = deterministicExtractMedsFromText(
      'She took Advil 400mg three times today and NyQuil 30ml twice today.',
    );
    expect(meds[0]?.dosesPerDay).toBe(3);
    expect(meds[1]?.dosesPerDay).toBe(2);
  });
});
