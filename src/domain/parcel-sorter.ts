import type {
  LandCropType,
  Parcel,
  ParcelSortOrder,
} from './parcel.types';
import { distanceMetersToParcel } from './parcel-geometry';

export interface CropStatEntry {
  readonly cropType: LandCropType;
  readonly count: number;
  readonly areaSqm: number;
  readonly percentage: number;
}

export interface PortfolioStats {
  readonly totalCount: number;
  readonly totalAreaSqm: number;
  readonly maxParcelAreaSqm: number;
  readonly byCrop: readonly CropStatEntry[];
}

export interface GeoPoint {
  readonly lon: number;
  readonly lat: number;
}

const spanishCollator = new Intl.Collator('es', {
  sensitivity: 'base',
  numeric: true,
});

export function computePortfolioStats(parcels: readonly Parcel[]): PortfolioStats {
  let totalAreaSqm = 0;
  let maxParcelAreaSqm = 0;
  const cropMap = new Map<LandCropType, { count: number; areaSqm: number }>();

  for (const parcel of parcels) {
    totalAreaSqm += parcel.areaSqm;
    if (parcel.areaSqm > maxParcelAreaSqm) {
      maxParcelAreaSqm = parcel.areaSqm;
    }
    const existing = cropMap.get(parcel.cropType) ?? { count: 0, areaSqm: 0 };
    cropMap.set(parcel.cropType, {
      count: existing.count + 1,
      areaSqm: existing.areaSqm + parcel.areaSqm,
    });
  }

  const byCrop: CropStatEntry[] = Array.from(cropMap.entries())
    .map(([cropType, stats]) => ({
      cropType,
      count: stats.count,
      areaSqm: stats.areaSqm,
      percentage: totalAreaSqm > 0 ? (stats.areaSqm / totalAreaSqm) * 100 : 0,
    }))
    .sort((a, b) => b.areaSqm - a.areaSqm);

  return {
    totalCount: parcels.length,
    totalAreaSqm,
    maxParcelAreaSqm,
    byCrop,
  };
}

export function sortParcels(
  parcels: readonly Parcel[],
  sortBy: ParcelSortOrder = 'area_desc',
  userLocation?: GeoPoint | null,
): Parcel[] {
  const copy = [...parcels];

  switch (sortBy) {
    case 'area_desc':
      return copy.sort(
        (a, b) => b.areaSqm - a.areaSqm || spanishCollator.compare(a.name, b.name),
      );
    case 'area_asc':
      return copy.sort(
        (a, b) => a.areaSqm - b.areaSqm || spanishCollator.compare(a.name, b.name),
      );
    case 'name_asc':
      return copy.sort(
        (a, b) => spanishCollator.compare(a.name, b.name) || b.areaSqm - a.areaSqm,
      );
    case 'crop_group': {
      // Ordenar grupos de cultivo por superficie total descendente, y dentro de cada cultivo de mayor a menor
      const stats = computePortfolioStats(copy);
      const cropRank = new Map<LandCropType, number>();
      stats.byCrop.forEach((entry, idx) => cropRank.set(entry.cropType, idx));
      return copy.sort((a, b) => {
        const rankDiff = (cropRank.get(a.cropType) ?? 99) - (cropRank.get(b.cropType) ?? 99);
        if (rankDiff !== 0) return rankDiff;
        return b.areaSqm - a.areaSqm || spanishCollator.compare(a.name, b.name);
      });
    }
    case 'distance_asc': {
      if (!userLocation) {
        return sortParcels(copy, 'area_desc');
      }
      const distCache = new Map<string, number>();
      for (const parcel of copy) {
        distCache.set(
          parcel.id,
          distanceMetersToParcel(userLocation.lon, userLocation.lat, parcel.geometry),
        );
      }
      return copy.sort(
        (a, b) =>
          (distCache.get(a.id) ?? Infinity) - (distCache.get(b.id) ?? Infinity) ||
          b.areaSqm - a.areaSqm,
      );
    }
  }
}

export function formatDistanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters === 0) return 'Estás dentro';
  if (meters < 1_000) return `a ${Math.round(meters)} m`;
  return `a ${(meters / 1_000).toLocaleString('es-ES', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`;
}
