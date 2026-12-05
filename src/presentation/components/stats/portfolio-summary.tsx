'use client';

import {
  CROP_CATALOG,
  type LandCropType,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';
import { formatArea } from '@/domain/area-converter';

interface PortfolioSummaryProps {
  readonly parcels: Parcel[];
  readonly preferences: UserPreferences;
  readonly activeCropFilter: LandCropType | 'all';
  readonly onSelectCropFilter: (crop: LandCropType | 'all') => void;
}

export function PortfolioSummary({
  parcels,
  preferences,
  activeCropFilter,
  onSelectCropFilter,
}: PortfolioSummaryProps) {
  const totalSqm = parcels.reduce((sum, item) => sum + item.areaSqm, 0);

  const byCrop = new Map<LandCropType, { count: number; areaSqm: number }>();
  for (const parcel of parcels) {
    const prev = byCrop.get(parcel.cropType) ?? { count: 0, areaSqm: 0 };
    byCrop.set(parcel.cropType, {
      count: prev.count + 1,
      areaSqm: prev.areaSqm + parcel.areaSqm,
    });
  }

  const breakdown = Array.from(byCrop.entries()).sort((a, b) => b[1].areaSqm - a[1].areaSqm);

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Patrimonio total
          </p>
          <p className="mt-0.5 text-2xl font-extrabold text-slate-900">
            {formatArea(totalSqm, preferences.unit, preferences.ferradoSqm)}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-100 px-3 py-1.5 text-right">
          <p className="text-lg font-extrabold text-emerald-900">{parcels.length}</p>
          <p className="text-xs font-semibold text-emerald-800">
            {parcels.length === 1 ? 'finca' : 'fincas'}
          </p>
        </div>
      </div>

      {breakdown.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSelectCropFilter('all')}
            className={`min-h-9 rounded-full px-3 text-xs font-bold transition-colors ${
              activeCropFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Todas ({parcels.length})
          </button>

          {breakdown.map(([cropType, stats]) => {
            const meta = CROP_CATALOG[cropType];
            const isSelected = activeCropFilter === cropType;
            return (
              <button
                key={cropType}
                type="button"
                onClick={() => onSelectCropFilter(isSelected ? 'all' : cropType)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-all ${
                  isSelected
                    ? 'ring-2 ring-slate-900 ring-offset-1'
                    : 'opacity-90 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: meta.fillColor,
                  color: meta.textColor,
                }}
              >
                <span>{meta.emoji}</span>
                <span>{stats.count}</span>
                <span className="opacity-90">
                  · {formatArea(stats.areaSqm, preferences.unit, preferences.ferradoSqm)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
