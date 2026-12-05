import { describe, expect, it } from 'vitest';
import {
  convertAreaFromSqm,
  ferradosToSqm,
  formatArea,
  getAllFormattedAreas,
  hectaresToSqm,
  sanitizeFerradoSqm,
  sqmToFerrados,
  sqmToHectares,
} from '@/domain/area-converter';

describe('area-converter', () => {
  it('converts m² to hectares and back accurately', () => {
    expect(sqmToHectares(10_000)).toBe(1);
    expect(sqmToHectares(2_500)).toBe(0.25);
    expect(hectaresToSqm(1.5)).toBe(15_000);
    expect(sqmToHectares(-50)).toBe(0);
  });

  it('converts m² to Galician ferrados across municipal presets', () => {
    expect(sqmToFerrados(5_000, 500)).toBe(10);
    expect(sqmToFerrados(4_360, 436)).toBeCloseTo(10, 5);
    expect(sqmToFerrados(6_290, 629)).toBeCloseTo(10, 5);
    expect(ferradosToSqm(4, 528)).toBe(2_112);
  });

  it('sanitizes invalid or extreme ferrado sizes safely', () => {
    expect(sanitizeFerradoSqm(0)).toBe(500);
    expect(sanitizeFerradoSqm(Number.NaN)).toBe(500);
    expect(sanitizeFerradoSqm(20)).toBe(100);
    expect(sanitizeFerradoSqm(9_999)).toBe(2_000);
  });

  it('converts and formats all three units cleanly', () => {
    expect(convertAreaFromSqm(10_000, 'ha')).toBe(1);
    expect(convertAreaFromSqm(10_000, 'ferrados', 500)).toBe(20);
    expect(convertAreaFromSqm(10_000, 'sqm')).toBe(10_000);

    const all = getAllFormattedAreas(5_000, 500);
    expect(all.ha).toContain('ha');
    expect(all.ferrados).toContain('ferr.');
    expect(all.sqm).toContain('m²');
    expect(formatArea(2_500, 'ferrados', 500)).toContain('5');
  });
});
