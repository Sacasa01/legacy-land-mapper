'use client';

import { useState } from 'react';
import { ChevronDown, Ruler, X } from 'lucide-react';
import {
  FERRADO_PRESETS,
  type AreaUnit,
  type UserPreferences,
} from '@/domain/parcel.types';
import { sanitizeFerradoSqm } from '@/domain/area-converter';
import { SegmentedTabs, type SegmentedOption } from '../ui/segmented-tabs';

interface UnitSelectorProps {
  readonly preferences: UserPreferences;
  readonly onChange: (patch: Partial<Omit<UserPreferences, 'id'>>) => void;
}

const UNIT_OPTIONS: readonly SegmentedOption<AreaUnit>[] = [
  { id: 'ferrados', label: 'Ferrados', shortLabel: 'Ferr.' },
  { id: 'ha', label: 'ha' },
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
      <SegmentedTabs
        options={UNIT_OPTIONS}
        value={preferences.unit}
        onChange={(unit) => onChange({ unit })}
        ariaLabel="Unidad de superficie"
        size="sm"
        className="w-[184px] sm:w-[228px]"
      />

      {preferences.unit === 'ferrados' && (
        <button
          type="button"
          onClick={() => setShowFerradoMenu((prev) => !prev)}
          className="pressable inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-950 hover:bg-emerald-100"
          title="Cambiar los m² del ferrado en tu concello"
          aria-expanded={showFerradoMenu}
        >
          <Ruler className="h-3.5 w-3.5 text-emerald-700" />
          <span className="tabular-nums">{preferences.ferradoSqm} m²</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}

      {showFerradoMenu && (
        <div
          className="glass-panel popover-enter absolute right-0 top-13 z-50 w-80 max-w-[calc(100vw-24px)] rounded-3xl p-4"
          style={{ transformOrigin: 'top right' }}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold text-slate-900">
              Tamaño del ferrado en tu concello
            </p>
            <button
              type="button"
              onClick={() => setShowFerradoMenu(false)}
              aria-label="Cerrar selector de ferrado"
              className="pressable flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-1.5">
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
                  className={`pressable flex min-h-12 w-full items-center justify-between rounded-2xl border px-3.5 py-2 text-left text-sm ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 font-extrabold text-emerald-950'
                      : 'border-slate-200 bg-white/80 font-semibold text-slate-700 hover:bg-white'
                  }`}
                >
                  <span>{preset.region}</span>
                  <span className="tabular-nums font-extrabold">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3.5 border-t border-slate-200/80 pt-3">
            <label
              htmlFor="custom-ferrado-sqm"
              className="block text-xs font-bold text-slate-700"
            >
              Otro valor exacto (m² por ferrado)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="custom-ferrado-sqm"
                type="number"
                min={100}
                max={2000}
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={applyCustomFerrado}
                className="pressable min-h-11 shrink-0 rounded-xl bg-emerald-700 px-4 text-sm font-extrabold text-white hover:bg-emerald-800"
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
