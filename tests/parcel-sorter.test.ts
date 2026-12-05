import { describe, expect, it } from 'vitest';
import {
  computePortfolioStats,
  formatDistanceLabel,
  sortParcels,
} from '@/domain/parcel-sorter';
import { formatSecondaryAreas } from '@/domain/area-converter';
import type { Parcel } from '@/domain/parcel.types';

function makeParcel(overrides: Partial<Parcel> & { id: string; name: string; areaSqm: number }): Parcel {
  return {
    cadastralRef: '15001A00100001',
    cropType: 'forest_pine',
    municipality: 'Abegondo',
    province: 'A Coruña',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-8.28, 43.22],
          [-8.27, 43.22],
          [-8.27, 43.23],
          [-8.28, 43.22],
        ],
      ],
    },
    notes: '',
    photos: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('parcel-sorter & portfolio-stats', () => {
  const sample: Parcel[] = [
    makeParcel({ id: '1', name: 'Huerta 2', areaSqm: 800, cropType: 'orchard' }),
    makeParcel({ id: '2', name: 'Monte Grande', areaSqm: 12_000, cropType: 'forest_eucalyptus' }),
    makeParcel({ id: '3', name: 'Huerta 10', areaSqm: 3_200, cropType: 'orchard' }),
  ];

  it('sorts largest parcels first by default (area_desc)', () => {
    const sorted = sortParcels(sample, 'area_desc');
    expect(sorted.map((p) => p.id)).toEqual(['2', '3', '1']);
  });

  it('sorts smallest first (area_asc) and natural Spanish alphabetical (name_asc)', () => {
    expect(sortParcels(sample, 'area_asc').map((p) => p.id)).toEqual(['1', '3', '2']);
    expect(sortParcels(sample, 'name_asc').map((p) => p.name)).toEqual([
      'Huerta 2',
      'Huerta 10',
      'Monte Grande',
    ]);
  });

  it('groups by crop ranked by total crop area, and largest-first inside each group', () => {
    const grouped = sortParcels(sample, 'crop_group');
    expect(grouped.map((p) => p.id)).toEqual(['2', '3', '1']);
  });

  it('computes portfolio stats with exact totals and percentages', () => {
    const stats = computePortfolioStats(sample);
    expect(stats.totalCount).toBe(3);
    expect(stats.totalAreaSqm).toBe(16_000);
    expect(stats.maxParcelAreaSqm).toBe(12_000);
    expect(stats.byCrop[0]?.cropType).toBe('forest_eucalyptus');
    expect(stats.byCrop[0]?.percentage).toBeCloseTo(75, 5);
    expect(stats.byCrop[1]?.cropType).toBe('orchard');
    expect(stats.byCrop[1]?.percentage).toBeCloseTo(25, 5);
  });

  it('formats secondary areas and GPS distances cleanly', () => {
    const secondary = formatSecondaryAreas(5_000, 'ferrados', 500);
    expect(secondary).toContain('ha');
    expect(secondary).toContain('m²');
    expect(secondary).not.toContain('ferr.');

    expect(formatDistanceLabel(0)).toBe('Estás dentro');
    expect(formatDistanceLabel(240)).toBe('a 240 m');
    expect(formatDistanceLabel(1_850)).toContain('km');
  });
});
