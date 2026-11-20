'use client';

import { useCallback, useEffect, useRef, type PointerEvent } from 'react';

const MAX_TILT_DEG = 16;

/**
 * Effet "carte physique" en CSS pur : met à jour des variables CSS
 * (--rx, --ry, --mx, --my, --hover) sur l'élément cible via requestAnimationFrame,
 * sans aucun re-render React. Le rendu est défini dans globals.css (.card-tilt / .card-holo).
 *
 * - `targetRef` : élément qui tourne (reçoit les variables).
 * - `handlers`  : à poser sur un conteneur parent qui, lui, ne bouge pas (zone de capture stable).
 */
export function useCardTilt<T extends HTMLElement = HTMLDivElement>() {
  const targetRef = useRef<T>(null);
  const frame = useRef<number | null>(null);

  const cancelFrame = () => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  };

  useEffect(() => cancelFrame, []);

  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = targetRef.current;
    if (!el) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    cancelFrame();
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${((0.5 - y) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((x - 0.5) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
      el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      el.style.setProperty('--hover', '1');
      el.dataset.active = 'true';
    });
  }, []);

  const onPointerLeave = useCallback(() => {
    const el = targetRef.current;
    if (!el) return;
    cancelFrame();
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--hover', '0');
    el.dataset.active = 'false';
  }, []);

  return { targetRef, handlers: { onPointerMove, onPointerLeave } };
}
