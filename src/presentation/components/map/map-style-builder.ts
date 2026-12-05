import type maplibregl from 'maplibre-gl';
import {
  CROP_CATALOG,
  type AreaUnit,
  type MapLabelMode,
  type Parcel,
} from '@/domain/parcel.types';
import { formatArea, sanitizeFerradoSqm, SQM_PER_HECTARE } from '@/domain/area-converter';
import { findParcelVisualAnchor } from '@/domain/parcel-geometry';

export const PNOA_WMTS_TILES =
  'https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg';

export const IGN_TOPO_WMTS_TILES =
  'https://www.ign.es/wmts/ign-base?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=IGNBaseTodo&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg';

export const CATASTRO_WMS_TILES =
  'https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=Catastro&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}';

// Glifos SDF abiertos de MapLibre sobre HTTPS (obligatorios para capas symbol nativas en GPU)
export const MAPLIBRE_GLYPHS_URL =
  'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf';

export type MapGeoJsonData = Parameters<maplibregl.GeoJSONSource['setData']>[0];

export function buildBaseMapStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    glyphs: MAPLIBRE_GLYPHS_URL,
    sources: {
      pnoa: {
        type: 'raster',
        tiles: [PNOA_WMTS_TILES],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© IGN España — PNOA',
      },
      ign_topo: {
        type: 'raster',
        tiles: [IGN_TOPO_WMTS_TILES],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© IGN España — Cartografía Base',
      },
      catastro: {
        type: 'raster',
        tiles: [CATASTRO_WMS_TILES],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© D.G. del Catastro',
      },
    },
    layers: [
      {
        id: 'layer-pnoa',
        type: 'raster',
        source: 'pnoa',
        paint: {
          'raster-saturation': -0.22,
          'raster-brightness-max': 0.88,
        },
        layout: { visibility: 'visible' },
      },
      {
        id: 'layer-ign-topo',
        type: 'raster',
        source: 'ign_topo',
        layout: { visibility: 'none' },
      },
      {
        id: 'layer-catastro',
        type: 'raster',
        source: 'catastro',
        minzoom: 14,
        paint: { 'raster-opacity': 0.45 },
        layout: { visibility: 'none' },
      },
    ],
  };
}

export function buildParcelsPolygonGeoJson(
  parcels: readonly Parcel[],
  selectedParcelId: string | null,
  highlightedIds: ReadonlySet<string> | null,
): MapGeoJsonData {
  return {
    type: 'FeatureCollection',
    features: parcels.map((parcel) => {
      const meta = CROP_CATALOG[parcel.cropType];
      const isDimmed = highlightedIds !== null && !highlightedIds.has(parcel.id) ? 1 : 0;
      return {
        type: 'Feature' as const,
        properties: {
          id: parcel.id,
          name: parcel.name,
          cropType: parcel.cropType,
          areaSqm: parcel.areaSqm,
          fillColor: meta.fillColor,
          strokeColor: meta.strokeColor,
          selected: parcel.id === selectedParcelId ? 1 : 0,
          dimmed: isDimmed,
        },
        geometry: parcel.geometry as unknown as {
          type: 'Polygon';
          coordinates: number[][][];
        },
      };
    }),
  };
}

export function buildParcelAnchorsGeoJson(
  parcels: readonly Parcel[],
  unit: AreaUnit,
  ferradoSqm: number,
  highlightedIds: ReadonlySet<string> | null,
): MapGeoJsonData {
  const visibleParcels =
    highlightedIds !== null
      ? parcels.filter((parcel) => highlightedIds.has(parcel.id))
      : parcels;

  return {
    type: 'FeatureCollection',
    features: visibleParcels.map((parcel) => {
      const meta = CROP_CATALOG[parcel.cropType];
      const anchor = findParcelVisualAnchor(parcel.geometry, parcel.areaSqm);
      return {
        type: 'Feature' as const,
        properties: {
          id: parcel.id,
          name: parcel.name,
          areaSqm: parcel.areaSqm,
          formattedArea: formatArea(parcel.areaSqm, unit, ferradoSqm),
          minLabelZoom: anchor.minLabelZoom,
          isMicro: anchor.inscribedRadiusMeters < 10 ? 1 : 0,
          fillColor: meta.fillColor,
          strokeColor: meta.strokeColor,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [anchor.point[0], anchor.point[1]],
        },
      };
    }),
  };
}

/**
 * Expresión MapLibre que calcula y formatea dinámicamente la superficie sumada de cada cluster
 * en la unidad activa (Ferrados con el tamaño local exacto, Hectáreas o m²).
 */
export function buildClusterLabelExpression(
  unit: AreaUnit,
  ferradoSqm: number,
): maplibregl.ExpressionSpecification {
  const divisor =
    unit === 'ha'
      ? SQM_PER_HECTARE
      : unit === 'ferrados'
        ? sanitizeFerradoSqm(ferradoSqm)
        : 1;
  const precisionFactor = unit === 'sqm' ? 1 : 10;
  const suffix = unit === 'ha' ? ' ha' : unit === 'ferrados' ? ' ferr.' : ' m²';

  const roundedAreaExpr: maplibregl.ExpressionSpecification = [
    '/',
    ['round', ['*', ['/', ['get', 'totalAreaSqm'], divisor], precisionFactor]],
    precisionFactor,
  ];

  return [
    'format',
    ['concat', ['to-string', ['get', 'point_count']], ' fincas'],
    { 'font-scale': 1.05 },
    '\n',
    {},
    ['concat', ['to-string', roundedAreaExpr], suffix],
    { 'font-scale': 0.85, 'text-color': '#bbf7d0' },
  ];
}

export function buildParcelLabelOpacityExpression(
  labelMode: MapLabelMode,
): maplibregl.ExpressionSpecification | number {
  if (labelMode === 'off') return 0;
  if (labelMode === 'always') {
    return ['step', ['zoom'], 0, 14, 1];
  }
  // MapLibre exige ['zoom'] como entrada de nivel superior en step/interpolate
  return [
    'step',
    ['zoom'],
    0,
    15.2,
    ['case', ['<=', ['get', 'minLabelZoom'], 15.2], 1, 0],
    16.0,
    ['case', ['<=', ['get', 'minLabelZoom'], 16.0], 1, 0],
    16.8,
    ['case', ['<=', ['get', 'minLabelZoom'], 16.8], 1, 0],
    17.7,
    1,
  ];
}
