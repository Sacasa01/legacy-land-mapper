'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Plus,
  Search,
  Shield,
} from 'lucide-react';
import type {
  LandCropType,
  Parcel,
  UserPreferences,
} from '@/domain/parcel.types';
import { formatArea } from '@/domain/area-converter';
import { PortfolioSummary } from '../stats/portfolio-summary';
import { CropBadge } from './crop-badge';
import { ParcelDetailCard } from './parcel-detail-card';

interface ParcelDrawerProps {
  readonly parcels: Parcel[];
  readonly selectedParcelId: string | null;
  readonly preferences: UserPreferences;
  readonly onSelectParcel: (id: string | null) => void;
  readonly onOpenAddModal: () => void;
  readonly onOpenBackupModal: () => void;
  readonly onUpdateParcel: (
    id: string,
    patch: Partial<Pick<Parcel, 'name' | 'cropType' | 'notes'>>,
  ) => Promise<void>;
  readonly onAddPhoto: (id: string, dataUrl: string) => Promise<void>;
  readonly onRemovePhoto: (parcelId: string, photoId: string) => Promise<void>;
  readonly onDeleteParcel: (id: string) => Promise<void>;
}

export function ParcelDrawer({
  parcels,
  selectedParcelId,
  preferences,
  onSelectParcel,
  onOpenAddModal,
  onOpenBackupModal,
  onUpdateParcel,
  onAddPhoto,
  onRemovePhoto,
  onDeleteParcel,
}: ParcelDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cropFilter, setCropFilter] = useState<LandCropType | 'all'>('all');
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);

  const selectedParcel = useMemo(
    () => parcels.find((item) => item.id === selectedParcelId) ?? null,
    [parcels, selectedParcelId],
  );

  const filteredParcels = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return parcels.filter((parcel) => {
      if (cropFilter !== 'all' && parcel.cropType !== cropFilter) return false;
      if (!query) return true;
      return (
        parcel.name.toLowerCase().includes(query) ||
        parcel.cadastralRef.toLowerCase().includes(query) ||
        parcel.municipality.toLowerCase().includes(query)
      );
    });
  }, [parcels, searchQuery, cropFilter]);

  const totalSqm = useMemo(
    () => parcels.reduce((sum, item) => sum + item.areaSqm, 0),
    [parcels],
  );

  const content = (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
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
      ) : (
        <>
          <PortfolioSummary
            parcels={parcels}
            preferences={preferences}
            activeCropFilter={cropFilter}
            onSelectCropFilter={setCropFilter}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              <Plus className="h-5 w-5" />
              <span>Añadir finca</span>
            </button>
            <button
              type="button"
              onClick={onOpenBackupModal}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <Shield className="h-4 w-4 text-emerald-700" />
              <span>Copia / Exportar</span>
            </button>
          </div>

          {parcels.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre, municipio o ref…"
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          )}

          {filteredParcels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <MapPin className="mx-auto h-9 w-9 text-emerald-700" />
              <h3 className="mt-2 text-base font-extrabold text-slate-900">
                {parcels.length === 0
                  ? 'Aún no tienes fincas guardadas'
                  : 'No hay fincas con este filtro'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {parcels.length === 0
                  ? 'Pulsa "Añadir tocando parcela" en el mapa, escanea un recibo IBI o importa tu Excel.'
                  : 'Prueba limpiando el buscador o seleccionando "Todas".'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2 pb-6">
              {filteredParcels.map((parcel) => (
                <li key={parcel.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectParcel(parcel.id);
                      setMobileSheetExpanded(true);
                    }}
                    className="flex w-full items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors hover:border-emerald-500 hover:bg-emerald-50/30"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-extrabold text-slate-900">
                        {parcel.name}
                      </p>
                      <p className="truncate text-xs font-medium text-slate-500">
                        {parcel.municipality} · {parcel.cadastralRef.slice(0, 14)}
                      </p>
                      <div className="mt-2">
                        <CropBadge cropType={parcel.cropType} size="sm" />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-extrabold text-emerald-900">
                        {formatArea(
                          parcel.areaSqm,
                          preferences.unit,
                          preferences.ferradoSqm,
                        )}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Sidebar fijo en escritorio */}
      <aside className="hidden h-full w-[400px] shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        {content}
      </aside>

      {/* Bottom-sheet táctil en móvil y tablet */}
      <section
        className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl transition-[height] duration-300 lg:hidden ${
          mobileSheetExpanded || selectedParcel ? 'h-[68dvh]' : 'h-20'
        }`}
      >
        <button
          type="button"
          onClick={() => setMobileSheetExpanded((prev) => !prev)}
          className="flex min-h-16 w-full shrink-0 items-center justify-between px-5"
          aria-expanded={mobileSheetExpanded || Boolean(selectedParcel)}
        >
          <div className="text-left">
            <p className="text-base font-extrabold text-slate-900">
              {selectedParcel
                ? selectedParcel.name
                : `Mis fincas (${parcels.length})`}
            </p>
            <p className="text-xs font-semibold text-emerald-800">
              Total: {formatArea(totalSqm, preferences.unit, preferences.ferradoSqm)}
            </p>
          </div>

          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700">
            {mobileSheetExpanded || selectedParcel ? (
              <ChevronDown className="h-5 w-5" />
            ) : (
              <ChevronUp className="h-5 w-5" />
            )}
          </span>
        </button>

        {(mobileSheetExpanded || selectedParcel) && (
          <div className="min-h-0 flex-1 border-t border-slate-100">{content}</div>
        )}
      </section>
    </>
  );
}
