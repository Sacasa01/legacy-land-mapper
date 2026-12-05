'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Crosshair, Loader2, LocateFixed, MousePointerClick, X } from 'lucide-react';
import {
  CROP_CATALOG,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';
import { computeGeometryCentroid } from '@/infrastructure/cadastre/inspire-wfs-client';
import { MapLayerSwitcher } from './map-layer-switcher';

interface LandMapCanvasProps {
  readonly parcels: Parcel[];
  readonly selectedParcelId: string | null;
  readonly preferences: UserPreferences;
  readonly pickMode: boolean;
  readonly isPickingParcel: boolean;
  readonly onSelectParcel: (id: string) => void;
  readonly onMapPickCoords: (lat: number, lon: number) => void;
  readonly onTogglePickMode: (next: boolean) => void;
  readonly onChangePreferences: (patch: Partial<Omit<UserPreferences, 'id'>>) => void;
}

const PNOA_WMTS_TILES =
  'https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg';

const IGN_TOPO_WMTS_TILES =
  'https://www.ign.es/wmts/ign-base?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=IGNBaseTodo&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg';

const CATASTRO_WMS_TILES =
  'https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=Catastro&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}';

// Centro inicial en Galicia (zona rural con alta densidad minifundista)
const DEFAULT_CENTER: [number, number] = [-7.8662, 42.8805];
const DEFAULT_ZOOM = 13;

type MapGeoJsonData = Parameters<maplibregl.GeoJSONSource['setData']>[0];

function buildParcelsFeatureCollection(
  parcels: Parcel[],
  selectedParcelId: string | null,
): MapGeoJsonData {
  return {
    type: 'FeatureCollection',
    features: parcels.map((parcel) => {
      const meta = CROP_CATALOG[parcel.cropType];
      return {
        type: 'Feature' as const,
        id: parcel.id,
        properties: {
          id: parcel.id,
          name: parcel.name,
          fillColor: meta.fillColor,
          strokeColor: meta.strokeColor,
          selected: parcel.id === selectedParcelId ? 1 : 0,
        },
        geometry: parcel.geometry as unknown as {
          type: 'Polygon';
          coordinates: number[][][];
        },
      };
    }),
  };
}

function getParcelBounds(parcel: Parcel): maplibregl.LngLatBounds | null {
  const bounds = new maplibregl.LngLatBounds();
  let hasPoint = false;

  if (parcel.geometry.type === 'Polygon') {
    for (const ring of parcel.geometry.coordinates) {
      for (const pt of ring) {
        bounds.extend([pt[0], pt[1]]);
        hasPoint = true;
      }
    }
  } else {
    for (const polygon of parcel.geometry.coordinates) {
      for (const ring of polygon) {
        for (const pt of ring) {
          bounds.extend([pt[0], pt[1]]);
          hasPoint = true;
        }
      }
    }
  }

  return hasPoint ? bounds : null;
}

export function LandMapCanvas({
  parcels,
  selectedParcelId,
  preferences,
  pickMode,
  isPickingParcel,
  onSelectParcel,
  onMapPickCoords,
  onTogglePickMode,
  onChangePreferences,
}: LandMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const labelMarkersRef = useRef<maplibregl.Marker[]>([]);
  const gpsMarkerRef = useRef<maplibregl.Marker | null>(null);
  const pickModeRef = useRef(pickMode);
  const onSelectParcelRef = useRef(onSelectParcel);
  const onMapPickCoordsRef = useRef(onMapPickCoords);
  const [mapReady, setMapReady] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const hasAutoFittedRef = useRef(false);

  pickModeRef.current = pickMode;
  onSelectParcelRef.current = onSelectParcel;
  onMapPickCoordsRef.current = onMapPickCoords;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      maxZoom: 20,
      minZoom: 5,
      style: {
        version: 8,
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
            attribution: '© Dirección General del Catastro',
          },
        },
        layers: [
          {
            id: 'layer-pnoa',
            type: 'raster',
            source: 'pnoa',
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
            paint: { 'raster-opacity': 0.75 },
            layout: { visibility: 'visible' },
          },
        ],
      },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      map.addSource('parcels', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'parcels-fill',
        type: 'fill',
        source: 'parcels',
        paint: {
          'fill-color': ['get', 'fillColor'],
          'fill-opacity': ['case', ['==', ['get', 'selected'], 1], 0.58, 0.38],
        },
      });

      map.addLayer({
        id: 'parcels-outline',
        type: 'line',
        source: 'parcels',
        paint: {
          'line-color': ['case', ['==', ['get', 'selected'], 1], '#facc15', ['get', 'strokeColor']],
          'line-width': ['case', ['==', ['get', 'selected'], 1], 4, 2.5],
        },
      });

      map.on('click', (event) => {
        if (pickModeRef.current) {
          onMapPickCoordsRef.current(event.lngLat.lat, event.lngLat.lng);
          return;
        }

        const hits = map.queryRenderedFeatures(event.point, {
          layers: ['parcels-fill'],
        });
        const topFeature = hits[0];
        const parcelId = topFeature?.properties?.id;
        if (typeof parcelId === 'string') {
          onSelectParcelRef.current(parcelId);
        }
      });

      map.on('mouseenter', 'parcels-fill', () => {
        if (!pickModeRef.current) {
          map.getCanvas().style.cursor = 'pointer';
        }
      });

      map.on('mouseleave', 'parcels-fill', () => {
        map.getCanvas().style.cursor = pickModeRef.current ? 'crosshair' : '';
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      labelMarkersRef.current.forEach((marker) => marker.remove());
      labelMarkersRef.current = [];
      gpsMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sincronizar cursor al activar/desactivar modo toque en mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.getCanvas().style.cursor = pickMode ? 'crosshair' : '';
  }, [pickMode, mapReady]);

  // Sincronizar visibilidad y opacidad de capas oficiales
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    map.setLayoutProperty(
      'layer-pnoa',
      'visibility',
      preferences.activeBaseLayer === 'pnoa_satellite' ? 'visible' : 'none',
    );
    map.setLayoutProperty(
      'layer-ign-topo',
      'visibility',
      preferences.activeBaseLayer === 'ign_topo' ? 'visible' : 'none',
    );
    map.setLayoutProperty(
      'layer-catastro',
      'visibility',
      preferences.showCadastreOverlay ? 'visible' : 'none',
    );
    map.setPaintProperty('layer-catastro', 'raster-opacity', preferences.cadastreOpacity);
  }, [
    preferences.activeBaseLayer,
    preferences.showCadastreOverlay,
    preferences.cadastreOpacity,
    mapReady,
  ]);

  // Actualizar polígonos GeoJSON y etiquetas flotantes de cada finca
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const source = map.getSource('parcels') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(buildParcelsFeatureCollection(parcels, selectedParcelId));
    }

    labelMarkersRef.current.forEach((marker) => marker.remove());
    labelMarkersRef.current = [];

    const updateLabelVisibility = () => {
      const showLabels = map.getZoom() >= 13.5;
      labelMarkersRef.current.forEach((marker) => {
        marker.getElement().style.display = showLabels ? 'flex' : 'none';
      });
    };

    for (const parcel of parcels) {
      const meta = CROP_CATALOG[parcel.cropType];
      const centroid = computeGeometryCentroid(parcel.geometry);

      const el = document.createElement('button');
      el.type = 'button';
      el.className =
        'items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold shadow-md transition-transform hover:scale-105';
      el.style.backgroundColor =
        parcel.id === selectedParcelId ? '#facc15' : 'rgba(15, 23, 42, 0.88)';
      el.style.color = parcel.id === selectedParcelId ? '#0f172a' : '#ffffff';
      el.style.borderColor =
        parcel.id === selectedParcelId ? '#fef08a' : meta.strokeColor;
      el.textContent = `${meta.emoji} ${parcel.name}`;
      el.addEventListener('click', (event) => {
        event.stopPropagation();
        if (!pickModeRef.current) {
          onSelectParcelRef.current(parcel.id);
        }
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([centroid[0], centroid[1]])
        .addTo(map);
      labelMarkersRef.current.push(marker);
    }

    updateLabelVisibility();
    map.on('zoomend', updateLabelVisibility);

    if (!hasAutoFittedRef.current && parcels.length > 0) {
      const allBounds = new maplibregl.LngLatBounds();
      for (const parcel of parcels) {
        const b = getParcelBounds(parcel);
        if (b) allBounds.extend(b);
      }
      if (!allBounds.isEmpty()) {
        map.fitBounds(allBounds, { padding: 72, maxZoom: 17, duration: 700 });
        hasAutoFittedRef.current = true;
      }
    }

    return () => {
      map.off('zoomend', updateLabelVisibility);
    };
  }, [parcels, selectedParcelId, mapReady]);

  // Volar suavemente hacia la finca seleccionada
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedParcelId) return;

    const selected = parcels.find((item) => item.id === selectedParcelId);
    if (!selected) return;

    const bounds = getParcelBounds(selected);
    if (bounds) {
      map.fitBounds(bounds, { padding: 90, maxZoom: 18, duration: 650 });
    }
  }, [selectedParcelId, parcels, mapReady]);

  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('Tu navegador no soporta ubicación GPS.');
      return;
    }

    setGpsStatus('locating');
    setGpsMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const map = mapRef.current;
        if (map) {
          map.flyTo({ center: [longitude, latitude], zoom: 17, duration: 900 });

          gpsMarkerRef.current?.remove();
          const dot = document.createElement('div');
          dot.className =
            'h-5 w-5 rounded-full border-4 border-white bg-sky-500 shadow-lg ring-4 ring-sky-400/40';
          gpsMarkerRef.current = new maplibregl.Marker({ element: dot })
            .setLngLat([longitude, latitude])
            .addTo(map);
        }
        setGpsStatus('idle');
      },
      () => {
        setGpsStatus('error');
        setGpsMessage('No se pudo obtener tu posición GPS. Revisa los permisos.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Banner visible al activar el modo de toque en mapa */}
      {pickMode && (
        <div className="absolute left-1/2 top-4 z-30 flex w-[92%] max-w-lg -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950 shadow-2xl">
          <div className="flex items-center gap-2.5">
            {isPickingParcel ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-amber-700" />
            ) : (
              <Crosshair className="h-5 w-5 shrink-0 text-amber-700" />
            )}
            <p className="text-sm font-bold leading-snug">
              {isPickingParcel
                ? 'Consultando parcela en el Catastro…'
                : 'Toca sobre tu parcela en el mapa para cargarla automáticamente'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onTogglePickMode(false)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-200 text-amber-950 hover:bg-amber-300"
            aria-label="Cancelar modo selección en mapa"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {gpsMessage && (
        <div className="absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-xl bg-rose-900/95 px-4 py-2.5 text-sm font-semibold text-white shadow-lg">
          {gpsMessage}
        </div>
      )}

      {/* Controles táctiles flotantes (esquina superior derecha del mapa) */}
      <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2.5">
        <MapLayerSwitcher preferences={preferences} onChange={onChangePreferences} />

        <button
          type="button"
          onClick={() => onTogglePickMode(!pickMode)}
          aria-label={pickMode ? 'Cancelar selección en mapa' : 'Añadir tocando parcela'}
          className={`flex min-h-12 items-center gap-2 rounded-2xl border px-4 text-sm font-bold shadow-lg transition-colors ${
            pickMode
              ? 'border-amber-500 bg-amber-400 text-slate-950'
              : 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
          }`}
        >
          <MousePointerClick className="h-5 w-5" />
          <span className="hidden sm:inline">
            {pickMode ? 'Tocando mapa…' : 'Añadir tocando parcela'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleLocateUser}
          disabled={gpsStatus === 'locating'}
          className="flex min-h-12 items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 text-sm font-bold text-slate-900 shadow-lg backdrop-blur hover:bg-white disabled:opacity-60"
          title="Ir a mi ubicación GPS actual"
        >
          {gpsStatus === 'locating' ? (
            <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
          ) : (
            <LocateFixed className="h-5 w-5 text-sky-600" />
          )}
          <span className="hidden sm:inline">Mi ubicación GPS</span>
        </button>
      </div>
    </div>
  );
}
