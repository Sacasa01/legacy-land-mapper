'use client';

import { useMemo } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  MousePointerClick,
  Plus,
  Shield,
} from 'lucide-react';
import {
  CROP_CATALOG,
  type LandCropType,
  type Parcel,
  type ParcelSortOrder,
  type UserPreferences,
} from '@/domain/parcel.types';
import { formatArea } from '@/domain/area-converter';
import { distanceMetersToParcel } from '@/domain/parcel-geometry';
import {
  type GeoPoint,
  type PortfolioStats,
} from '@/domain/parcel-sorter';
import { MobileBottomSheet, type SheetSnap } from '../ui/mobile-bottom-sheet';
import { PortfolioSummary } from '../stats/portfolio-summary';
import { CropIcon } from './crop-badge';
import { ParcelDetailCard } from './parcel-detail-card';
import { ParcelListItem } from './parcel-list-item';
import { ParcelSortBar } from './parcel-sort-bar';

interface ParcelWorkspacePanelProps {
  readonly allParcelsCount: number;
  readonly visibleParcels: Parcel[];
  readonly stats: PortfolioStats;
  readonly selectedParcel: Parcel | null;
  readonly preferences: UserPreferences;
  readonly activeCropFilter: LandCropType | 'all';
  readonly userLocation: GeoPoint | null;
  readonly desktopCollapsed: boolean;
  readonly mobileSnap: SheetSnap;
  readonly onToggleDesktopCollapsed: () => void;
  readonly onMobileSnapChange: (next: SheetSnap) => void;
  readonly onSelectCropFilter: (crop: LandCropType | 'all') => void;
  readonly onHoverCrop: (crop: LandCropType | null) => void;
  readonly onChangeSort: (sortBy: ParcelSortOrder) => void;
  readonly onSelectParcel: (id: string | null) => void;
  readonly onHoverParcel: (id: string | null) => void;
  readonly onOpenAddModal: (tab?: 'manual' | 'ai_scan' | 'excel' | 'backup') => void;
  readonly onStartMapPick: () => void;
  readonly onUpdateParcel: (
    id: string,
    patch: Partial<Pick<Parcel, 'name' | 'cropType' | 'notes'>>,
  ) => Promise<void>;
  readonly onAddPhoto: (id: string, dataUrl: string) => Promise<void>;
  readonly onRemovePhoto: (parcelId: string, photoId: string) => Promise<void>;
  readonly onDeleteParcel: (id: string) => Promise<void>;
}

