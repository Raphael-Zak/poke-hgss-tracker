'use client';

import { useEffect, useRef, useState } from 'react';

interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  initialDelay?: number;
  className?: string;
}

const numberFormatters = new Map<number, Intl.NumberFormat>();

function formatFrenchNumber(value: number, decimals: number): string {
  let formatter = numberFormatters.get(decimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    numberFormatters.set(decimals, formatter);
  }
  return formatter.format(value);
}

export default function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 1700,
  initialDelay = 250,
  className = '',
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState<number>(0);
  const currentValueRef = useRef<number>(0);
  const isFirstRunRef = useRef<boolean>(true);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || duration <= 0) {
      const rafId = requestAnimationFrame(() => {
        currentValueRef.current = value;
        isFirstRunRef.current = false;
        setDisplayValue(value);
      });
      return () => cancelAnimationFrame(rafId);
    }

    const startValue = isFirstRunRef.current ? 0 : currentValueRef.current;
    const delay = isFirstRunRef.current ? initialDelay : 0;
    const delta = value - startValue;

    if (Math.abs(delta) < 0.001) {
      const rafId = requestAnimationFrame(() => {
        currentValueRef.current = value;
        isFirstRunRef.current = false;
        setDisplayValue(value);
      });
      return () => cancelAnimationFrame(rafId);
    }

    let rafId: number | null = null;
    let startTime: number | null = null;

    const timeoutId = window.setTimeout(() => {
      isFirstRunRef.current = false;

      const animate = (timestamp: number) => {
        if (startTime === null) startTime = timestamp;
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Ease-out cubic : progression bien visible tout au long des ~1.7s
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = startValue + delta * eased;

        currentValueRef.current = current;
        setDisplayValue(current);

        if (progress < 1) {
          rafId = requestAnimationFrame(animate);
        } else {
          currentValueRef.current = value;
          setDisplayValue(value);
        }
      };

      rafId = requestAnimationFrame(animate);
    }, delay);

    return () => {
      window.clearTimeout(timeoutId);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [value, duration, initialDelay]);

  const finalFormatted = `${prefix}${formatFrenchNumber(value, decimals)}${suffix}`;
  const currentFormatted = `${prefix}${formatFrenchNumber(displayValue, decimals)}${suffix}`;

  return (
    <span className={`inline-grid font-mono tabular-nums ${className}`}>
      {/* Calque fantôme invisible qui verrouille la largeur exacte de la valeur finale */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 select-none whitespace-pre">
        {finalFormatted}
      </span>
      <span className="col-start-1 row-start-1 text-right whitespace-pre">
        {currentFormatted}
      </span>
    </span>
  );
}
