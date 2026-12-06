'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface DatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  allowClear?: boolean;
}

const MONTHS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const WEEKDAYS_FR = ['lu', 'ma', 'me', 'je', 've', 'sa', 'di'];
const POPOVER_WIDTH = 288;
const POPOVER_FALLBACK_HEIGHT = 336;
const VIEWPORT_MARGIN = 12;
const POPOVER_OFFSET_Y = 6;

function toIsoDateString(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDateString(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m - 1, day: d };
}

function formatDisplayDate(iso: string): string | null {
  const parsed = parseIsoDate(iso);
  if (!parsed) return null;
  const d = String(parsed.day).padStart(2, '0');
  const m = String(parsed.month + 1).padStart(2, '0');
  return `${d}/${m}/${parsed.year}`;
}

export default function DatePicker({
  value,
  onChange,
  placeholder = 'JJ/MM/AAAA',
  ariaLabel = 'Sélectionner une date',
  allowClear = true,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [pickingYear, setPickingYear] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    placement: 'bottom' | 'top';
  } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const parsedValue = useMemo(() => parseIsoDate(value), [value]);
  const todayIso = useMemo(() => getTodayIso(), []);
  const parsedToday = useMemo(() => parseIsoDate(todayIso)!, [todayIso]);

  const [viewYear, setViewYear] = useState<number>(
    () => parsedValue?.year ?? parsedToday.year
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => parsedValue?.month ?? parsedToday.month
  );

  const updatePopoverPosition = useCallback(() => {
    const triggerEl = rootRef.current;
    if (!triggerEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const popoverRect = popoverRef.current?.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const maxAllowedWidth = Math.max(200, viewportW - VIEWPORT_MARGIN * 2);
    const width = popoverRect?.width
      ? Math.min(popoverRect.width, maxAllowedWidth)
      : Math.min(POPOVER_WIDTH, maxAllowedWidth);
    const height = popoverRect?.height || POPOVER_FALLBACK_HEIGHT;

    let left = triggerRect.left;
    if (left + width > viewportW - VIEWPORT_MARGIN) {
      left = triggerRect.right - width;
    }
    const maxLeft = Math.max(VIEWPORT_MARGIN, viewportW - width - VIEWPORT_MARGIN);
    left = Math.min(Math.max(VIEWPORT_MARGIN, left), maxLeft);

    const spaceBelow = viewportH - triggerRect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = triggerRect.top - VIEWPORT_MARGIN;

    let placement: 'bottom' | 'top' = 'bottom';
    let top = triggerRect.bottom + POPOVER_OFFSET_Y;

    if (spaceBelow < height + POPOVER_OFFSET_Y && spaceAbove > spaceBelow) {
      placement = 'top';
      top = Math.max(VIEWPORT_MARGIN, triggerRect.top - height - POPOVER_OFFSET_Y);
    } else {
      const maxTop = Math.max(VIEWPORT_MARGIN, viewportH - height - VIEWPORT_MARGIN);
      top = Math.min(Math.max(VIEWPORT_MARGIN, top), maxTop);
    }

    setPopoverPos({ top, left, placement });
  }, []);

  // Recalcul dynamique de la position fixed à l'ouverture, au resize et au scroll (capture)
  useLayoutEffect(() => {
    if (!open) return;

    const rafId = requestAnimationFrame(() => updatePopoverPosition());
    window.addEventListener('resize', updatePopoverPosition, { passive: true });
    window.addEventListener('scroll', updatePopoverPosition, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
    };
  }, [open, pickingYear, updatePopoverPosition]);

  // Fermeture au clic extérieur (en ignorant le popover portalé) et à la touche Escape
  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false);
        setPickingYear(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        setPickingYear(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const handleToggleOpen = () => {
    if (!open) {
      const target = parsedValue ?? parsedToday;
      setViewYear(target.year);
      setViewMonth(target.month);
      setPickingYear(false);
      updatePopoverPosition();
    }
    setOpen((prev) => !prev);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Génération des 42 cellules de la grille mensuelle (Lundi = 0 ... Dimanche = 6)
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: {
      iso: string;
      dayNumber: number;
      inCurrentMonth: boolean;
    }[] = [];

    // Jours de fin du mois précédent
    const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      cells.push({
        iso: toIsoDateString(prevYear, prevMonth, dayNum),
        dayNumber: dayNum,
        inCurrentMonth: false,
      });
    }

    // Jours du mois courant
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      cells.push({
        iso: toIsoDateString(viewYear, viewMonth, d),
        dayNumber: d,
        inCurrentMonth: true,
      });
    }

    // Jours du début du mois suivant pour compléter à 42 cellules (6 semaines)
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      cells.push({
        iso: toIsoDateString(nextYear, nextMonth, d),
        dayNumber: d,
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  // Plage d'années pour la sélection rapide (de 2009, sortie bloc HGSS, à année courante + 1)
  const yearOptions = useMemo(() => {
    const maxYear = Math.max(parsedToday.year + 1, viewYear + 2);
    const minYear = 2009;
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      list.push(y);
    }
    return list;
  }, [parsedToday.year, viewYear]);

  const displayLabel = formatDisplayDate(value);

  return (
    <div ref={rootRef} className={`relative ${open ? 'z-40' : 'z-10'}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={handleToggleOpen}
        className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-background/50 hover:bg-background/75 border border-border/70 hover:border-accent/40 text-xs sm:text-sm text-left transition-all flex items-center justify-between focus:outline-none focus:border-accent"
      >
        <Calendar className="w-3.5 h-3.5 text-accent absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <span
          className={`font-mono tabular-nums truncate ${
            displayLabel ? 'text-foreground font-medium' : 'text-muted'
          }`}
        >
          {displayLabel || placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-200 ${
            open ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      {open &&
        popoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              top: popoverPos.top,
              left: popoverPos.left,
              transformOrigin: popoverPos.placement === 'top' ? 'bottom center' : 'top center',
            }}
            className="glass-panel dropdown-enter fixed z-[70] w-72 max-w-[calc(100vw-24px)] p-3.5 rounded-2xl border border-border/80 shadow-2xl select-none"
          >
          {/* En-tête : Navigation Mois & Sélection rapide d'année */}
          <div className="flex items-center justify-between gap-1 pb-2.5 mb-2 border-b border-border/60">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mois précédent"
              className="p-1.5 rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setPickingYear((prev) => !prev)}
              title="Cliquer pour choisir rapidement une année"
              className="px-2.5 py-1 rounded-xl text-xs font-extrabold text-foreground hover:text-accent hover:bg-foreground/5 transition-colors flex items-center gap-1"
            >
              <span>
                {MONTHS_FR[viewMonth]} {viewYear}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-muted transition-transform ${
                  pickingYear ? 'rotate-180 text-accent' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Mois suivant"
              className="p-1.5 rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {pickingYear ? (
            /* Grille de sélection rapide d'année */
            <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto py-1 pr-1">
              {yearOptions.map((y) => {
                const isCurrentYear = y === viewYear;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setViewYear(y);
                      setPickingYear(false);
                    }}
                    className={`py-1.5 px-2 rounded-xl text-xs font-mono font-bold transition-all ${
                      isCurrentYear
                        ? 'bg-accent text-accent-foreground shadow-sm'
                        : 'bg-foreground/5 text-foreground hover:bg-accent/15 hover:text-accent'
                    }`}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* En-tête des jours de la semaine (lu ma me je ve sa di) */}
              <div className="grid grid-cols-7 gap-1 mb-1 text-center">
                {WEEKDAYS_FR.map((dayName) => (
                  <span
                    key={dayName}
                    className="text-[10px] font-bold uppercase tracking-wider text-muted py-0.5"
                  >
                    {dayName}
                  </span>
                ))}
              </div>

              {/* Grille des 42 jours */}
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell) => {
                  const isSelected = cell.iso === value;
                  const isToday = cell.iso === todayIso;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => {
                        onChange(cell.iso);
                        setOpen(false);
                      }}
                      className={`h-8 rounded-xl text-xs font-mono tabular-nums transition-all active:scale-95 flex items-center justify-center ${
                        isSelected
                          ? 'bg-accent text-accent-foreground font-extrabold shadow-sm'
                          : isToday
                            ? 'bg-accent/15 text-accent border border-accent/45 font-bold'
                            : cell.inCurrentMonth
                              ? 'text-foreground hover:bg-foreground/10 font-medium'
                              : 'text-muted/40 hover:bg-foreground/5 hover:text-muted'
                      }`}
                    >
                      {cell.dayNumber}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Pied du calendrier : Effacer / Aujourd'hui */}
          <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-border/60 text-xs">
            {allowClear ? (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="px-2.5 py-1 rounded-xl font-semibold text-muted hover:text-negative hover:bg-negative/10 transition-colors"
              >
                Effacer
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setViewYear(parsedToday.year);
                setViewMonth(parsedToday.month);
                setPickingYear(false);
                setOpen(false);
              }}
              className="px-2.5 py-1 rounded-xl font-bold text-accent hover:bg-accent/15 transition-colors"
            >
              Aujourd&apos;hui
            </button>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
