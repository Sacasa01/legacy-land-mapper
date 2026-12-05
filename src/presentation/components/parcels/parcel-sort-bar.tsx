'use client';

import { ArrowDownWideNarrow, ArrowUpNarrowWide, Layers3, MapPin, SortAsc } from 'lucide-react';
import type { ParcelSortOrder } from '@/domain/parcel.types';

interface ParcelSortBarProps {
  readonly sortBy: ParcelSortOrder;
  readonly hasUserLocation: boolean;
  readonly resultCount: number;
  readonly onChangeSort: (next: ParcelSortOrder) => void;
}

export function ParcelSortBar({
  sortBy,
  hasUserLocation,
  resultCount,
  onChangeSort,
}: ParcelSortBarProps) {
  const options: Array<{
    readonly id: ParcelSortOrder;
    readonly label: string;
    readonly icon: typeof ArrowDownWideNarrow;
    readonly disabled?: boolean;
  }> = [
    { id: 'area_desc', label: 'Más grandes', icon: ArrowDownWideNarrow },
    { id: 'area_asc', label: 'Más pequeñas', icon: ArrowUpNarrowWide },
    { id: 'name_asc', label: 'A–Z', icon: SortAsc },
    { id: 'crop_group', label: 'Por cultivo', icon: Layers3 },
  ];

  if (hasUserLocation) {
    options.push({ id: 'distance_asc', label: 'Más cercanas', icon: MapPin });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Ordenar fincas ({resultCount})
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {options.map((option) => {
          const Icon = option.icon;
          const isActive = sortBy === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChangeSort(option.id)}
              className={`pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
