'use client';

import { useState } from 'react';
import { Layers, Map, Satellite, Tag, X } from 'lucide-react';
import type {
  BaseMapLayerId,
  MapLabelMode,
  UserPreferences,
} from '@/domain/parcel.types';
import { SegmentedTabs, type SegmentedOption } from '../ui/segmented-tabs';

interface MapLayerSwitcherProps {
  readonly preferences: UserPreferences;
  readonly onChange: (patch: Partial<Omit<UserPreferences, 'id'>>) => void;
}

const LABEL_MODE_OPTIONS: readonly SegmentedOption<MapLabelMode>[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'always', label: 'Siempre' },
  { id: 'off', label: 'Ocultos' },
];

export function MapLayerSwitcher({ preferences, onChange }: MapLayerSwitcherProps) {
  const [open, setOpen] = useState(false);

  const selectBase = (layer: BaseMapLayerId) => {
    onChange({ activeBaseLayer: layer });
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="glass-pill pressable flex min-h-12 items-center gap-2 rounded-2xl px-3.5 text-sm font-bold text-slate-900"
        aria-expanded={open}
        aria-label="Opciones de mapa y capas"
      >
        <Layers className="h-5 w-5 text-emerald-700" />
        <span>Capas</span>
      </button>

      {open && (
        <div
          className="glass-panel popover-enter absolute right-0 top-14 z-40 w-80 max-w-[calc(100vw-24px)] rounded-3xl p-4"
          style={{ transformOrigin: 'top right' }}
        >
          <div className="flex items-center justify-between">
            <p className="text-base font-extrabold text-slate-900">Capas del mapa</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar menú de capas"
              className="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => selectBase('pnoa_satellite')}
              className={`pressable flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-sm font-bold ${
                preferences.activeBaseLayer === 'pnoa_satellite'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                  : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white'
              }`}
            >
              <Satellite className="h-5 w-5" />
              <span>Satélite PNOA</span>
            </button>

            <button
              type="button"
              onClick={() => selectBase('ign_topo')}
              className={`pressable flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-sm font-bold ${
                preferences.activeBaseLayer === 'ign_topo'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                  : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white'
              }`}
            >
              <Map className="h-5 w-5" />
              <span>Caminos IGN</span>
            </button>
          </div>

          <div className="mt-4 border-t border-slate-200/80 pt-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Tag className="h-4 w-4 text-emerald-700" />
              <span>Nombres sobre el mapa</span>
            </div>
            <SegmentedTabs
              options={LABEL_MODE_OPTIONS}
              value={preferences.labelMode}
              onChange={(labelMode) => onChange({ labelMode })}
              ariaLabel="Visibilidad de nombres en el mapa"
              size="sm"
            />
            <p className="mt-1.5 text-xs text-slate-600">
              En <strong>Auto</strong> solo aparecen de cerca y sin tapar fincas pequeñas.
            </p>
          </div>

          <div className="mt-4 space-y-3 border-t border-slate-200/80 pt-3.5">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">Lindes oficiales Catastro</p>
                <p className="text-xs text-slate-500">Líneas y parcelas WMS al acercar</p>
              </div>
              <input
                type="checkbox"
                checked={preferences.showCadastreOverlay}
                onChange={(e) => onChange({ showCadastreOverlay: e.target.checked })}
                className="h-5 w-5 accent-emerald-700"
              />
            </label>

            {preferences.showCadastreOverlay && (
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-600">
                  <span>Intensidad de líneas</span>
                  <span className="tabular-nums">
                    {Math.round(preferences.cadastreOpacity * 100)} %
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={0.9}
                  step={0.05}
                  value={preferences.cadastreOpacity}
                  onChange={(e) =>
                    onChange({ cadastreOpacity: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-emerald-700"
                />
              </div>
            )}

            {preferences.activeBaseLayer === 'pnoa_satellite' && (
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">Resaltar mis fincas</p>
                  <p className="text-xs text-slate-500">Suaviza ligeramente la foto aérea</p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.dimSatellite}
                  onChange={(e) => onChange({ dimSatellite: e.target.checked })}
                  className="h-5 w-5 accent-emerald-700"
                />
              </label>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
