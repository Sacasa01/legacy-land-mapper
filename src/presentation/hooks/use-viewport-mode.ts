'use client';

import { useEffect, useState } from 'react';

export type ViewportMode = 'mobile' | 'tablet' | 'desktop';

export interface ViewportState {
  readonly mode: ViewportMode;
  readonly width: number;
  readonly height: number;
  readonly canHover: boolean;
}

function readViewportState(): ViewportState {
  if (typeof window === 'undefined') {
    return { mode: 'desktop', width: 1280, height: 800, canHover: true };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const mode: ViewportMode =
    width < 768 ? 'mobile' : width < 1200 ? 'tablet' : 'desktop';
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  return { mode, width, height, canHover };
}

export function useViewportMode(): ViewportState {
  const [state, setState] = useState<ViewportState>(() => readViewportState());

  useEffect(() => {
    const update = () => setState(readViewportState());
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);

  return state;
}
