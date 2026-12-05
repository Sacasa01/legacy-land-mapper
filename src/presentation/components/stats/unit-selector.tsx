'use client';

import { useState } from 'react';
import { ChevronDown, Ruler } from 'lucide-react';
import {
  FERRADO_PRESETS,
  type AreaUnit,
  type UserPreferences,
} from '@/domain/parcel.types';
import { sanitizeFerradoSqm } from '@/domain/area-converter';

interface UnitSelectorProps {
  readonly preferences: UserPreferences;
  readonly onChange: (patch: Partial<Omit<UserPreferences, 'id'>>) => void;
}

const UNIT_OPTIONS: readonly { readonly id: AreaUnit; readonly label: string }[] = [
  { id: 'ha', label: 'ha' },
  { id: 'ferrados', label: 'Ferrados' },
  { id: 'sqm', label: 'm²' },
];

export function UnitSelector({ preferences, onChange }: UnitSelectorProps) {
  const [showFerradoMenu, setShowFerradoMenu] = useState(false);
  const [customInput, setCustomInput] = useState(String(preferences.ferradoSqm));

  const applyCustomFerrado = () => {
    const parsed = Number(customInput);
    if (Number.isFinite(parsed) && parsed > 0) {
      const sanitized = sanitizeFerradoSqm(parsed);
      setCustomInput(String(sanitized));
      onChange({
        unit: 'ferrados',
        ferradoPresetId: 'custom',
        ferradoSqm: sanitized,
      });
      setShowFerradoMenu(false);
    }
  };

  return (
    <div className="relative flex items-center gap-1.5">
      <div
        className="inline-flex rounded-xl border border-slate-300 bg-white p-1 shadow-sm"
        role="group"
        aria-label="Unidad de superficie"
      >
        {UNIT_OPTIONS.map((option) => {
          const isActive = preferences.unit === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange({ unit: option.id })}
              className={`min-h-10 rounded-lg px-2 text-xs font-bold transition-colors sm:px-3 sm:text-sm ${
                isActive
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {preferences.unit === 'ferrados' && (
        <button
          type="button"
          onClick={() => setShowFerradoMenu((prev) => !prev)}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
          title="Ajustar tamaño del ferrado local"
        >
          <Ruler className="h-3.5 w-3.5" />
          <span>{preferences.ferradoSqm} m²</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}

      {showFerradoMenu && (
        <div className="absolute right-0 top-13 z-50 w-72 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl">
          <p className="text-sm font-bold text-slate-900">Tamaño del ferrado en tu concello</p>
          <div className="mt-2.5 space-y-1.5">
            {FERRADO_PRESETS.map((preset) => {
              const selected = preferences.ferradoSqm === preset.sqmPerFerrado;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setCustomInput(String(preset.sqmPerFerrado));
                    onChange({
                      unit: 'ferrados',
                      ferradoPresetId: preset.id,
                      ferradoSqm: preset.sqmPerFerrado,
                    });
                    setShowFerradoMenu(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{preset.region}</span>
                  <span className="font-mono font-bold">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 border-t border-slate-100 pt-3">
            <label
              htmlFor="custom-ferrado-sqm"
              className="block text-xs font-semibold text-slate-600"
            >
              Valor exacto personalizado (m²)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="custom-ferrado-sqm"
                type="number"
                min={100}
                max={2000}
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={applyCustomFerrado}
                className="min-h-11 shrink-0 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
