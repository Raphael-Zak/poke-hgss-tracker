'use client';

import { useEffect, useRef } from 'react';

const PARALLAX_LAYERS = [
  { speed: 0.14, tile: 480 },
  { speed: 0.26, tile: 640 },
  { speed: 0.4, tile: 780 },
] as const;

export function StarfieldBackground() {
  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return;

    let rafId: number | null = null;

    const applyParallax = () => {
      rafId = null;
      const scrollY = window.scrollY;
      for (let i = 0; i < PARALLAX_LAYERS.length; i++) {
        const el = layerRefs.current[i];
        if (!el) continue;
        const { speed, tile } = PARALLAX_LAYERS[i];
        const offset = -((scrollY * speed) % tile);
        el.style.transform = `translate3d(0, ${offset}px, 0)`;
      }
    };

    const handleScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyParallax);
      }
    };

    applyParallax();
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      {/* Calque 1 : Étoiles vertes lointaines (2 sous-calques asynchrones) */}
      <div
        ref={(el) => {
          layerRefs.current[0] = el;
        }}
        className="starfield-parallax starfield-parallax-far"
      >
        <div className="starfield-layer starfield-layer-far-a" />
        <div className="starfield-layer starfield-layer-far-b" />
      </div>

      {/* Calque 2 : Étoiles vertes intermédiaires (2 sous-calques asynchrones) */}
      <div
        ref={(el) => {
          layerRefs.current[1] = el;
        }}
        className="starfield-parallax starfield-parallax-mid"
      >
        <div className="starfield-layer starfield-layer-mid-a" />
        <div className="starfield-layer starfield-layer-mid-b" />
      </div>

      {/* Calque 3 : Étoiles vertes proches (2 sous-calques asynchrones) */}
      <div
        ref={(el) => {
          layerRefs.current[2] = el;
        }}
        className="starfield-parallax starfield-parallax-near"
      >
        <div className="starfield-layer starfield-layer-near-a" />
        <div className="starfield-layer starfield-layer-near-b" />
      </div>
    </div>
  );
}
