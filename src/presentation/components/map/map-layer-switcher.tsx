'use client';

import { useState } from 'react';
import { Layers, Map, Satellite } from 'lucide-react';
import type { BaseMapLayerId, UserPreferences } from '@/domain/parcel.types';

interface MapLayerSwitcherProps {
  readonly preferences: UserPreferences;
  readonly onChange: (patch: Partial<Omit<UserPreferences, 'id'>>) => void;
}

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
        className="flex min-h-12 items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 text-sm font-bold text-slate-900 shadow-lg backdrop-blur hover:bg-white"
        aria-expanded={open}
        aria-label="Cambiar capas del mapa"
      >
        <Layers className="h-5 w-5 text-emerald-700" />
        <span className="hidden sm:inline">Capas</span>
      </button>

      {open && (
        <div className="absolute right-0 top-14 z-40 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
          <p className="text-sm font-extrabold text-slate-900">Mapa base oficial (IGN)</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => selectBase('pnoa_satellite')}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold transition-colors ${
                preferences.activeBaseLayer === 'pnoa_satellite'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Satellite className="h-5 w-5" />
              <span>Satélite PNOA</span>
            </button>

            <button
              type="button"
              onClick={() => selectBase('ign_topo')}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold transition-colors ${
                preferences.activeBaseLayer === 'ign_topo'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Map className="h-5 w-5" />
              <span>Caminos IGN</span>
            </button>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">
                Lindes Catastro (WMS)
              </span>
              <input
                type="checkbox"
                checked={preferences.showCadastreOverlay}
                onChange={(e) => onChange({ showCadastreOverlay: e.target.checked })}
                className="h-5 w-5 accent-emerald-700"
              />
            </label>

            {preferences.showCadastreOverlay && (
              <div className="mt-2.5">
                <div className="flex justify-between text-xs font-semibold text-slate-600">
                  <span>Transparencia lindes</span>
                  <span>{Math.round(preferences.cadastreOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={preferences.cadastreOpacity}
                  onChange={(e) =>
                    onChange({ cadastreOpacity: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-emerald-700"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
