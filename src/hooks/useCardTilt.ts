'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type PointerEvent,
} from 'react';

const MAX_TILT_DEG = 16;

export interface UseCardTiltOptions {
  /**
   * - 'none' (défaut, grille catalogue) : souris uniquement (aucun listener tactile
   *   pour garantir un scroll natif 100 % fluide sur mobile).
   * - 'full' (modale de détail) : contrôle tactile complet via Pointer Events
   *   avec capture de pointeur et mise en cache de `getBoundingClientRect()` au `onPointerDown`
   *   (à associer à `touch-action: none` sur le conteneur).
   */
  touchMode?: 'none' | 'full';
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
  const { touchMode = 'none' } = options;
  const targetRef = useRef<T>(null);
  const frame = useRef<number | null>(null);
  const activePointerId = useRef<number | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const pendingCoordsRef = useRef<{ x: number; y: number; isTouch: boolean } | null>(null);

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    pendingCoordsRef.current = null;
  }, []);

  useEffect(() => cancelFrame, [cancelFrame]);

  const flushTilt = useCallback(() => {
    frame.current = null;
    const el = targetRef.current;
    const pending = pendingCoordsRef.current;
    if (!el || !pending) return;
    pendingCoordsRef.current = null;

    const { x, y, isTouch } = pending;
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
  }, []);

  const scheduleTilt = useCallback(
    (rect: DOMRect, clientX: number, clientY: number, isTouch: boolean) => {
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
      pendingCoordsRef.current = { x, y, isTouch };

      if (frame.current === null) {
        frame.current = requestAnimationFrame(flushTilt);
      }
    },
    [flushTilt]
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

  // Mode 'full' : Pointer Events complets (souris + tactile avec cache rect et capture)
  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') return;
      activePointerId.current = e.pointerId;
      const rect = e.currentTarget.getBoundingClientRect();
      cachedRectRef.current = rect;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore si setPointerCapture n'est pas supporté
      }
      scheduleTilt(rect, e.clientX, e.clientY, true);
    },
    [scheduleTilt]
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') {
        scheduleTilt(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY, false);
        return;
      }
      if (touchMode === 'full' && activePointerId.current === e.pointerId) {
        const rect = cachedRectRef.current ?? e.currentTarget.getBoundingClientRect();
        scheduleTilt(rect, e.clientX, e.clientY, true);
      }
    },
    [scheduleTilt, touchMode]
  );

  const onPointerEnd = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (activePointerId.current !== e.pointerId) return;
      activePointerId.current = null;
      cachedRectRef.current = null;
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
    };
  }, [touchMode, onPointerDown, onPointerMove, onPointerEnd, onPointerLeave]);

  return { targetRef, handlers };
}
