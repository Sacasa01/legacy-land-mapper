'use client';

import { useState } from 'react';
import { MapPinned, Plus, ShieldCheck } from 'lucide-react';
import type { CadastreParcelResponse } from '@/domain/parcel.types';
import { useParcels } from '@/presentation/hooks/use-parcels';
import { LandMapCanvas } from '@/presentation/components/map/land-map-canvas';
import { ParcelDrawer } from '@/presentation/components/parcels/parcel-drawer';
import { AddParcelModal } from '@/presentation/components/parcels/add-parcel-modal';
import { UnitSelector } from '@/presentation/components/stats/unit-selector';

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
    importParcelsBulk,
  } = useParcels();

  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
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
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-slate-950">
      {/* Barra superior accesible y limpia */}
      <header className="z-30 flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 shadow-xs sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
            <MapPinned className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold leading-tight text-slate-900 sm:text-lg">
              Mis Fincas
            </h1>
            <p className="hidden items-center gap-1 text-xs font-semibold text-emerald-800 sm:flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>100% Privado · Solo en tu dispositivo</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <UnitSelector
            preferences={preferences}
            onChange={(patch) => void setPreferences(patch)}
          />

          <button
            type="button"
            onClick={() =>
              setModalState({ open: true, tab: 'manual', preloaded: null })
            }
            className="hidden min-h-11 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-sm font-extrabold text-white shadow-xs hover:bg-emerald-800 md:inline-flex"
          >
            <Plus className="h-4 w-4" />
            <span>Añadir</span>
          </button>
        </div>
      </header>

      {/* Área principal: Drawer lateral/inferior + Mapa interactivo PNOA */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <ParcelDrawer
          parcels={parcels}
          selectedParcelId={selectedParcelId}
          preferences={preferences}
          onSelectParcel={setSelectedParcelId}
          onOpenAddModal={() =>
            setModalState({ open: true, tab: 'manual', preloaded: null })
          }
          onOpenBackupModal={() =>
            setModalState({ open: true, tab: 'backup', preloaded: null })
          }
          onUpdateParcel={updateParcel}
          onAddPhoto={addPhotoToParcel}
          onRemovePhoto={removePhotoFromParcel}
          onDeleteParcel={deleteParcel}
        />

        <div className="relative min-w-0 flex-1">
          <LandMapCanvas
            parcels={parcels}
            selectedParcelId={selectedParcelId}
            preferences={preferences}
            pickMode={pickMode}
            isPickingParcel={isPickingParcel}
            onSelectParcel={(id) => setSelectedParcelId(id)}
            onMapPickCoords={(lat, lon) => void handleMapPickCoords(lat, lon)}
            onTogglePickMode={(next) => {
              setPickMode(next);
              setPickError(null);
            }}
            onChangePreferences={(patch) => void setPreferences(patch)}
          />

          {pickError && (
            <div className="absolute bottom-24 left-1/2 z-30 w-[90%] max-w-md -translate-x-1/2 rounded-2xl bg-rose-900 px-4 py-3 text-center text-sm font-bold text-white shadow-xl">
              {pickError}
            </div>
          )}
        </div>
      </main>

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
          onStartMapPick={() => setPickMode(true)}
          onSaveParcel={async (input) => {
            const created = await addParcel(input);
            setSelectedParcelId(created.id);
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
            });
          }}
        />
      )}
    </div>
  );
}
