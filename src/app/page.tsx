'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPinned, Plus, Search, X } from 'lucide-react';
import type {
  CadastreParcelResponse,
  LandCropType,
} from '@/domain/parcel.types';
import {
  computePortfolioStats,
  sortParcels,
  type GeoPoint,
} from '@/domain/parcel-sorter';
import { useParcels } from '@/presentation/hooks/use-parcels';
import { useViewportMode } from '@/presentation/hooks/use-viewport-mode';
import {
  LandMapCanvas,
  type SafeMapPadding,
} from '@/presentation/components/map/land-map-canvas';
import { ParcelWorkspacePanel } from '@/presentation/components/parcels/parcel-workspace-panel';
import { AddParcelModal } from '@/presentation/components/parcels/add-parcel-modal';
import { UnitSelector } from '@/presentation/components/stats/unit-selector';
import { UndoToast } from '@/presentation/components/ui/undo-toast';
import type { SheetSnap } from '@/presentation/components/ui/mobile-bottom-sheet';

export default function HomePage() {
  const {
    parcels,
    preferences,
    setPreferences,
    addParcel,
    updateParcel,
    addPhotoToParcel,
    removePhotoFromParcel,
    deleteParcel,
    recentlyDeleted,
    undoLastDelete,
    dismissUndo,
    importParcelsBulk,
  } = useParcels();

  const viewport = useViewportMode();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [hoveredParcelId, setHoveredParcelId] = useState<string | null>(null);
  const [hoveredCrop, setHoveredCrop] = useState<LandCropType | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [cropFilter, setCropFilter] = useState<LandCropType | 'all'>('all');
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);

  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileSnap, setMobileSnap] = useState<SheetSnap>('peek');

  const [pickMode, setPickMode] = useState(false);
  const [isPickingParcel, setIsPickingParcel] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  const [modalState, setModalState] = useState<{
    open: boolean;
    tab: 'manual' | 'ai_scan' | 'excel' | 'backup';
    preloaded: CadastreParcelResponse | null;
  }>({
    open: false,
    tab: 'manual',
    preloaded: null,
  });

  // Atajos de teclado instantáneos (sin animación): "/" enfoca buscador, "Esc" cierra selección
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (event.key === '/' && !isInput) {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key === 'Escape') {
        if (pickMode) setPickMode(false);
        else if (modalState.open) setModalState({ open: false, tab: 'manual', preloaded: null });
        else if (selectedParcelId) setSelectedParcelId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickMode, modalState.open, selectedParcelId]);

  const stats = useMemo(() => computePortfolioStats(parcels), [parcels]);

  const filteredAndSortedParcels = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = parcels.filter((parcel) => {
      if (cropFilter !== 'all' && parcel.cropType !== cropFilter) return false;
      if (!query) return true;
      return (
        parcel.name.toLowerCase().includes(query) ||
        parcel.cadastralRef.toLowerCase().includes(query) ||
        parcel.municipality.toLowerCase().includes(query)
      );
    });
    return sortParcels(filtered, preferences.sortBy, userLocation);
  }, [parcels, searchQuery, cropFilter, preferences.sortBy, userLocation]);

  // IDs resaltados en el mapa (cuando hay filtro, búsqueda o hover en un cultivo del resumen)
  const highlightedIds = useMemo<ReadonlySet<string> | null>(() => {
    if (hoveredCrop) {
      return new Set(
        parcels.filter((p) => p.cropType === hoveredCrop).map((p) => p.id),
      );
    }
    if (cropFilter !== 'all' || searchQuery.trim().length > 0) {
      return new Set(filteredAndSortedParcels.map((p) => p.id));
    }
    return null;
  }, [hoveredCrop, cropFilter, searchQuery, parcels, filteredAndSortedParcels]);

  const selectedParcel = useMemo(
    () => parcels.find((item) => item.id === selectedParcelId) ?? null,
    [parcels, selectedParcelId],
  );

  // Padding óptico asimétrico para que el mapa centre cada finca en la zona descubierta
  const safePadding = useMemo<SafeMapPadding>(() => {
    if (viewport.mode === 'desktop') {
      return {
        top: 88,
        right: 96,
        bottom: 48,
        left: desktopCollapsed ? 72 : 436,
      };
    }
    const bottomOffset =
      mobileSnap === 'half'
        ? Math.round(viewport.height * 0.54)
        : mobileSnap === 'full'
          ? Math.round(viewport.height * 0.52)
          : 132;
    return {
      top: 84,
      right: 76,
      bottom: bottomOffset,
      left: 28,
    };
  }, [viewport.mode, viewport.height, desktopCollapsed, mobileSnap]);

  const handleSelectParcelFromMap = (id: string) => {
    setSelectedParcelId(id);
    if (viewport.mode !== 'desktop' && mobileSnap === 'peek') {
      setMobileSnap('half');
    }
    if (viewport.mode === 'desktop' && desktopCollapsed) {
      setDesktopCollapsed(false);
    }
  };

  const handleMapPickCoords = async (lat: number, lon: number) => {
    setIsPickingParcel(true);
    setPickError(null);
    try {
      const response = await fetch(
        `/api/cadastre/by-coords?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
      );
      const data = (await response.json()) as CadastreParcelResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? 'No se encontró ninguna parcela en ese punto.');
      }

      setPickMode(false);
      setModalState({
        open: true,
        tab: 'manual',
        preloaded: data,
      });
    } catch (err) {
      setPickError(
        err instanceof Error ? err.message : 'No se pudo consultar esa parcela.',
      );
    } finally {
      setIsPickingParcel(false);
    }
  };

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-950">
      {/* Mapa satélite a pantalla completa (100% protagonista) */}
      <main className="h-full w-full">
        <LandMapCanvas
          parcels={parcels}
          selectedParcelId={selectedParcelId}
          hoveredParcelId={hoveredParcelId}
          highlightedIds={highlightedIds}
          preferences={preferences}
          pickMode={pickMode}
          isPickingParcel={isPickingParcel}
          safePadding={safePadding}
          canHover={viewport.canHover}
          onSelectParcel={handleSelectParcelFromMap}
          onHoverParcel={setHoveredParcelId}
          onMapPickCoords={(lat, lon) => void handleMapPickCoords(lat, lon)}
          onTogglePickMode={(next) => {
            setPickMode(next);
            setPickError(null);
          }}
          onChangePreferences={(patch) => void setPreferences(patch)}
          onUserLocationChange={setUserLocation}
        />

        {pickError && (
          <div className="callout-enter absolute bottom-32 left-1/2 z-30 w-[90%] max-w-md -translate-x-1/2 rounded-2xl bg-rose-900 px-4 py-3 text-center text-sm font-bold text-white shadow-xl">
            {pickError}
          </div>
        )}
      </main>

      {/* Barra superior flotante de vidrio: marca, buscador en vivo y selector de unidad */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 p-2.5 sm:p-3.5">
        <div className="glass-pill pointer-events-auto flex min-h-13 min-w-0 flex-1 items-center gap-2 rounded-2xl px-2.5 sm:max-w-md xl:max-w-lg">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
            <MapPinned className="h-4.5 w-4.5" />
          </div>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar finca, lugar o ref…"
              aria-label="Buscar finca por nombre, municipio o referencia"
              className="min-h-10 w-full rounded-xl bg-transparent pl-8 pr-7 text-sm font-semibold text-slate-950 placeholder:text-slate-400 focus:outline-none sm:text-base"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="glass-pill pointer-events-auto flex min-h-13 shrink-0 items-center gap-1.5 rounded-2xl p-1.5">
          <UnitSelector
            preferences={preferences}
            onChange={(patch) => void setPreferences(patch)}
          />

          <button
            type="button"
            onClick={() =>
              setModalState({ open: true, tab: 'manual', preloaded: null })
            }
            className="pressable hidden min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-sm font-extrabold text-white shadow-xs hover:bg-emerald-800 md:inline-flex"
          >
            <Plus className="h-4 w-4" />
            <span>Añadir</span>
          </button>
        </div>
      </header>

      {/* Panel flotante plegable (PC) / Cajón arrastrable GPU (Móvil & Tablet) */}
      <ParcelWorkspacePanel
        allParcelsCount={parcels.length}
        visibleParcels={filteredAndSortedParcels}
        stats={stats}
        selectedParcel={selectedParcel}
        preferences={preferences}
        activeCropFilter={cropFilter}
        userLocation={userLocation}
        desktopCollapsed={desktopCollapsed}
        mobileSnap={mobileSnap}
        onToggleDesktopCollapsed={() => setDesktopCollapsed((prev) => !prev)}
        onMobileSnapChange={setMobileSnap}
        onSelectCropFilter={setCropFilter}
        onHoverCrop={setHoveredCrop}
        onChangeSort={(sortBy) => void setPreferences({ sortBy })}
        onSelectParcel={setSelectedParcelId}
        onHoverParcel={setHoveredParcelId}
        onOpenAddModal={(tab = 'manual') =>
          setModalState({ open: true, tab, preloaded: null })
        }
        onStartMapPick={() => setPickMode(true)}
        onUpdateParcel={updateParcel}
        onAddPhoto={addPhotoToParcel}
        onRemovePhoto={removePhotoFromParcel}
        onDeleteParcel={deleteParcel}
      />

      {/* Toast flotante de 8 segundos para Deshacer borrados accidentales */}
      {recentlyDeleted && (
        <UndoToast
          message={`Finca "${recentlyDeleted.name}" eliminada`}
          onUndo={() => {
            void undoLastDelete().then((restoredId) => {
              if (restoredId) setSelectedParcelId(restoredId);
            });
          }}
          onDismiss={dismissUndo}
        />
      )}

      {modalState.open && (
        <AddParcelModal
          key={`${modalState.tab}-${modalState.preloaded?.cadastralRef ?? 'new'}`}
          isOpen={modalState.open}
          initialTab={modalState.tab}
          preloadedCadastre={modalState.preloaded}
          parcels={parcels}
          preferences={preferences}
          onClose={() =>
            setModalState({ open: false, tab: 'manual', preloaded: null })
          }
          onStartMapPick={() => {
            setMobileSnap('peek');
            setPickMode(true);
          }}
          onSaveParcel={async (input) => {
            const created = await addParcel(input);
            setSelectedParcelId(created.id);
            if (viewport.mode !== 'desktop') setMobileSnap('half');
          }}
          onBulkImport={importParcelsBulk}
          onRestorePreferences={async (prefs) => {
            await setPreferences({
              unit: prefs.unit,
              ferradoPresetId: prefs.ferradoPresetId,
              ferradoSqm: prefs.ferradoSqm,
              activeBaseLayer: prefs.activeBaseLayer,
              showCadastreOverlay: prefs.showCadastreOverlay,
              cadastreOpacity: prefs.cadastreOpacity,
              dimSatellite: prefs.dimSatellite,
              labelMode: prefs.labelMode,
              sortBy: prefs.sortBy,
            });
          }}
        />
      )}
    </div>
  );
}
