'use client';

import { useMemo } from 'react';
import {
  CROP_CATALOG,
  type GeoJsonParcelGeometry,
  type LandCropType,
} from '@/domain/parcel.types';
import { geometryToSvgPath } from '@/domain/parcel-geometry';

interface ParcelShapePreviewProps {
  readonly geometry: GeoJsonParcelGeometry;
  readonly cropType: LandCropType;
  readonly size?: number;
}

export function ParcelShapePreview({
  geometry,
  cropType,
  size = 76,
}: ParcelShapePreviewProps) {
  const meta = CROP_CATALOG[cropType];
  const pathData = useMemo(
    () => geometryToSvgPath(geometry, size, size, 10),
    [geometry, size],
  );

  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-2xl border border-slate-200/80"
      style={{
        width: size,
        height: size,
        backgroundColor: meta.softBg,
      }}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <path
          d={pathData}
          fill={meta.fillColor}
          fillOpacity={0.35}
          stroke={meta.fillColor}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