export function ParcelWorkspacePanel({
  allParcelsCount,
  visibleParcels,
  stats,
  selectedParcel,
  preferences,
  activeCropFilter,
  userLocation,
  desktopCollapsed,
  mobileSnap,
  onToggleDesktopCollapsed,
  onMobileSnapChange,
  onSelectCropFilter,
  onHoverCrop,
  onChangeSort,
  onSelectParcel,
  onHoverParcel,
  onOpenAddModal,
  onStartMapPick,
  onUpdateParcel,
  onAddPhoto,
  onRemovePhoto,
  onDeleteParcel,
}: ParcelWorkspacePanelProps) {
  const distancesById = useMemo(() => {
    if (!userLocation) return null;
    const map = new Map<string, number>();
    for (const p of visibleParcels) {
      map.set(p.id, distanceMetersToParcel(userLocation.lon, userLocation.lat, p.geometry));
    }
    return map;
  }, [userLocation, visibleParcels]);

  const groupedByCrop = useMemo(() => {
    if (preferences.sortBy !== 'crop_group') return null;
    const groups: Array<{ cropType: LandCropType; areaSqm: number; items: Parcel[] }> = [];
    for (const parcel of visibleParcels) {
      let group = groups.find((g) => g.cropType === parcel.cropType);
      if (!group) {
        group = { cropType: parcel.cropType, areaSqm: 0, items: [] };
        groups.push(group);
      }
      group.items.push(parcel);
      group.areaSqm += parcel.areaSqm;
    }
    return groups;
  }, [preferences.sortBy, visibleParcels]);

  const handleSelectFromList = (id: string) => {
    onSelectParcel(id);
    // En móvil, al elegir una finca de la lista, bajar a 'half' para verla inmediatamente en el mapa
    if (mobileSnap === 'full') {
      onMobileSnapChange('half');
    }
  };

  const panelBody = (
    <div className="space-y-4">
      {selectedParcel ? (
        <ParcelDetailCard
          key={selectedParcel.id}
          parcel={selectedParcel}
          preferences={preferences}
          onBack={() => onSelectParcel(null)}
          onUpdate={onUpdateParcel}
          onAddPhoto={onAddPhoto}
          onRemovePhoto={onRemovePhoto}
          onDelete={async (id) => {
            await onDeleteParcel(id);
            onSelectParcel(null);
          }}
        />
      ) : allParcelsCount === 0 ? (
        <div className="space-y-3 rounded-3xl border border-slate-200/90 bg-white/95 p-5">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              Empieza añadiendo tus fincas
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Todo se guarda únicamente en este dispositivo. Elige la forma más cómoda:
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onMobileSnapChange('peek');
                onStartMapPick();
              }}
              className="pressable flex min-h-15 w-full items-center gap-3 rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-4 py-3 text-left text-emerald-950 hover:bg-emerald-100"
            >
              <MousePointerClick className="h-6 w-6 shrink-0 text-emerald-700" />
              <div>
                <p className="text-sm font-extrabold">Tocar parcela en el mapa</p>
                <p className="text-xs font-medium text-emerald-800">
                  La más fácil: toca sobre la tierra en la foto aérea
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddModal('excel')}
              className="pressable flex min-h-14 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-slate-900 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="text-sm font-extrabold">Importar Excel (.xlsx / .csv)</p>
                <p className="text-xs font-medium text-slate-500">
                  Carga decenas o cientos de fincas de golpe
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddModal('ai_scan')}
              className="pressable flex min-h-14 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-slate-900 hover:bg-slate-50"
            >
              <Camera className="h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="text-sm font-extrabold">Escanear recibo IBI / Escritura</p>
                <p className="text-xs font-medium text-slate-500">
                  Extrae las referencias sin teclearlas
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddModal('backup')}
              className="pressable flex min-h-14 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-slate-900 hover:bg-slate-50"
            >
              <Shield className="h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="text-sm font-extrabold">Restaurar copia familiar (.landmap)</p>
                <p className="text-xs font-medium text-slate-500">
                  Carga el archivo cifrado que te han enviado
                </p>
              </div>
            </button>
          </div>
        </div>
      ) : (
        <>
          <PortfolioSummary
            stats={stats}
            preferences={preferences}
            activeCropFilter={activeCropFilter}
            onSelectCropFilter={onSelectCropFilter}
            onHoverCrop={onHoverCrop}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenAddModal('manual')}
              className="pressable flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-3 text-sm font-extrabold text-white shadow-xs hover:bg-emerald-800"
            >
              <Plus className="h-5 w-5" />
              <span>Añadir finca</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddModal('backup')}
              className="pressable flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-800 hover:bg-slate-50"
            >
              <Shield className="h-4 w-4 text-emerald-700" />
              <span>Copia / Exportar</span>
            </button>
          </div>

          <ParcelSortBar
            sortBy={preferences.sortBy}
            hasUserLocation={Boolean(userLocation)}
            resultCount={visibleParcels.length}
            onChangeSort={onChangeSort}
          />

          {visibleParcels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 text-center">
              <p className="text-base font-extrabold text-slate-900">
                No hay fincas con ese filtro
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Limpia el buscador o pulsa &quot;Ver todas&quot; arriba.
              </p>
            </div>
          ) : groupedByCrop ? (
            <div className="space-y-4 pb-6">
              {groupedByCrop.map((group) => {
                const meta = CROP_CATALOG[group.cropType];
                return (
                  <div key={group.cropType} className="space-y-2">
                    <div className="sticky top-0 z-10 flex items-center justify-between rounded-xl bg-slate-100/95 px-3 py-2 backdrop-blur-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-lg"
                          style={{ backgroundColor: meta.softBg, color: meta.textColor }}
                        >
                          <CropIcon cropType={group.cropType} className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {meta.shortLabel} ({group.items.length})
                        </span>
                      </div>
                      <span className="tabular-nums text-xs font-extrabold text-emerald-900">
                        {formatArea(
                          group.areaSqm,
                          preferences.unit,
                          preferences.ferradoSqm,
                        )}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {group.items.map((parcel) => (
                        <ParcelListItem
                          key={parcel.id}
                          parcel={parcel}
                          preferences={preferences}
                          maxAreaSqm={stats.maxParcelAreaSqm}
                          isSelected={false}
                          distanceMeters={distancesById?.get(parcel.id)}
                          onSelect={handleSelectFromList}
                          onHover={onHoverParcel}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2 pb-6">
              {visibleParcels.map((parcel) => (
                <ParcelListItem
                  key={parcel.id}
                  parcel={parcel}
                  preferences={preferences}
                  maxAreaSqm={stats.maxParcelAreaSqm}
                  isSelected={false}
                  distanceMeters={distancesById?.get(parcel.id)}
                  onSelect={handleSelectFromList}
                  onHover={onHoverParcel}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );

  const peekTitle = selectedParcel
    ? selectedParcel.name
    : `${stats.totalCount} ${stats.totalCount === 1 ? 'finca' : 'fincas'}`;
  const peekSubtitle = selectedParcel
    ? `${CROP_CATALOG[selectedParcel.cropType].shortLabel} · ${formatArea(selectedParcel.areaSqm, preferences.unit, preferences.ferradoSqm)}`
    : `Total: ${formatArea(stats.totalAreaSqm, preferences.unit, preferences.ferradoSqm)}`;

  return (
    <>
      {/* Escritorio (>= 1200px): Panel flotante de vidrio plegable */}
      <aside
        className={`pointer-events-none fixed bottom-4 left-4 top-20 z-20 hidden transition-transform duration-300 xl:flex ${
          desktopCollapsed ? '-translate-x-[416px]' : 'translate-x-0'
        }`}
        style={{ transitionTimingFunction: 'var(--ease-drawer)' }}
      >
        <div className="glass-panel pointer-events-auto flex h-full w-[396px] flex-col overflow-hidden rounded-[28px]">
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{panelBody}</div>
        </div>

        <button
          type="button"
          onClick={onToggleDesktopCollapsed}
          aria-label={desktopCollapsed ? 'Mostrar panel de fincas' : 'Ocultar panel para ver mapa completo'}
          title={desktopCollapsed ? 'Mostrar panel' : 'Ocultar panel'}
          className="glass-pill pressable pointer-events-auto ml-2 mt-4 flex h-12 w-10 shrink-0 items-center justify-center rounded-2xl text-slate-800 hover:text-emerald-800"
        >
          {desktopCollapsed ? (
            <ChevronRight className="h-5 w-5" />
          ) : (
            <ChevronLeft className="h-5 w-5" />
          )}
        </button>
      </aside>

      {/* Móvil y Tablet (< 1200px): Bottom-sheet táctil GPU de 3 alturas */}
      <MobileBottomSheet
        snap={mobileSnap}
        onSnapChange={onMobileSnapChange}
        peekTitle={peekTitle}
        peekSubtitle={peekSubtitle}
      >
        {panelBody}
      </MobileBottomSheet>
    </>
  );
}
