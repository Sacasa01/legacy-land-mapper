import gsap from 'gsap';

export const MOTION_EASE_OUT = 'power3.out';
export const MOTION_EASE_DRAWER = 'power4.out';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export { gsap };
