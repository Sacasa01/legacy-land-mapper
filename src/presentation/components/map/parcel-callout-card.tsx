'use client';

import { X } from 'lucide-react';
import {
  CROP_CATALOG,
  type Parcel,
  type UserPreferences,
} from '@/domain/parcel.types';
import { formatArea, formatSecondaryAreas } from '@/domain/area-converter';
import { CropIcon } from '../parcels/crop-badge';

interface ParcelHoverCardProps {
  readonly parcel: Parcel;
  readonly screenX: number;
  readonly screenY: number;
  readonly preferences: UserPreferences;
}

export function ParcelHoverCard({
  parcel,
  screenX,
  screenY,
  preferences,
}: ParcelHoverCardProps) {
  const meta = CROP_CATALOG[parcel.cropType];

  return (
    <div
      className="glass-panel callout-enter pointer-events-none fixed z-40 w-64 rounded-2xl p-3.5"
      style={{
        left: `${Math.min(screenX + 18, typeof window !== 'undefined' ? window.innerWidth - 276 : screenX + 18)}px`,
        top: `${Math.max(16, screenY - 24)}px`,
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: meta.softBg, color: meta.textColor }}
        >
          <CropIcon cropType={parcel.cropType} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-extrabold leading-tight text-slate-900">
            {parcel.name}
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-slate-600">
            {meta.shortLabel} · {parcel.municipality}
          </p>
        </div>
      </div>

      <div className="mt-2.5 border-t border-slate-200/80 pt-2">
        <p className="tabular-nums text-lg font-extrabold text-emerald-900">
          {formatArea(parcel.areaSqm, preferences.unit, preferences.ferradoSqm)}
        </p>
        <p className="tabular-nums text-xs font-medium text-slate-500">
          {formatSecondaryAreas(parcel.areaSqm, preferences.unit, preferences.ferradoSqm)}
        </p>
      </div>
    </div>
  );
}

interface DisambiguationCardProps {
  readonly candidates: Parcel[];
  readonly preferences: UserPreferences;
  readonly onPick: (parcelId: string) => void;
  readonly onClose: () => void;
}

export function ParcelDisambiguationCard({
  candidates,
  preferences,
  onPick,
  onClose,
}: DisambiguationCardProps) {
  return (
    <div className="glass-panel callout-enter absolute bottom-32 left-1/2 z-40 w-[92%] max-w-sm -translate-x-1/2 rounded-3xl p-4 xl:bottom-8">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-extrabold text-slate-900">
          Hay {candidates.length} fincas juntas aquí. ¿Cuál quieres ver?
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar selector"
          className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {candidates.map((parcel) => {
          const meta = CROP_CATALOG[parcel.cropType];
          return (
            <button
              key={parcel.id}
              type="button"
              onClick={() => onPick(parcel.id)}
              className="pressable flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-3 py-2 text-left hover:border-emerald-500"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: meta.softBg, color: meta.textColor }}
                >
                  <CropIcon cropType={parcel.cropType} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-slate-900">
                    {parcel.name}
                  </p>
                  <p className="truncate text-xs font-medium text-slate-500">
                    {meta.shortLabel}
                  </p>
                </div>
              </div>
              <span className="tabular-nums shrink-0 text-sm font-extrabold text-emerald-900">
                {formatArea(parcel.areaSqm, preferences.unit, preferences.ferradoSqm)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
