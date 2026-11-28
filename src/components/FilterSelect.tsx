'use client';

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface FilterSelectOption<T extends string> {
  value: T;
  label: string;
  group?: string;
}

interface FilterSelectProps<T extends string> {
  value: T;
  options: FilterSelectOption<T>[];
  onChange: (value: T) => void;
  icon?: ReactNode;
  ariaLabel: string;
  disabled?: boolean;
  buttonClassName?: string;
}

export default function FilterSelect<T extends string>({
  value,
  options,
  onChange,
  icon,
  ariaLabel,
  disabled = false,
  buttonClassName = '',
}: FilterSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options[selectedIndex];

  // Fermeture au clic extérieur ou à la touche Escape
  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const handleEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  const toggle = () => {
    if (disabled) return;
    if (!open) setActiveIndex(selectedIndex);
    setOpen((o) => !o);
  };

  const choose = (v: T) => {
    onChange(v);
    setOpen(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else {
        setActiveIndex((i) => Math.min(options.length - 1, i + 1));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) setActiveIndex((i) => Math.max(0, i - 1));
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      choose(options[activeIndex].value);
    }
  };

  return (
    <div ref={rootRef} className={`relative ${open ? 'z-50' : 'z-10'}`}>
      {icon && (
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none">
          {icon}
        </span>
      )}
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={toggle}
        onKeyDown={handleKeyDown}
        className={`w-full ${
          icon ? 'pl-10' : 'pl-3.5'
        } pr-9 py-2.5 bg-background/50 hover:bg-background/75 border border-border/70 hover:border-accent/40 rounded-2xl text-xs sm:text-sm text-foreground text-left truncate cursor-pointer active:scale-[0.99] transition-all focus:outline-none focus:border-accent disabled:opacity-50 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        {selected?.label}
      </button>
      <ChevronDown
        className={`w-4 h-4 text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-200 ${
          open ? 'rotate-180 text-accent' : ''
        }`}
      />

      {open && (
        <div
          style={{ backgroundColor: 'var(--surface-glass)' }}
          className="dropdown-enter glass-tooltip absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-background/95 backdrop-blur-2xl border border-border/80 shadow-2xl overflow-hidden"
        >
          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto p-1.5">
            {options.map((opt, i) => {
              const isSelected = opt.value === value;
              const showGroupHeader = opt.group && opt.group !== options[i - 1]?.group;
              return (
                <Fragment key={opt.value}>
                  {showGroupHeader && (
                    <li
                      role="presentation"
                      className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted select-none"
                    >
                      {opt.group}
                    </li>
                  )}
                  <li
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => choose(opt.value)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm cursor-pointer transition-colors ${
                      i === activeIndex
                        ? 'bg-accent text-accent-foreground'
                        : isSelected
                          ? 'text-accent font-semibold'
                          : 'text-foreground'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </li>
                </Fragment>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
