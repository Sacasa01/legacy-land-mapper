import { describe, expect, it } from 'vitest';
import {
  computeMinLabelZoom,
  distanceMetersToParcel,
  findParcelVisualAnchor,
  geometryToSvgPath,
  isPointInParcel,
} from '@/domain/parcel-geometry';
import type { GeoJsonPolygonGeometry } from '@/domain/parcel.types';

// Polígono en forma de "L" cuyo centroide de vértices cae FUERA del polígono
const L_SHAPED_PARCEL: GeoJsonPolygonGeometry = {
  type: 'Polygon',
  coordinates: [
    [
      [-8.0, 43.0],
      [-7.99, 43.0],
      [-7.99, 43.002],
      [-7.998, 43.002],
      [-7.998, 43.01],
      [-8.0, 43.01],
      [-8.0, 43.0],
    ],
  ],
};

describe('parcel-geometry', () => {
  it('detects interior vs exterior points accurately on L-shaped parcels', () => {
    expect(isPointInParcel(-7.999, 43.005, L_SHAPED_PARCEL)).toBe(true);
    expect(isPointInParcel(-7.992, 43.008, L_SHAPED_PARCEL)).toBe(false);
  });

  it('places Pole of Inaccessibility strictly inside an L-shaped parcel', () => {
    const anchor = findParcelVisualAnchor(L_SHAPED_PARCEL, 4_000);
    expect(isPointInParcel(anchor.point[0], anchor.point[1], L_SHAPED_PARCEL)).toBe(true);
    expect(anchor.inscribedRadiusMeters).toBeGreaterThan(20);
  });

  it('assigns higher minLabelZoom to narrow micro-parcels than large estates', () => {
    const largeZoom = computeMinLabelZoom(30, 12_000);
    const microZoom = computeMinLabelZoom(4, 300);
    expect(microZoom).toBeGreaterThan(largeZoom);
    expect(microZoom).toBeGreaterThanOrEqual(17.5);
  });

  it('returns 0m distance when user GPS is inside the parcel', () => {
    expect(distanceMetersToParcel(-7.999, 43.005, L_SHAPED_PARCEL)).toBe(0);
    expect(distanceMetersToParcel(-7.98, 43.02, L_SHAPED_PARCEL)).toBeGreaterThan(1_000);
  });

  it('generates a closed normalized SVG path from GeoJSON geometry', () => {
    const path = geometryToSvgPath(L_SHAPED_PARCEL, 80, 80, 8);
    expect(path.startsWith('M')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
  });
});
