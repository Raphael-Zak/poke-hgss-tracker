'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type PointerEvent,
  type TouchEvent,
} from 'react';

const MAX_TILT_DEG = 16;

export interface UseCardTiltOptions {
  /**
   * - 'passive' (défaut, grille catalogue) : tilt tactile passif via Touch Events
   *   sans jamais bloquer le scroll vertical de la page.
   * - 'full' (modale de détail) : contrôle tactile complet via Pointer Events
   *   avec capture de pointeur (à associer à `touch-action: none` sur le conteneur).
   */
  touchMode?: 'passive' | 'full';
}

/**
 * Effet "carte physique" en CSS pur : met à jour des variables CSS
 * (--rx, --ry, --mx, --my, --hover) sur l'élément cible via requestAnimationFrame,
 * sans aucun re-render React. Le rendu est défini dans globals.css (.card-tilt / .card-holo).
 *
 * - `targetRef` : élément qui tourne (reçoit les variables et `data-active` / `data-touch-active`).
 * - `handlers`  : à poser sur un conteneur parent qui, lui, ne bouge pas (zone de capture stable).
 */
export function useCardTilt<T extends HTMLElement = HTMLDivElement>(
  options: UseCardTiltOptions = {}
) {
  const { touchMode = 'passive' } = options;
  const targetRef = useRef<T>(null);
  const frame = useRef<number | null>(null);
  const activePointerId = useRef<number | null>(null);

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  useEffect(() => cancelFrame, [cancelFrame]);

  const applyTilt = useCallback(
    (rect: DOMRect, clientX: number, clientY: number, isTouch: boolean) => {
      const el = targetRef.current;
      if (!el || rect.width <= 0 || rect.height <= 0) return;

      const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));

      cancelFrame();
      frame.current = requestAnimationFrame(() => {
        el.style.setProperty('--rx', `${((0.5 - y) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((x - 0.5) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        el.style.setProperty('--hover', '1');
        if (isTouch) {
          el.dataset.touchActive = 'true';
        } else {
          el.dataset.active = 'true';
        }
      });
    },
    [cancelFrame]
  );

  const resetTilt = useCallback(() => {
    const el = targetRef.current;
    if (!el) return;
    cancelFrame();
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--hover', '0');
    el.dataset.active = 'false';
    delete el.dataset.touchActive;
  }, [cancelFrame]);

  // Mode 'full' : Pointer Events complets (souris + tactile avec capture)
  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') return;
      activePointerId.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore si setPointerCapture n'est pas supporté
      }
      applyTilt(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY, true);
    },
    [applyTilt]
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') {
        applyTilt(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY, false);
        return;
      }
      if (touchMode === 'full' && activePointerId.current === e.pointerId) {
        applyTilt(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY, true);
      }
    },
    [applyTilt, touchMode]
  );

  const onPointerEnd = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (activePointerId.current !== e.pointerId) return;
      activePointerId.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      resetTilt();
    },
    [resetTilt]
  );

  const onPointerLeave = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse') return;
      resetTilt();
    },
    [resetTilt]
  );

  // Mode 'passive' : Touch Events légers et passifs (ne bloquent jamais le scroll vertical)
  const onTouchStart = useCallback(
    (e: TouchEvent<HTMLElement>) => {
      const touch = e.touches[0];
      if (!touch) return;
      applyTilt(e.currentTarget.getBoundingClientRect(), touch.clientX, touch.clientY, true);
    },
    [applyTilt]
  );

  const onTouchMove = useCallback(
    (e: TouchEvent<HTMLElement>) => {
      const touch = e.touches[0];
      if (!touch) return;
      applyTilt(e.currentTarget.getBoundingClientRect(), touch.clientX, touch.clientY, true);
    },
    [applyTilt]
  );

  const onTouchEnd = useCallback(() => {
    resetTilt();
  }, [resetTilt]);

  const handlers = useMemo(() => {
    if (touchMode === 'full') {
      return {
        onPointerDown,
        onPointerMove,
        onPointerUp: onPointerEnd,
        onPointerCancel: onPointerEnd,
        onPointerLeave,
      };
    }
    return {
      onPointerMove,
      onPointerLeave,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    };
  }, [
    touchMode,
    onPointerDown,
    onPointerMove,
    onPointerEnd,
    onPointerLeave,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
  ]);

  return { targetRef, handlers };
}
