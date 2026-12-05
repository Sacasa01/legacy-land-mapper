'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Crosshair,
  Loader2,
  LocateFixed,
  Maximize2,
  MousePointerClick,
  Navigation,
  X,
} from 'lucide-react';
import type { Parcel, UserPreferences } from '@/domain/parcel.types';
import {
  findParcelVisualAnchor,
  getParcelBoundingBox,
  isPointInParcel,
} from '@/domain/parcel-geometry';
import type { GeoPoint } from '@/domain/parcel-sorter';
import { formatArea } from '@/domain/area-converter';
import { prefersReducedMotion } from '@/presentation/motion/gsap-setup';
import { MapLayerSwitcher } from './map-layer-switcher';
import {
  buildBaseMapStyle,
  buildClusterLabelExpression,
  buildParcelAnchorsGeoJson,
  buildParcelLabelOpacityExpression,
  buildParcelsPolygonGeoJson,
} from './map-style-builder';
import {
  ParcelDisambiguationCard,
  ParcelHoverCard,
} from './parcel-callout-card';

export interface SafeMapPadding {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

interface LandMapCanvasProps {
  readonly parcels: Parcel[];
  readonly selectedParcelId: string | null;
  readonly hoveredParcelId: string | null;
  readonly highlightedIds: ReadonlySet<string> | null;
  readonly preferences: UserPreferences;
  readonly pickMode: boolean;
  readonly isPickingParcel: boolean;
  readonly safePadding: SafeMapPadding;
  readonly canHover: boolean;
  readonly onSelectParcel: (id: string) => void;
  readonly onHoverParcel: (id: string | null) => void;
  readonly onMapPickCoords: (lat: number, lon: number) => void;
  readonly onTogglePickMode: (next: boolean) => void;
  readonly onChangePreferences: (patch: Partial<Omit<UserPreferences, 'id'>>) => void;
  readonly onUserLocationChange?: (location: GeoPoint | null) => void;
}

const DEFAULT_CENTER: [number, number] = [-7.8662, 42.8805];
const DEFAULT_ZOOM = 13;
const TOUCH_TOLERANCE_PX = 14; // Caja táctil de 28×28 px para facilitar toques en leiras estrechas

function getParcelLngLatBounds(parcel: Parcel): maplibregl.LngLatBounds | null {
  const bbox = getParcelBoundingBox(parcel.geometry);
  if (!bbox) return null;
  return new maplibregl.LngLatBounds([bbox.minLon, bbox.minLat], [bbox.maxLon, bbox.maxLat]);
}

export function LandMapCanvas({
  parcels,
  selectedParcelId,
  hoveredParcelId,
  highlightedIds,
  preferences,
  pickMode,
  isPickingParcel,
  safePadding,
  canHover,
  onSelectParcel,
  onHoverParcel,
  onMapPickCoords,
  onTogglePickMode,
  onChangePreferences,
  onUserLocationChange,
}: LandMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const gpsMarkerRef = useRef<maplibregl.Marker | null>(null);
  const selectedCalloutMarkerRef = useRef<maplibregl.Marker | null>(null);
  const prevHoverIdRef = useRef<string | null>(null);
  const hasAutoFittedRef = useRef(false);

  const pickModeRef = useRef(pickMode);
  const canHoverRef = useRef(canHover);
  const parcelsRef = useRef(parcels);
  const safePaddingRef = useRef(safePadding);
  const onSelectParcelRef = useRef(onSelectParcel);
  const onHoverParcelRef = useRef(onHoverParcel);
  const onMapPickCoordsRef = useRef(onMapPickCoords);

  const [mapReady, setMapReady] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [insideParcelName, setInsideParcelName] = useState<string | null>(null);
  const [hoverCard, setHoverCard] = useState<{
    parcelId: string;
    x: number;
    y: number;
  } | null>(null);
  const [disambiguationIds, setDisambiguationIds] = useState<string[]>([]);

  pickModeRef.current = pickMode;
  canHoverRef.current = canHover;
  parcelsRef.current = parcels;
  safePaddingRef.current = safePadding;
  onSelectParcelRef.current = onSelectParcel;
  onHoverParcelRef.current = onHoverParcel;
  onMapPickCoordsRef.current = onMapPickCoords;

  const parcelById = useMemo(() => {
    const map = new Map<string, Parcel>();
    for (const p of parcels) map.set(p.id, p);
    return map;
  }, [parcels]);

  const fitAllParcels = useCallback(() => {
    const map = mapRef.current;
    const list =
      highlightedIds !== null
        ? parcelsRef.current.filter((p) => highlightedIds.has(p.id))
        : parcelsRef.current;
    if (!map || list.length === 0) return;

    const allBounds = new maplibregl.LngLatBounds();
    for (const parcel of list) {
      const b = getParcelLngLatBounds(parcel);
      if (b) allBounds.extend(b);
    }

    if (!allBounds.isEmpty()) {
      map.fitBounds(allBounds, {
        padding: safePaddingRef.current,
        maxZoom: 16.5,
        duration: prefersReducedMotion() ? 0 : 650,
      });
    }
  }, [highlightedIds]);

  // Inicialización única de MapLibre GL con capas 100% GPU (sin DOM markers para etiquetas)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      maxZoom: 20,
      minZoom: 5,
      style: buildBaseMapStyle(),
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      // Fuente de polígonos con promoteId: 'id' para soportar feature-state con UUIDs string
      map.addSource('parcels', {
        type: 'geojson',
        promoteId: 'id',
        data: { type: 'FeatureCollection', features: [] },
      });

      // Fuente de puntos interiores (Pole of Inaccessibility) con clustering nativo GPU
      map.addSource('parcel-anchors', {
        type: 'geojson',
        cluster: true,
        clusterMaxZoom: 12,
        clusterRadius: 58,
        clusterProperties: {
          totalAreaSqm: ['+', ['get', 'areaSqm']],
        },
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'parcels-fill',
        type: 'fill',
        source: 'parcels',
        minzoom: 11.5,
        paint: {
          'fill-color': ['get', 'fillColor'],
          'fill-opacity': [
            'case',
            ['==', ['get', 'selected'], 1],
            0.66,
            ['boolean', ['feature-state', 'hover'], false],
            0.6,
            ['==', ['get', 'dimmed'], 1],
            0.12,
            0.4,
          ],
        },
      });

      map.addLayer({
        id: 'parcels-outline',
        type: 'line',
        source: 'parcels',
        minzoom: 11.5,
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'selected'], 1],
            '#facc15',
            ['boolean', ['feature-state', 'hover'], false],
            '#fef08a',
            ['get', 'strokeColor'],
          ],
          'line-width': [
            'case',
            ['==', ['get', 'selected'], 1],
            4,
            ['boolean', ['feature-state', 'hover'], false],
            3.5,
            ['==', ['get', 'dimmed'], 1],
            1,
            2.2,
          ],
        },
      });

      // Punto de visibilidad para micro-parcelas estrechas a zoom medio
      map.addLayer({
        id: 'parcels-micro-pin',
        type: 'circle',
        source: 'parcel-anchors',
        minzoom: 12.2,
        maxzoom: 16.5,
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isMicro'], 1]],
        paint: {
          'circle-radius': 4.5,
          'circle-color': ['get', 'fillColor'],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff',
        },
      });

      // Burbujas de agrupación (zoom <= 12)
      map.addLayer({
        id: 'clusters-circle',
        type: 'circle',
        source: 'parcel-anchors',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#047857',
          'circle-radius': ['step', ['get', 'point_count'], 28, 10, 33, 30, 38],
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.94,
        },
      });

      map.addLayer({
        id: 'clusters-label',
        type: 'symbol',
        source: 'parcel-anchors',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': buildClusterLabelExpression('ferrados', 500),
          'text-font': ['Noto Sans Bold'],
          'text-size': 12.5,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
          'text-line-height': 1.2,
        },
        paint: {
          'text-color': '#ffffff',
        },
      });

      // Etiquetas nativas en GPU con detección de choques y prioridad por superficie
      map.addLayer({
        id: 'parcels-labels',
        type: 'symbol',
        source: 'parcel-anchors',
        minzoom: 14,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'text-field': [
            'step',
            ['zoom'],
            ['get', 'name'],
            17.5,
            ['concat', ['get', 'name'], '\n', ['get', 'formattedArea']],
          ],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 15, 11.5, 18, 13.5],
          'text-max-width': 9,
          'text-padding': 8,
          'text-allow-overlap': false,
          'symbol-sort-key': ['-', ['get', 'areaSqm']],
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': 'rgba(15, 23, 42, 0.92)',
          'text-halo-width': 2,
          'text-halo-blur': 0.5,
          'text-opacity': buildParcelLabelOpacityExpression('auto'),
        },
      });

      // Clic en burbuja de cluster -> zoom suave a esa agrupación
      map.on('click', 'clusters-circle', (event) => {
        if (pickModeRef.current) return;
        const cluster = event.features?.[0];
        const clusterId = cluster?.properties?.cluster_id as number | undefined;
        if (clusterId === undefined || cluster?.geometry.type !== 'Point') return;

        const source = map.getSource('parcel-anchors') as maplibregl.GeoJSONSource | undefined;
        if (!source) return;
        const coords = cluster.geometry.coordinates as [number, number];
        void source.getClusterExpansionZoom(clusterId).then((zoom) => {
          map.easeTo({
            center: coords,
            zoom: Math.min(zoom + 1, 16),
            duration: prefersReducedMotion() ? 0 : 450,
          });
        });
      });

      // Clic general con caja táctil tolerante de 28x28 px para fincas estrechas
      map.on('click', (event) => {
        if (pickModeRef.current) {
          onMapPickCoordsRef.current(event.lngLat.lat, event.lngLat.lng);
          return;
        }

        const clusterHits = map.queryRenderedFeatures(event.point, {
          layers: ['clusters-circle'],
        });
        if (clusterHits.length > 0) return;

        // Primero comprobar impacto exacto en polígono
        const exactHits = map.queryRenderedFeatures(event.point, {
          layers: ['parcels-fill'],
        });
        if (exactHits.length === 1) {
          const id = exactHits[0]?.properties?.id;
          if (typeof id === 'string') {
            setDisambiguationIds([]);
            onSelectParcelRef.current(id);
            return;
          }
        }

        // Si no hubo impacto exacto (leira estrecha), ampliar a 28×28 px alrededor del dedo
        const bbox: [maplibregl.PointLike, maplibregl.PointLike] = [
          [event.point.x - TOUCH_TOLERANCE_PX, event.point.y - TOUCH_TOLERANCE_PX],
          [event.point.x + TOUCH_TOLERANCE_PX, event.point.y + TOUCH_TOLERANCE_PX],
        ];
        const nearbyHits = map.queryRenderedFeatures(bbox, {
          layers: ['parcels-fill', 'parcels-micro-pin'],
        });

        const uniqueIds = Array.from(
          new Set(
            nearbyHits
              .map((f) => f.properties?.id)
              .filter((id): id is string => typeof id === 'string'),
          ),
        );

        if (uniqueIds.length === 1 && uniqueIds[0]) {
          setDisambiguationIds([]);
          onSelectParcelRef.current(uniqueIds[0]);
        } else if (uniqueIds.length > 1) {
          setDisambiguationIds(uniqueIds.slice(0, 4));
        } else {
          setDisambiguationIds([]);
        }
      });

      // Hover en escritorio (solo si canHover es true)
      map.on('mousemove', 'parcels-fill', (event) => {
        if (pickModeRef.current || !canHoverRef.current) return;
        const top = event.features?.[0];
        const id = top?.properties?.id;
        if (typeof id === 'string') {
          map.getCanvas().style.cursor = 'pointer';
          onHoverParcelRef.current(id);
          setHoverCard({
            parcelId: id,
            x: event.originalEvent.clientX,
            y: event.originalEvent.clientY,
          });
        }
      });

      map.on('mouseleave', 'parcels-fill', () => {
        map.getCanvas().style.cursor = pickModeRef.current ? 'crosshair' : '';
        onHoverParcelRef.current(null);
        setHoverCard(null);
      });

      map.on('mouseenter', 'clusters-circle', () => {
        if (!pickModeRef.current) map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'clusters-circle', () => {
        map.getCanvas().style.cursor = pickModeRef.current ? 'crosshair' : '';
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      selectedCalloutMarkerRef.current?.remove();
      gpsMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sincronizar feature-state de hover (tanto desde el mapa como desde la lista lateral)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (prevHoverIdRef.current && prevHoverIdRef.current !== hoveredParcelId) {
      map.setFeatureState(
        { source: 'parcels', id: prevHoverIdRef.current },
        { hover: false },
      );
    }
    if (hoveredParcelId) {
      map.setFeatureState(
        { source: 'parcels', id: hoveredParcelId },
        { hover: true },
      );
    }
    prevHoverIdRef.current = hoveredParcelId;
  }, [hoveredParcelId, mapReady]);

  // Sincronizar cursor en modo toque en mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.getCanvas().style.cursor = pickMode ? 'crosshair' : '';
  }, [pickMode, mapReady]);

  // Sincronizar capas base, Catastro WMS, atenuado de satélite, unidad de clusters y modo de nombres
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    map.setLayoutProperty(
      'layer-pnoa',
      'visibility',
      preferences.activeBaseLayer === 'pnoa_satellite' ? 'visible' : 'none',
    );
    map.setPaintProperty(
      'layer-pnoa',
      'raster-saturation',
      preferences.dimSatellite ? -0.22 : 0,
    );
    map.setPaintProperty(
      'layer-pnoa',
      'raster-brightness-max',
      preferences.dimSatellite ? 0.88 : 1,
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

    // Actualizar expresión de unidad en las burbujas de cluster
    map.setLayoutProperty(
      'clusters-label',
      'text-field',
      buildClusterLabelExpression(preferences.unit, preferences.ferradoSqm),
    );

    // Actualizar modo de etiquetas
    map.setLayoutProperty(
      'parcels-labels',
      'visibility',
      preferences.labelMode === 'off' ? 'none' : 'visible',
    );
    map.setPaintProperty(
      'parcels-labels',
      'text-opacity',
      buildParcelLabelOpacityExpression(preferences.labelMode),
    );
  }, [
    preferences.activeBaseLayer,
    preferences.dimSatellite,
    preferences.showCadastreOverlay,
    preferences.cadastreOpacity,
    preferences.unit,
    preferences.ferradoSqm,
    preferences.labelMode,
    mapReady,
  ]);

  // Actualizar GeoJSON de polígonos y anclas interiores
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const polySource = map.getSource('parcels') as maplibregl.GeoJSONSource | undefined;
    if (polySource) {
      polySource.setData(
        buildParcelsPolygonGeoJson(parcels, selectedParcelId, highlightedIds),
      );
    }

    const anchorSource = map.getSource('parcel-anchors') as
      | maplibregl.GeoJSONSource
      | undefined;
    if (anchorSource) {
      anchorSource.setData(
        buildParcelAnchorsGeoJson(
          parcels,
          preferences.unit,
          preferences.ferradoSqm,
          highlightedIds,
        ),
      );
    }

    if (!hasAutoFittedRef.current && parcels.length > 0) {
      hasAutoFittedRef.current = true;
      fitAllParcels();
    }
  }, [
    parcels,
    selectedParcelId,
    highlightedIds,
    preferences.unit,
    preferences.ferradoSqm,
    mapReady,
    fitAllParcels,
  ]);

  // Única etiqueta anclada con flecha para la finca SELECCIONADA + vuelo con padding óptico asimétrico
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    selectedCalloutMarkerRef.current?.remove();
    selectedCalloutMarkerRef.current = null;

    if (!selectedParcelId) return;
    const selected = parcelById.get(selectedParcelId);
    if (!selected) return;

    const anchor = findParcelVisualAnchor(selected.geometry, selected.areaSqm);
    const el = document.createElement('div');
    el.className =
      'pointer-events-none flex flex-col items-center drop-shadow-lg';
    el.innerHTML = `
      <div class="rounded-full border-2 border-amber-300 bg-slate-950/92 px-3 py-1 text-xs font-extrabold text-white whitespace-nowrap">
        ${selected.name.replace(/</g, '&lt;')} · <span class="text-amber-300">${formatArea(selected.areaSqm, preferences.unit, preferences.ferradoSqm)}</span>
      </div>
      <div class="h-2 w-2 -mt-1 rotate-45 border-b-2 border-r-2 border-amber-300 bg-slate-950"></div>
    `;

    selectedCalloutMarkerRef.current = new maplibregl.Marker({
      element: el,
      anchor: 'bottom',
      offset: [0, -8],
    })
      .setLngLat([anchor.point[0], anchor.point[1]])
      .addTo(map);

    const bounds = getParcelLngLatBounds(selected);
    if (bounds) {
      map.fitBounds(bounds, {
        padding: safePaddingRef.current,
        maxZoom: 18,
        duration: prefersReducedMotion() ? 0 : 600,
      });
    }
  }, [
    selectedParcelId,
    parcelById,
    preferences.unit,
    preferences.ferradoSqm,
    mapReady,
  ]);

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
        onUserLocationChange?.({ lon: longitude, lat: latitude });

        const matched = parcelsRef.current.find((p) =>
          isPointInParcel(longitude, latitude, p.geometry),
        );
        setInsideParcelName(matched ? matched.name : null);

        if (map) {
          map.flyTo({
            center: [longitude, latitude],
            zoom: 17,
            padding: safePaddingRef.current,
            duration: prefersReducedMotion() ? 0 : 850,
          });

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

  const hoveredParcel = hoverCard ? parcelById.get(hoverCard.parcelId) ?? null : null;
  const disambiguationParcels = disambiguationIds
    .map((id) => parcelById.get(id))
    .filter((p): p is Parcel => Boolean(p));

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Aviso GPS "Estás dentro de..." */}
      {insideParcelName && !pickMode && (
        <div className="glass-pill callout-enter absolute left-1/2 top-20 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold text-emerald-950 xl:top-20">
          <Navigation className="h-4 w-4 text-emerald-700" />
          <span>Estás dentro de: {insideParcelName}</span>
        </div>
      )}

      {/* Banner activo al pulsar "Añadir tocando parcela" */}
      {pickMode && (
        <div className="callout-enter absolute left-1/2 top-20 z-30 flex w-[92%] max-w-lg -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50/95 px-4 py-3 text-amber-950 shadow-2xl backdrop-blur">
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
            className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200 text-amber-950 hover:bg-amber-300"
            aria-label="Cancelar modo selección en mapa"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {gpsMessage && (
        <div className="callout-enter absolute bottom-32 left-1/2 z-30 -translate-x-1/2 rounded-2xl bg-rose-900/95 px-4 py-2.5 text-sm font-semibold text-white shadow-lg">
          {gpsMessage}
        </div>
      )}

      {/* Columna derecha de controles flotantes accesibles (≥48px, con etiqueta clara) */}
      <div className="absolute right-3 top-20 z-20 flex flex-col items-end gap-2 sm:top-20 xl:top-4">
        <MapLayerSwitcher preferences={preferences} onChange={onChangePreferences} />

        <button
          type="button"
          onClick={() => onTogglePickMode(!pickMode)}
          aria-label={pickMode ? 'Cancelar selección en mapa' : 'Añadir tocando parcela'}
          className={`pressable flex min-h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold shadow-lg ${
            pickMode
              ? 'border border-amber-500 bg-amber-400 text-slate-950'
              : 'border border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
          }`}
        >
          <MousePointerClick className="h-5 w-5 shrink-0" />
          <span className="hidden sm:inline">
            {pickMode ? 'Tocando mapa…' : 'Tocar parcela'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleLocateUser}
          disabled={gpsStatus === 'locating'}
          aria-label="Ir a mi ubicación GPS"
          className="glass-pill pressable flex min-h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold text-slate-900 disabled:opacity-60"
        >
          {gpsStatus === 'locating' ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-sky-600" />
          ) : (
            <LocateFixed className="h-5 w-5 shrink-0 text-sky-600" />
          )}
          <span className="hidden sm:inline">GPS</span>
        </button>

        {parcels.length > 0 && (
          <button
            type="button"
            onClick={fitAllParcels}
            aria-label="Encuadrar todas las fincas"
            title="Ver todas mis fincas"
            className="glass-pill pressable flex min-h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold text-slate-900"
          >
            <Maximize2 className="h-5 w-5 shrink-0 text-emerald-700" />
            <span className="hidden sm:inline">Ver todas</span>
          </button>
        )}
      </div>

      {/* Tooltip flotante de vidrio en escritorio al pasar el ratón por una finca */}
      {canHover && hoveredParcel && hoverCard && !pickMode && (
        <ParcelHoverCard
          parcel={hoveredParcel}
          screenX={hoverCard.x}
          screenY={hoverCard.y}
          preferences={preferences}
        />
      )}

      {/* Selector de desambiguación si el toque en móvil tocó varias leiras estrechas a la vez */}
      {disambiguationParcels.length > 1 && (
        <ParcelDisambiguationCard
          candidates={disambiguationParcels}
          preferences={preferences}
          onPick={(id) => {
            setDisambiguationIds([]);
            onSelectParcel(id);
          }}
          onClose={() => setDisambiguationIds([])}
        />
      )}
    </div>
  );
}
