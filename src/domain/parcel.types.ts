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

export type ParcelSortOrder =
  | 'area_desc'
  | 'area_asc'
  | 'name_asc'
  | 'crop_group'
  | 'distance_asc';

export type MapLabelMode = 'auto' | 'always' | 'off';

export type CropIconKey =
  | 'tree_pine'
  | 'trees'
  | 'grape'
  | 'sprout'
  | 'carrot'
  | 'wheat'
  | 'apple'
  | 'house'
  | 'shrub'
  | 'map_pin';

export interface FerradoPreset {
  readonly id: string;
  readonly label: string;
  readonly region: string;
  readonly sqmPerFerrado: number;
}

export interface CropMetadata {
  readonly type: LandCropType;
  readonly label: string;
  readonly shortLabel: string;
  readonly iconKey: CropIconKey;
  readonly fillColor: string;
  readonly strokeColor: string;
  readonly softBg: string;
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
  readonly dimSatellite: boolean;
  readonly labelMode: MapLabelMode;
  readonly sortBy: ParcelSortOrder;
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
  showCadastreOverlay: false,
  cadastreOpacity: 0.45,
  dimSatellite: true,
  labelMode: 'auto',
  sortBy: 'area_desc',
};

export function normalizeUserPreferences(
  raw?: Partial<UserPreferences> | null,
): UserPreferences {
  return {
    ...DEFAULT_USER_PREFERENCES,
    ...(raw ?? {}),
    id: 'default',
  };
}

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
    shortLabel: 'Pinar',
    iconKey: 'tree_pine',
    fillColor: '#16a34a',
    strokeColor: '#86efac',
    softBg: '#dcfce7',
    textColor: '#14532d',
    emoji: '🌲',
  },
  forest_eucalyptus: {
    type: 'forest_eucalyptus',
    label: 'Eucaliptal',
    shortLabel: 'Eucaliptal',
    iconKey: 'trees',
    fillColor: '#0d9488',
    strokeColor: '#5eead4',
    softBg: '#ccfbf1',
    textColor: '#134e4a',
    emoji: '🌳',
  },
  vineyard: {
    type: 'vineyard',
    label: 'Viñedo',
    shortLabel: 'Viñedo',
    iconKey: 'grape',
    fillColor: '#9333ea',
    strokeColor: '#e9d5ff',
    softBg: '#f3e8ff',
    textColor: '#581c87',
    emoji: '🍇',
  },
  meadow: {
    type: 'meadow',
    label: 'Prado / Pasto',
    shortLabel: 'Prado',
    iconKey: 'sprout',
    fillColor: '#65a30d',
    strokeColor: '#d9f99d',
    softBg: '#ecfccb',
    textColor: '#365314',
    emoji: '🌿',
  },
  orchard: {
    type: 'orchard',
    label: 'Huerta / Labradío',
    shortLabel: 'Huerta',
    iconKey: 'carrot',
    fillColor: '#ea580c',
    strokeColor: '#fed7aa',
    softBg: '#ffedd5',
    textColor: '#7c2d12',
    emoji: '🥕',
  },
  grain: {
    type: 'grain',
    label: 'Cereal / Maíz',
    shortLabel: 'Cereal',
    iconKey: 'wheat',
    fillColor: '#ca8a04',
    strokeColor: '#fef08a',
    softBg: '#fef9c3',
    textColor: '#713f12',
    emoji: '🌾',
  },
  fruit_trees: {
    type: 'fruit_trees',
    label: 'Frutales / Castaños',
    shortLabel: 'Frutales',
    iconKey: 'apple',
    fillColor: '#dc2626',
    strokeColor: '#fecaca',
    softBg: '#fee2e2',
    textColor: '#7f1d1d',
    emoji: '🍎',
  },
  building: {
    type: 'building',
    label: 'Casa / Galpón / Urbana',
    shortLabel: 'Urbana',
    iconKey: 'house',
    fillColor: '#2563eb',
    strokeColor: '#bfdbfe',
    softBg: '#dbeafe',
    textColor: '#1e3a8a',
    emoji: '🏠',
  },
  scrubland: {
    type: 'scrubland',
    label: 'Monte bajo / Tojal',
    shortLabel: 'Monte bajo',
    iconKey: 'shrub',
    fillColor: '#b45309',
    strokeColor: '#fde68a',
    softBg: '#fef3c7',
    textColor: '#78350f',
    emoji: '🍂',
  },
  other: {
    type: 'other',
    label: 'Otros / Sin definir',
    shortLabel: 'Otros',
    iconKey: 'map_pin',
    fillColor: '#475569',
    strokeColor: '#e2e8f0',
    softBg: '#f1f5f9',
    textColor: '#1e293b',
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
