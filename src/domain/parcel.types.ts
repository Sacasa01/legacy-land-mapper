export type LandCropType =
  | 'forest_pine'
  | 'forest_eucalyptus'
  | 'vineyard'
  | 'meadow'
  | 'orchard'
  | 'grain'
  | 'fruit_trees'
  | 'building'
  | 'scrubland'
  | 'other';

export type AreaUnit = 'ha' | 'ferrados' | 'sqm';

export type BaseMapLayerId = 'pnoa_satellite' | 'ign_topo';

export interface FerradoPreset {
  readonly id: string;
  readonly label: string;
  readonly region: string;
  readonly sqmPerFerrado: number;
}

export interface CropMetadata {
  readonly type: LandCropType;
  readonly label: string;
  readonly fillColor: string;
  readonly strokeColor: string;
  readonly textColor: string;
  readonly emoji: string;
}

export interface GeoJsonPolygonGeometry {
  readonly type: 'Polygon';
  readonly coordinates: readonly (readonly [number, number][])[];
}

export interface GeoJsonMultiPolygonGeometry {
  readonly type: 'MultiPolygon';
  readonly coordinates: readonly (readonly (readonly [number, number][])[])[];
}

export type GeoJsonParcelGeometry =
  | GeoJsonPolygonGeometry
  | GeoJsonMultiPolygonGeometry;

export interface ParcelPhoto {
  readonly id: string;
  readonly dataUrl: string;
  readonly createdAt: string;
  readonly caption?: string;
}

export interface Parcel {
  readonly id: string;
  readonly cadastralRef: string;
  readonly name: string;
  readonly cropType: LandCropType;
  readonly areaSqm: number;
  readonly municipality: string;
  readonly province: string;
  readonly geometry: GeoJsonParcelGeometry;
  readonly notes: string;
  readonly photos: ParcelPhoto[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UserPreferences {
  readonly id: 'default';
  readonly unit: AreaUnit;
  readonly ferradoPresetId: string;
  readonly ferradoSqm: number;
  readonly activeBaseLayer: BaseMapLayerId;
  readonly showCadastreOverlay: boolean;
  readonly cadastreOpacity: number;
}

export interface CadastreParcelResponse {
  readonly cadastralRef: string;
  readonly parcelRef14: string;
  readonly areaSqm: number;
  readonly municipality: string;
  readonly province: string;
  readonly geometry: GeoJsonParcelGeometry;
  readonly centroid: readonly [number, number];
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  id: 'default',
  unit: 'ferrados',
  ferradoPresetId: 'galicia_500',
  ferradoSqm: 500,
  activeBaseLayer: 'pnoa_satellite',
  showCadastreOverlay: true,
  cadastreOpacity: 0.75,
};

export const FERRADO_PRESETS: readonly FerradoPreset[] = [
  {
    id: 'lugo_436',
    label: '436 m²',
    region: 'Lugo / A Coruña interior',
    sqmPerFerrado: 436,
  },
  {
    id: 'galicia_500',
    label: '500 m²',
    region: 'Estándar Galicia (común)',
    sqmPerFerrado: 500,
  },
  {
    id: 'ferrol_528',
    label: '528 m²',
    region: 'Ferrolterra / Betanzos',
    sqmPerFerrado: 528,
  },
  {
    id: 'santiago_629',
    label: '629 m²',
    region: 'Santiago / Pontevedra / Ourense',
    sqmPerFerrado: 629,
  },
] as const;

export const CROP_CATALOG: Readonly<Record<LandCropType, CropMetadata>> = {
  forest_pine: {
    type: 'forest_pine',
    label: 'Pinar / Monte pino',
    fillColor: '#15803d',
    strokeColor: '#86efac',
    textColor: '#ffffff',
    emoji: '🌲',
  },
  forest_eucalyptus: {
    type: 'forest_eucalyptus',
    label: 'Eucaliptal',
    fillColor: '#0f766e',
    strokeColor: '#5eead4',
    textColor: '#ffffff',
    emoji: '🌳',
  },
  vineyard: {
    type: 'vineyard',
    label: 'Viñedo',
    fillColor: '#7e22ce',
    strokeColor: '#d8b4fe',
    textColor: '#ffffff',
    emoji: '🍇',
  },
  meadow: {
    type: 'meadow',
    label: 'Prado / Pasto',
    fillColor: '#65a30d',
    strokeColor: '#bef264',
    textColor: '#ffffff',
    emoji: '🌿',
  },
  orchard: {
    type: 'orchard',
    label: 'Huerta / Labradío',
    fillColor: '#ea580c',
    strokeColor: '#fdba74',
    textColor: '#ffffff',
    emoji: '🥕',
  },
  grain: {
    type: 'grain',
    label: 'Cereal / Maíz',
    fillColor: '#ca8a04',
    strokeColor: '#fde047',
    textColor: '#0f172a',
    emoji: '🌾',
  },
  fruit_trees: {
    type: 'fruit_trees',
    label: 'Frutales / Castaños',
    fillColor: '#dc2626',
    strokeColor: '#fca5a5',
    textColor: '#ffffff',
    emoji: '🍎',
  },
  building: {
    type: 'building',
    label: 'Casa / Galpón / Urbana',
    fillColor: '#2563eb',
    strokeColor: '#93c5fd',
    textColor: '#ffffff',
    emoji: '🏠',
  },
  scrubland: {
    type: 'scrubland',
    label: 'Tojal / Monte bajo',
    fillColor: '#92400e',
    strokeColor: '#fcd34d',
    textColor: '#ffffff',
    emoji: '🍂',
  },
  other: {
    type: 'other',
    label: 'Otros / Sin definir',
    fillColor: '#475569',
    strokeColor: '#cbd5e1',
    textColor: '#ffffff',
    emoji: '📍',
  },
};

export const CROP_LIST: readonly CropMetadata[] = Object.values(CROP_CATALOG);

export function inferCropTypeFromLegacyLabel(rawLabel: string): LandCropType {
  const normalized = rawLabel
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized in CROP_CATALOG) {
    return normalized as LandCropType;
  }
  if (normalized.includes('pino') || normalized.includes('pinar')) return 'forest_pine';
  if (normalized.includes('eucalipt')) return 'forest_eucalyptus';
  if (normalized.includes('vina') || normalized.includes('vinedo') || normalized.includes('uva')) {
    return 'vineyard';
  }
  if (normalized.includes('prado') || normalized.includes('pasto') || normalized.includes('hierba')) {
    return 'meadow';
  }
  if (normalized.includes('huert') || normalized.includes('labrad') || normalized.includes('horta')) {
    return 'orchard';
  }
  if (normalized.includes('cereal') || normalized.includes('maiz') || normalized.includes('trigo')) {
    return 'grain';
  }
  if (normalized.includes('frutal') || normalized.includes('castan') || normalized.includes('manzan')) {
    return 'fruit_trees';
  }
  if (
    normalized.includes('casa') ||
    normalized.includes('urban') ||
    normalized.includes('solar') ||
    normalized.includes('galpon') ||
    normalized.includes('edific')
  ) {
    return 'building';
  }
  if (
    normalized.includes('matorral') ||
    normalized.includes('monte') ||
    normalized.includes('tojal') ||
    normalized.includes('forest')
  ) {
    return 'scrubland';
  }
  return 'other';
}
