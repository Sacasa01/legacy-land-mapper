'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap, MOTION_EASE_OUT, prefersReducedMotion } from './gsap-setup';

export function useAnimatedNumber(targetValue: number, durationSeconds = 0.45): number {
  const [displayValue, setDisplayValue] = useState(targetValue);
  const proxyRef = useRef({ value: targetValue });

  useEffect(() => {
    if (!Number.isFinite(targetValue)) return;

    if (prefersReducedMotion()) {
      proxyRef.current.value = targetValue;
      setDisplayValue(targetValue);
      return;
    }

    const tween = gsap.to(proxyRef.current, {
      value: targetValue,
      duration: durationSeconds,
      ease: MOTION_EASE_OUT,
      overwrite: 'auto',
      onUpdate: () => {
        setDisplayValue(proxyRef.current.value);
      },
    });

    return () => {
      tween.kill();
    };
  }, [targetValue, durationSeconds]);

  return displayValue;
}
