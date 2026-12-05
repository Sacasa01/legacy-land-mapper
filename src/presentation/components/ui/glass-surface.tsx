'use client';

import type { ReactNode } from 'react';

interface GlassSurfaceProps {
  readonly children: ReactNode;
  readonly variant?: 'panel' | 'pill';
  readonly className?: string;
}

export function GlassSurface({
  children,
  variant = 'panel',
  className = '',
}: GlassSurfaceProps) {
  const baseClass = variant === 'pill' ? 'glass-pill' : 'glass-panel';
  return <div className={`${baseClass} ${className}`}>{children}</div>;
}
