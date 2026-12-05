'use client';

import {
  Apple,
  Carrot,
  Grape,
  House,
  MapPin,
  Shrub,
  Sprout,
  TreePine,
  Trees,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import {
  CROP_CATALOG,
  type CropIconKey,
  type LandCropType,
} from '@/domain/parcel.types';

const ICON_BY_KEY: Readonly<Record<CropIconKey, LucideIcon>> = {
  tree_pine: TreePine,
  trees: Trees,
  grape: Grape,
  sprout: Sprout,
  carrot: Carrot,
  wheat: Wheat,
  apple: Apple,
  house: House,
  shrub: Shrub,
  map_pin: MapPin,
};

export function CropIcon({
  cropType,
  className = 'h-4 w-4',
}: {
  readonly cropType: LandCropType;
  readonly className?: string;
}) {
  const meta = CROP_CATALOG[cropType];
  const Icon = ICON_BY_KEY[meta.iconKey];
  return <Icon className={className} aria-hidden="true" />;
}

interface CropBadgeProps {
  readonly cropType: LandCropType;
  readonly size?: 'sm' | 'md';
  readonly showLabel?: boolean;
  readonly short?: boolean;
}

export function CropBadge({
  cropType,
  size = 'md',
  showLabel = true,
  short = false,
}: CropBadgeProps) {
  const meta = CROP_CATALOG[cropType];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm'
      }`}
      style={{
        backgroundColor: meta.softBg,
        color: meta.textColor,
      }}
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: meta.fillColor }}
      />
      <CropIcon
        cropType={cropType}
        className={size === 'sm' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
      />
      {showLabel && (
        <span className="truncate">{short ? meta.shortLabel : meta.label}</span>
      )}
    </span>
  );
}
