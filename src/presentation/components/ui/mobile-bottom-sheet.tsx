'use client';

import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  gsap,
  MOTION_EASE_DRAWER,
  prefersReducedMotion,
} from '@/presentation/motion/gsap-setup';

export type SheetSnap = 'peek' | 'half' | 'full';

interface MobileBottomSheetProps {
  readonly snap: SheetSnap;
  readonly onSnapChange: (next: SheetSnap) => void;
  readonly peekTitle: string;
  readonly peekSubtitle: string;
  readonly children: ReactNode;
}

const SHEET_HEIGHT_RATIO = 0.9;
const PEEK_VISIBLE_PX = 112;
const HALF_VISIBLE_RATIO = 0.52;
const FLICK_VELOCITY_THRESHOLD = 0.11;

function getTranslateYForSnap(snap: SheetSnap, viewportHeight: number): number {
  const sheetHeight = viewportHeight * SHEET_HEIGHT_RATIO;
  switch (snap) {
    case 'full':
      return 0;
    case 'half':
      return Math.max(0, sheetHeight - viewportHeight * HALF_VISIBLE_RATIO);
    case 'peek':
      return Math.max(0, sheetHeight - PEEK_VISIBLE_PX);
  }
}

export function MobileBottomSheet({
  snap,
  onSnapChange,
  peekTitle,
  peekSubtitle,
  children,
}: MobileBottomSheetProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const currentYRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientY: number;
    startTranslateY: number;
    startTime: number;
    moved: boolean;
  } | null>(null);

  const animateToSnap = useCallback((targetSnap: SheetSnap, immediate = false) => {
    const el = sheetRef.current;
    if (!el || typeof window === 'undefined') return;
    const targetY = getTranslateYForSnap(targetSnap, window.innerHeight);
    currentYRef.current = targetY;

    if (immediate || prefersReducedMotion()) {
      gsap.set(el, { y: targetY });
    } else {
      gsap.to(el, {
        y: targetY,
        duration: 0.34,
        ease: MOTION_EASE_DRAWER,
        overwrite: 'auto',
      });
    }
  }, []);

  useEffect(() => {
    animateToSnap(snap, false);
  }, [snap, animateToSnap]);

  useEffect(() => {
    const onResize = () => animateToSnap(snap, true);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [snap, animateToSnap]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.active) return;
    const target = event.target as HTMLElement;
    if (target.closest('button[data-no-drag="true"]')) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startClientY: event.clientY,
      startTranslateY: currentYRef.current,
      startTime: performance.now(),
      moved: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = sheetRef.current;
    if (!drag?.active || drag.pointerId !== event.pointerId || !el) return;

    const deltaY = event.clientY - drag.startClientY;
    if (Math.abs(deltaY) > 6) drag.moved = true;

    const maxY = getTranslateYForSnap('peek', window.innerHeight);
    let nextY = drag.startTranslateY + deltaY;

    // Amortiguación suave (rubber-band) en los límites superior e inferior
    if (nextY < 0) {
      nextY = nextY * 0.25;
    } else if (nextY > maxY) {
      nextY = maxY + (nextY - maxY) * 0.25;
    }

    currentYRef.current = nextY;
    gsap.set(el, { y: nextY });
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag?.active || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (!drag.moved) return;

    const elapsedMs = Math.max(1, performance.now() - drag.startTime);
    const deltaY = event.clientY - drag.startClientY;
    const velocity = deltaY / elapsedMs;

    const vh = window.innerHeight;
    const yFull = getTranslateYForSnap('full', vh);
    const yHalf = getTranslateYForSnap('half', vh);
    const yPeek = getTranslateYForSnap('peek', vh);

    let nextSnap: SheetSnap = snap;

    if (velocity < -FLICK_VELOCITY_THRESHOLD) {
      nextSnap = snap === 'peek' ? 'half' : 'full';
    } else if (velocity > FLICK_VELOCITY_THRESHOLD) {
      nextSnap = snap === 'full' ? 'half' : 'peek';
    } else {
      const y = currentYRef.current;
      const distances: Array<{ s: SheetSnap; d: number }> = [
        { s: 'full', d: Math.abs(y - yFull) },
        { s: 'half', d: Math.abs(y - yHalf) },
        { s: 'peek', d: Math.abs(y - yPeek) },
      ];
      distances.sort((a, b) => a.d - b.d);
      nextSnap = distances[0]?.s ?? 'half';
    }

    onSnapChange(nextSnap);
    animateToSnap(nextSnap, false);
  };

  const toggleAccessibleButton = () => {
    onSnapChange(snap === 'peek' ? 'half' : 'peek');
  };

  return (
    <section
      ref={sheetRef}
      aria-label="Panel de fincas"
      className="glass-panel fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-[28px] will-change-transform xl:hidden"
      style={{
        height: `${SHEET_HEIGHT_RATIO * 100}dvh`,
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* Cabecera arrastrable + botón explícito para personas mayores que prefieren tocar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="shrink-0 touch-none select-none px-4 pb-3 pt-2.5"
      >
        <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-slate-300" />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold leading-tight text-slate-950">
              {peekTitle}
            </p>
            <p className="tabular-nums truncate text-sm font-bold text-emerald-800">
              {peekSubtitle}
            </p>
          </div>

          <button
            type="button"
            data-no-drag="true"
            onClick={toggleAccessibleButton}
            className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-slate-900 px-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-slate-800"
          >
            {snap === 'peek' ? (
              <>
                <span>Ver lista</span>
                <ChevronUp className="h-4 w-4" />
              </>
            ) : (
              <>
                <span>Ver mapa</span>
                <ChevronDown className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Contenido scrollable independiente con inercia nativa de iOS */}
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain border-t border-slate-200/70 px-4 pb-8 pt-3"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {children}
      </div>
    </section>
  );
}
