'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type MouseEvent,
  type PointerEvent,
} from 'react';

const MAX_TILT_DEG = 16;
const HOLD_DELAY_MS = 200;
const MOVE_CANCEL_THRESHOLD_SQ = 8 * 8;

export interface UseCardTiltOptions {
  /**
   * - 'none' : souris uniquement (aucun listener tactile).
   * - 'press' (grille catalogue) : activation tactile légère via Pointer Events uniquement
   *   (`onPointerDown` / `onPointerMove` / `onPointerUp` / `onPointerCancel`), sans capture de pointeur
   *   ni listener `touchmove` non-passif — couplé à `touch-pan-y`, un scroll vertical déclenche
   *   immédiatement `pointercancel` et préserve un scroll 100 % fluide.
   * - 'hold' : appui maintenu ~200 ms avant d'activer le tilt tactile.
   * - 'immediate' (modale de détail) : contrôle tactile immédiat via Pointer Events
   *   avec capture de pointeur et mise en cache de `getBoundingClientRect()` au `onPointerDown`
   *   (à associer à `touch-action: none` sur le conteneur).
   */
  touchMode?: 'none' | 'press' | 'hold' | 'immediate';
}

/**
 * Effet "carte physique" en CSS pur : met à jour des variables CSS
 * (--rx, --ry, --mx, --my, --hover) sur l'élément cible via requestAnimationFrame,
 * sans aucun re-render React. Le rendu est défini dans globals.css (.card-tilt / .card-holo).
 *
 * - `containerRef` : conteneur parent fixe (requis pour `touchMode: 'hold'` afin d'attacher un listener `touchmove` non-passif).
 * - `targetRef`    : élément qui tourne (reçoit les variables et `data-active` / `data-touch-active`).
 * - `handlers`     : à poser sur le conteneur parent fixe.
 */
export function useCardTilt<
  TTarget extends HTMLElement = HTMLDivElement,
  TContainer extends HTMLElement = HTMLDivElement,
>(options: UseCardTiltOptions = {}) {
  const { touchMode = 'none' } = options;
  const containerRef = useRef<TContainer>(null);
  const targetRef = useRef<TTarget>(null);
  const frame = useRef<number | null>(null);
  const activePointerId = useRef<number | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const pendingCoordsRef = useRef<{ x: number; y: number; isTouch: boolean } | null>(null);

  // Refs dédiées au mode 'hold'
  const holdTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const isHoldActiveRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    pendingCoordsRef.current = null;
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const clearSuppressTimer = useCallback(() => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelFrame();
      clearHoldTimer();
      clearSuppressTimer();
    };
  }, [cancelFrame, clearHoldTimer, clearSuppressTimer]);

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

  // Mode 'hold' : listeners natifs sur containerRef (`touchmove` en { passive: false })
  useEffect(() => {
    if (touchMode !== 'hold') return;
    const container = containerRef.current;
    if (!container) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        clearHoldTimer();
        touchStartPosRef.current = null;
        return;
      }
      const touch = e.touches[0];
      touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
      clearHoldTimer();

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        const startPos = touchStartPosRef.current;
        if (!startPos) return;

        isHoldActiveRef.current = true;
        suppressNextClickRef.current = true;
        const rect = container.getBoundingClientRect();
        cachedRectRef.current = rect;
        scheduleTilt(rect, startPos.x, startPos.y, true);
      }, HOLD_DELAY_MS);
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;

      if (isHoldActiveRef.current) {
        if (e.cancelable) e.preventDefault();
        const rect = cachedRectRef.current ?? container.getBoundingClientRect();
        scheduleTilt(rect, touch.clientX, touch.clientY, true);
        return;
      }

      if (holdTimerRef.current !== null && touchStartPosRef.current) {
        const dx = touch.clientX - touchStartPosRef.current.x;
        const dy = touch.clientY - touchStartPosRef.current.y;
        if (dx * dx + dy * dy > MOVE_CANCEL_THRESHOLD_SQ) {
          clearHoldTimer();
          touchStartPosRef.current = null;
        }
      }
    };

    const handleTouchEnd = () => {
      clearHoldTimer();
      touchStartPosRef.current = null;
      cachedRectRef.current = null;

      if (isHoldActiveRef.current) {
        isHoldActiveRef.current = false;
        resetTilt();
        clearSuppressTimer();
        suppressResetTimerRef.current = window.setTimeout(() => {
          suppressNextClickRef.current = false;
          suppressResetTimerRef.current = null;
        }, 400);
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      clearHoldTimer();
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [touchMode, clearHoldTimer, clearSuppressTimer, scheduleTilt, resetTilt]);

  // Modes 'press' & 'immediate' : Pointer Events (sans capture en 'press' pour laisser touch-pan-y scroller)
  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (document.documentElement.dataset.lowGpu === 'true') return;
      if (e.pointerType === 'mouse') return;
      activePointerId.current = e.pointerId;
      const rect = e.currentTarget.getBoundingClientRect();
      cachedRectRef.current = rect;
      if (touchMode === 'immediate') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore si setPointerCapture n'est pas supporté
        }
      }
      scheduleTilt(rect, e.clientX, e.clientY, true);
    },
    [scheduleTilt, touchMode]
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (document.documentElement.dataset.lowGpu === 'true') return;
      if (e.pointerType === 'mouse') {
        scheduleTilt(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY, false);
        return;
      }
      if (
        (touchMode === 'immediate' || touchMode === 'press') &&
        activePointerId.current === e.pointerId
      ) {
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
      if (touchMode === 'immediate') {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
      }
      resetTilt();
    },
    [resetTilt, touchMode]
  );

  const onPointerLeave = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') {
        resetTilt();
        return;
      }
      if (touchMode === 'press' && activePointerId.current === e.pointerId) {
        activePointerId.current = null;
        cachedRectRef.current = null;
        resetTilt();
      }
    },
    [resetTilt, touchMode]
  );

  const onClickCapture = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (!suppressNextClickRef.current) return;
      suppressNextClickRef.current = false;
      clearSuppressTimer();
      e.preventDefault();
      e.stopPropagation();
    },
    [clearSuppressTimer]
  );

  const onContextMenu = useCallback((e: MouseEvent<HTMLElement>) => {
    if (
      isHoldActiveRef.current ||
      holdTimerRef.current !== null ||
      activePointerId.current !== null ||
      suppressNextClickRef.current
    ) {
      e.preventDefault();
    }
  }, []);

  const handlers = useMemo(() => {
    if (touchMode === 'immediate' || touchMode === 'press') {
      return {
        onPointerDown,
        onPointerMove,
        onPointerUp: onPointerEnd,
        onPointerCancel: onPointerEnd,
        onPointerLeave,
        onContextMenu,
      };
    }
    if (touchMode === 'hold') {
      return {
        onPointerMove,
        onPointerLeave,
        onClickCapture,
        onContextMenu,
      };
    }
    return {
      onPointerMove,
      onPointerLeave,
    };
  }, [
    touchMode,
    onPointerDown,
    onPointerMove,
    onPointerEnd,
    onPointerLeave,
    onClickCapture,
    onContextMenu,
  ]);

  return { containerRef, targetRef, handlers };
}
