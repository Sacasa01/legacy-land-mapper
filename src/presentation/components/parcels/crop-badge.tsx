'use client';

import {
  Apple,
  Carrot,
  Home,
  MapPin,
  Shrub,
  Sprout,
  TreePine,
  Trees,
  Wheat,
  Wine,
  type LucideIcon,
} from 'lucide-react';
import { CROP_CATALOG, type LandCropType } from '@/domain/parcel.types';

const CROP_ICON_MAP: Readonly<Record<LandCropType, LucideIcon>> = {
  forest_pine: TreePine,
  forest_eucalyptus: Trees,
  vineyard: Wine,
  meadow: Sprout,
  orchard: Carrot,
  grain: Wheat,
  fruit_trees: Apple,
  building: Home,
  scrubland: Shrub,
  other: MapPin,
};

interface CropBadgeProps {
  readonly cropType: LandCropType;
  readonly size?: 'sm' | 'md';
  readonly showLabel?: boolean;
}

export function CropBadge({
  cropType,
  size = 'md',
  showLabel = true,
}: CropBadgeProps) {
  const meta = CROP_CATALOG[cropType];
  const Icon = CROP_ICON_MAP[cropType];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold shadow-sm ${
        size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
      }`}
      style={{
        backgroundColor: meta.fillColor,
        color: meta.textColor,
      }}
    >
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} />
      {showLabel && <span className="truncate">{meta.label}</span>}
    </span>
  );
}
