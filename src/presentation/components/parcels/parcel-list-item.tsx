'use client';

import {
  CROP_CATALOG,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';
import { formatArea } from '@/domain/area-converter';
import { formatDistanceLabel } from '@/domain/parcel-sorter';
import { CropIcon } from './crop-badge';

interface ParcelListItemProps {
  readonly parcel: Parcel;
  readonly preferences: UserPreferences;
  readonly maxAreaSqm: number;
  readonly isSelected: boolean;
  readonly distanceMeters?: number | null;
  readonly onSelect: (id: string) => void;
  readonly onHover: (id: string | null) => void;
}

export function ParcelListItem({
  parcel,
  preferences,
  maxAreaSqm,
  isSelected,
  distanceMeters,
  onSelect,
  onHover,
}: ParcelListItemProps) {
  const meta = CROP_CATALOG[parcel.cropType];
  const relativeWidth =
    maxAreaSqm > 0 ? Math.max(4, Math.min(100, (parcel.areaSqm / maxAreaSqm) * 100)) : 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(parcel.id)}
      onMouseEnter={() => onHover(parcel.id)}
      onMouseLeave={() => onHover(null)}
      className={`pressable relative flex min-h-17 w-full items-center justify-between gap-3 overflow-hidden rounded-2xl border px-3.5 py-3 text-left transition-colors ${
        isSelected
          ? 'border-emerald-600 bg-emerald-50/90 shadow-xs'
          : 'border-slate-200/90 bg-white/90 hover:border-emerald-400 hover:bg-white'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
          style={{ backgroundColor: meta.softBg, color: meta.textColor }}
        >
          <CropIcon cropType={parcel.cropType} className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[16px] font-extrabold leading-snug text-slate-950">
            {parcel.name}
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-slate-500">
            {meta.shortLabel} · {parcel.municipality}
            {typeof distanceMeters === 'number' && (
              <span className="ml-1.5 font-bold text-sky-700">
                · {formatDistanceLabel(distanceMeters)}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p className="tabular-nums text-[16px] font-extrabold text-emerald-950">
          {formatArea(parcel.areaSqm, preferences.unit, preferences.ferradoSqm)}
        </p>
      </div>

      {/* Barra sutil de peso relativo respecto a la finca más grande */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 opacity-60"
        style={{
          width: `${relativeWidth}%`,
          backgroundColor: meta.fillColor,
        }}
      />
    </button>
  );
}
