'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  CROP_CATALOG,
  type LandCropType,
  type UserPreferences,
} from '@/domain/parcel.types';
import {
  convertAreaFromSqm,
  formatArea,
  formatSecondaryAreas,
  getUnitShortSuffix,
} from '@/domain/area-converter';
import type { PortfolioStats } from '@/domain/parcel-sorter';
import { useAnimatedNumber } from '@/presentation/motion/use-animated-number';
import { CropIcon } from '../parcels/crop-badge';

interface PortfolioSummaryProps {
  readonly stats: PortfolioStats;
  readonly preferences: UserPreferences;
  readonly activeCropFilter: LandCropType | 'all';
  readonly onSelectCropFilter: (crop: LandCropType | 'all') => void;
  readonly onHoverCrop?: (crop: LandCropType | null) => void;
}

const INITIAL_VISIBLE_CROPS = 4;

export function PortfolioSummary({
  stats,
  preferences,
  activeCropFilter,
  onSelectCropFilter,
  onHoverCrop,
}: PortfolioSummaryProps) {
  const [expanded, setExpanded] = useState(false);

  const numericTotal = convertAreaFromSqm(
    stats.totalAreaSqm,
    preferences.unit,
    preferences.ferradoSqm,
  );
  const animatedTotal = useAnimatedNumber(numericTotal, 0.45);

  const formattedHeroTotal =
    preferences.unit === 'sqm'
      ? `${Math.round(animatedTotal).toLocaleString('es-ES')} m²`
      : `${animatedTotal.toLocaleString('es-ES', {
          minimumFractionDigits: preferences.unit === 'ha' ? 2 : 1,
          maximumFractionDigits:
            preferences.unit === 'ha' ? (animatedTotal < 1 ? 3 : 2) : animatedTotal >= 100 ? 1 : 2,
        })} ${getUnitShortSuffix(preferences.unit)}`;

  const visibleCrops = expanded
    ? stats.byCrop
    : stats.byCrop.slice(0, INITIAL_VISIBLE_CROPS);
  const hiddenCount = Math.max(0, stats.byCrop.length - INITIAL_VISIBLE_CROPS);

  return (
    <section className="rounded-3xl border border-slate-200/90 bg-white/90 p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Patrimonio total
          </p>
          <p
            aria-live="polite"
            className="tabular-nums mt-0.5 text-3xl font-extrabold tracking-tight text-slate-950"
          >
            {formattedHeroTotal}
          </p>
          <p className="tabular-nums mt-1 text-xs font-semibold text-slate-500">
            {formatSecondaryAreas(
              stats.totalAreaSqm,
              preferences.unit,
              preferences.ferradoSqm,
            )}
            {preferences.unit === 'ferrados' ? ` · 1 ferr. = ${preferences.ferradoSqm} m²` : ''}
          </p>
        </div>

        <div className="shrink-0 rounded-2xl bg-emerald-50 px-3.5 py-2 text-center ring-1 ring-emerald-200/80">
          <p className="tabular-nums text-xl font-extrabold leading-none text-emerald-900">
            {stats.totalCount}
          </p>
          <p className="mt-1 text-xs font-bold text-emerald-800">
            {stats.totalCount === 1 ? 'finca' : 'fincas'}
          </p>
        </div>
      </div>

      {/* Barra proporcional segmentada por cultivo (estilo GitHub Languages) */}
      {stats.byCrop.length > 0 && (
        <>
          <div
            className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200/80"
            role="img"
            aria-label="Distribución proporcional de superficie por cultivo"
          >
            {stats.byCrop.map((entry) => {
              const meta = CROP_CATALOG[entry.cropType];
              const isDimmed =
                activeCropFilter !== 'all' && activeCropFilter !== entry.cropType;
              return (
                <button
                  key={entry.cropType}
                  type="button"
                  title={`${meta.label}: ${entry.count} fincas · ${formatArea(entry.areaSqm, preferences.unit, preferences.ferradoSqm)} (${Math.round(entry.percentage)}%)`}
                  onClick={() =>
                    onSelectCropFilter(
                      activeCropFilter === entry.cropType ? 'all' : entry.cropType,
                    )
                  }
                  onMouseEnter={() => onHoverCrop?.(entry.cropType)}
                  onMouseLeave={() => onHoverCrop?.(null)}
                  className="h-full transition-opacity duration-150 first:rounded-l-full last:rounded-r-full"
                  style={{
                    width: `${Math.max(entry.percentage, 1.5)}%`,
                    backgroundColor: meta.fillColor,
                    opacity: isDimmed ? 0.25 : 1,
                  }}
                />
              );
            })}
          </div>

          {/* Chip claro si hay un filtro activo para quitarlo con 1 toque */}
          {activeCropFilter !== 'all' && (
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-950 ring-1 ring-emerald-200">
              <span>
                Mostrando solo: <strong>{CROP_CATALOG[activeCropFilter].label}</strong>
              </span>
              <button
                type="button"
                onClick={() => onSelectCropFilter('all')}
                className="pressable inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-extrabold text-emerald-900 shadow-2xs"
              >
                <X className="h-3.5 w-3.5" />
                <span>Ver todas</span>
              </button>
            </div>
          )}

          {/* Leyenda clara con el nombre completo del cultivo, nº de fincas y medida activa */}
          <div className="mt-3 space-y-1">
            {visibleCrops.map((entry) => {
              const meta = CROP_CATALOG[entry.cropType];
              const isSelected = activeCropFilter === entry.cropType;
              const isDimmed = activeCropFilter !== 'all' && !isSelected;

              return (
                <button
                  key={entry.cropType}
                  type="button"
                  onClick={() =>
                    onSelectCropFilter(isSelected ? 'all' : entry.cropType)
                  }
                  onMouseEnter={() => onHoverCrop?.(entry.cropType)}
                  onMouseLeave={() => onHoverCrop?.(null)}
                  className={`pressable flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-2.5 py-1.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 ring-1 ring-emerald-500'
                      : 'hover:bg-slate-50'
                  } ${isDimmed ? 'opacity-50' : ''}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: meta.softBg, color: meta.textColor }}
                    >
                      <CropIcon cropType={entry.cropType} className="h-4 w-4" />
                    </span>
                    <span className="truncate text-sm font-bold text-slate-900">
                      {meta.shortLabel}
                    </span>
                    <span className="tabular-nums shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
                      {entry.count}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-baseline gap-2">
                    <span className="tabular-nums text-sm font-extrabold text-slate-900">
                      {formatArea(
                        entry.areaSqm,
                        preferences.unit,
                        preferences.ferradoSqm,
                      )}
                    </span>
                    <span className="tabular-nums w-9 text-right text-xs font-bold text-slate-500">
                      {Math.round(entry.percentage)}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="pressable mt-1.5 flex min-h-10 w-full items-center justify-center gap-1 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  <span>Mostrar menos cultivos</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  <span>Ver {hiddenCount} cultivos más</span>
                </>
              )}
            </button>
          )}
        </>
      )}
    </section>
  );
}
