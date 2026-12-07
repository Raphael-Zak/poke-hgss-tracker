'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CardWithCollection } from '@/types/database';
import {
  buildGlobalMarketSeries,
  fetchGlobalPriceHistory,
  GlobalMarketPoint,
  GlobalPriceHistoryRow,
} from '@/lib/globalHistory';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  X,
  TrendingUp,
  TrendingDown,
  Layers,
  Sparkles,
  BookOpen,
  Coins,
  Loader2,
  RotateCcw,
} from 'lucide-react';

interface GlobalMarketModalProps {
  cards: CardWithCollection[];
  onClose: () => void;
}

type ChartRange = '3M' | '6M' | 'ALL';
type SeriesView = 'total' | 'prime' | 'legend' | 'owned';

interface EnrichedGlobalPoint extends GlobalMarketPoint {
  prevTotal: number | null;
  prevPrime: number | null;
  prevLegend: number | null;
  prevOwned: number | null;
}

const CHART_RANGE_OPTIONS: { value: ChartRange; label: string }[] = [
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: 'ALL', label: 'Tout' },
];

const SERIES_META: Record<
  SeriesView,
  {
    label: string;
    shortLabel: string;
    strokeVar: string;
    gradientId: string;
    textClass: string;
    dotClass: string;
    activeButtonClass: string;
    inactiveButtonClass: string;
  }
> = {
  total: {
    label: 'Master Set (52)',
    shortLabel: 'Master Set',
    strokeVar: 'var(--accent-primary)',
    gradientId: 'globalMarketGradTotal',
    textClass: 'text-accent',
    dotClass: 'bg-accent',
    activeButtonClass: 'bg-accent border-accent text-accent-foreground shadow-sm',
    inactiveButtonClass:
      'bg-transparent border-border/70 text-foreground/80 hover:border-accent hover:text-accent',
  },
  prime: {
    label: 'Prime (32)',
    shortLabel: 'Prime',
    strokeVar: 'var(--accent-prime)',
    gradientId: 'globalMarketGradPrime',
    textClass: 'text-prime',
    dotClass: 'bg-prime',
    activeButtonClass: 'bg-prime border-prime text-accent-foreground shadow-sm',
    inactiveButtonClass:
      'bg-transparent border-border/70 text-foreground/80 hover:border-prime hover:text-prime',
  },
  legend: {
    label: 'Légende (20)',
    shortLabel: 'Légende',
    strokeVar: 'var(--accent-legend)',
    gradientId: 'globalMarketGradLegend',
    textClass: 'text-legend',
    dotClass: 'bg-legend',
    activeButtonClass: 'bg-legend border-legend text-accent-foreground shadow-sm',
    inactiveButtonClass:
      'bg-transparent border-border/70 text-foreground/80 hover:border-legend hover:text-legend',
  },
  owned: {
    label: 'Ma collection',
    shortLabel: 'Collection',
    strokeVar: 'var(--accent-average)',
    gradientId: 'globalMarketGradOwned',
    textClass: 'text-average',
    dotClass: 'bg-average',
    activeButtonClass: 'bg-average border-average text-accent-foreground shadow-sm',
    inactiveButtonClass:
      'bg-transparent border-border/70 text-foreground/80 hover:border-average hover:text-average',
  },
};

function formatEuro(value: number): string {
  return `${value.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}\u00A0€`;
}

function formatSignedEuro(value: number): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}\u00A0€`;
}

function formatSignedPct(value: number): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toLocaleString('fr-FR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function formatYAxisTick(value: number): string {
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1).replace('.', ',');
    return `${formatted}k€`;
  }
  return `${Math.round(value)}€`;
}

function getSeriesValue(point: GlobalMarketPoint, view: SeriesView): number {
  return point[view];
}

function getPrevSeriesValue(point: EnrichedGlobalPoint, view: SeriesView): number | null {
  if (view === 'total') return point.prevTotal;
  if (view === 'prime') return point.prevPrime;
  if (view === 'legend') return point.prevLegend;
  return point.prevOwned;
}

function subscribeIsDesktop(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mqWide = window.matchMedia('(min-width: 640px)');
  const mqLandscape = window.matchMedia('(orientation: landscape) and (max-height: 540px)');
  mqWide.addEventListener('change', callback);
  mqLandscape.addEventListener('change', callback);
  return () => {
    mqWide.removeEventListener('change', callback);
    mqLandscape.removeEventListener('change', callback);
  };
}

function getIsDesktopSnapshot() {
  if (typeof window === 'undefined') return false;
  const isWide = window.matchMedia('(min-width: 640px)').matches;
  const isMobileLandscape = window.matchMedia(
    '(orientation: landscape) and (max-height: 540px)'
  ).matches;
  return isWide && !isMobileLandscape;
}

function getIsDesktopServerSnapshot() {
  return false;
}

interface GlobalMarketTooltipBridgeProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: EnrichedGlobalPoint }>;
  effectiveView: SeriesView;
  cardsCount: number;
  primeCount: number;
  legendCount: number;
  ownedCount: number;
  onInspectChartKey: (chartKey: string) => void;
}

function GlobalMarketTooltipBridge({
  active,
  payload,
  effectiveView,
  cardsCount,
  primeCount,
  legendCount,
  ownedCount,
  onInspectChartKey,
}: GlobalMarketTooltipBridgeProps) {
  const isDesktop = useSyncExternalStore(
    subscribeIsDesktop,
    getIsDesktopSnapshot,
    getIsDesktopServerSnapshot
  );

  const point = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  const activeChartKey = point?.chartKey ?? null;

  useEffect(() => {
    if (!isDesktop && activeChartKey) {
      onInspectChartKey(activeChartKey);
    }
  }, [isDesktop, activeChartKey, onInspectChartKey]);

  if (!isDesktop || !point) return null;

  const activeMeta = SERIES_META[effectiveView];
  const prevVal = getPrevSeriesValue(point, effectiveView);
  const currVal = getSeriesValue(point, effectiveView);
  const deltaEuro = prevVal !== null ? Number((currVal - prevVal).toFixed(2)) : null;
  const deltaPct =
    prevVal !== null && prevVal > 0 && deltaEuro !== null
      ? Number(((deltaEuro / prevVal) * 100).toFixed(1))
      : null;

  return (
    <div
      style={{ backgroundColor: 'var(--surface-glass)' }}
      className="glass-tooltip dropdown-enter min-w-[230px] max-w-xs rounded-2xl bg-background/95 backdrop-blur-2xl border border-border shadow-2xl p-3 text-xs space-y-2 break-words"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
        <span className="font-bold text-foreground min-w-0 break-words">
          {point.fullDate}
        </span>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-foreground/10 text-foreground border border-border shrink-0 whitespace-nowrap">
          {point.isInitialReference
            ? 'Référence'
            : `${point.salesCount} vente${point.salesCount > 1 ? 's' : ''}`}
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-accent inline-block shrink-0" />
            Master Set ({cardsCount})
          </span>
          <span className="font-extrabold font-mono tabular-nums text-accent whitespace-nowrap">
            {formatEuro(point.total)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-muted flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-prime inline-block shrink-0" />
            Prime ({primeCount})
          </span>
          <span className="font-bold font-mono tabular-nums text-prime whitespace-nowrap">
            {formatEuro(point.prime)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-muted flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-legend inline-block shrink-0" />
            Légende ({legendCount})
          </span>
          <span className="font-bold font-mono tabular-nums text-legend whitespace-nowrap">
            {formatEuro(point.legend)}
          </span>
        </div>

        {ownedCount > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-average inline-block shrink-0" />
              Ma collection ({ownedCount})
            </span>
            <span className="font-bold font-mono tabular-nums text-average whitespace-nowrap">
              {formatEuro(point.owned)}
            </span>
          </div>
        )}

        {deltaEuro !== null && (
          <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-border/60 text-[11px]">
            <span className="text-muted">
              vs point précédent ({activeMeta.shortLabel})
            </span>
            <span
              className={`font-bold font-mono tabular-nums whitespace-nowrap ${
                deltaEuro >= 0 ? 'text-accent' : 'text-negative'
              }`}
            >
              {formatSignedEuro(deltaEuro)}
              {deltaPct !== null ? ` (${formatSignedPct(deltaPct)})` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function GlobalMarketModal({ cards, onClose }: GlobalMarketModalProps) {
  const [historyRows, setHistoryRows] = useState<GlobalPriceHistoryRow[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [chartRange, setChartRange] = useState<ChartRange>('ALL');
  const [activeView, setActiveView] = useState<SeriesView>('total');
  const [inspectedChartKey, setInspectedChartKey] = useState<string | null>(null);

  const ownedCount = useMemo(
    () => cards.filter((card) => card.collection?.is_owned).length,
    [cards]
  );

  const primeCount = useMemo(
    () => cards.filter((card) => card.category === 'PRIME').length,
    [cards]
  );

  const legendCount = useMemo(
    () => cards.filter((card) => card.category === 'LEGENDE').length,
    [cards]
  );

  useEffect(() => {
    let isCancelled = false;

    fetchGlobalPriceHistory()
      .then((rows) => {
        if (isCancelled) return;
        setHistoryRows(rows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        setError(
          err instanceof Error ? err.message : "Erreur lors du chargement de l'historique global."
        );
      })
      .finally(() => {
        if (isCancelled) return;
        setIsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [reloadCount]);

  const handleRetry = () => {
    setIsLoading(true);
    setError(null);
    setReloadCount((prev) => prev + 1);
  };

  // Fermeture via touche Échap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Verrouillage du scroll en arrière-plan
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, []);

  // Calcul rétroactif complet sur l'ensemble de l'historique
  const fullSeries = useMemo<GlobalMarketPoint[]>(() => {
    if (!historyRows) return [];
    return buildGlobalMarketSeries(cards, historyRows);
  }, [cards, historyRows]);

  // Découpage de la fenêtre d'affichage après calcul sur l'historique complet
  const visibleSeries = useMemo<EnrichedGlobalPoint[]>(() => {
    let sliced: GlobalMarketPoint[];
    if (chartRange === 'ALL') {
      sliced = fullSeries;
    } else {
      const cutoff = new Date();
      cutoff.setHours(0, 0, 0, 0);
      cutoff.setMonth(cutoff.getMonth() - (chartRange === '3M' ? 3 : 6));
      const cutoffMs = cutoff.getTime();
      sliced = fullSeries.filter(
        (point) => !point.isInitialReference && point.timestamp !== null && point.timestamp >= cutoffMs
      );
    }

    return sliced.map((point, idx) => {
      const prev = idx > 0 ? sliced[idx - 1] : null;
      return {
        ...point,
        prevTotal: prev ? prev.total : null,
        prevPrime: prev ? prev.prime : null,
        prevLegend: prev ? prev.legend : null,
        prevOwned: prev ? prev.owned : null,
      };
    });
  }, [fullSeries, chartRange]);

  const effectiveView: SeriesView = activeView === 'owned' && ownedCount === 0 ? 'total' : activeView;
  const activeMeta = SERIES_META[effectiveView];

  const chartDateLabelByKey = useMemo(
    () => new Map(visibleSeries.map((point) => [point.chartKey, point.dateLabel])),
    [visibleSeries]
  );

  const inspectedPoint = useMemo(() => {
    if (visibleSeries.length === 0) return null;
    if (inspectedChartKey) {
      const match = visibleSeries.find((p) => p.chartKey === inspectedChartKey);
      if (match) return match;
    }
    return visibleSeries[visibleSeries.length - 1];
  }, [visibleSeries, inspectedChartKey]);

  const handleChartInteract = (state: {
    activeLabel?: string | number;
    activeTooltipIndex?: number | string | null;
  }) => {
    if (typeof state.activeLabel === 'string' && chartDateLabelByKey.has(state.activeLabel)) {
      setInspectedChartKey(state.activeLabel);
      return;
    }
    const idx =
      typeof state.activeTooltipIndex === 'number'
        ? state.activeTooltipIndex
        : typeof state.activeTooltipIndex === 'string'
          ? Number(state.activeTooltipIndex)
          : -1;
    if (idx >= 0 && idx < visibleSeries.length) {
      setInspectedChartKey(visibleSeries[idx].chartKey);
    }
  };

  // Valeurs actuelles (directement issues des cartes pour cohérence exacte avec DashboardStats)
  const currentMasterSetValue = useMemo(
    () => Number(cards.reduce((sum, c) => sum + Number(c.current_market_price || 0), 0).toFixed(2)),
    [cards]
  );

  const currentViewValue = useMemo(() => {
    if (visibleSeries.length > 0) {
      return getSeriesValue(visibleSeries[visibleSeries.length - 1], effectiveView);
    }
    if (effectiveView === 'total') return currentMasterSetValue;
    if (effectiveView === 'prime') {
      return Number(
        cards
          .filter((c) => c.category === 'PRIME')
          .reduce((sum, c) => sum + Number(c.current_market_price || 0), 0)
          .toFixed(2)
      );
    }
    if (effectiveView === 'legend') {
      return Number(
        cards
          .filter((c) => c.category === 'LEGENDE')
          .reduce((sum, c) => sum + Number(c.current_market_price || 0), 0)
          .toFixed(2)
      );
    }
    return Number(
      cards
        .filter((c) => c.collection?.is_owned)
        .reduce((sum, c) => sum + Number(c.current_market_price || 0), 0)
        .toFixed(2)
    );
  }, [cards, currentMasterSetValue, effectiveView, visibleSeries]);

  // Variation (€ et %) sur la période sélectionnée pour la courbe active
  const periodVariation = useMemo(() => {
    if (visibleSeries.length < 2) {
      return { deltaEuro: 0, deltaPct: 0, hasRange: false };
    }
    const firstVal = getSeriesValue(visibleSeries[0], effectiveView);
    const lastVal = getSeriesValue(visibleSeries[visibleSeries.length - 1], effectiveView);
    const deltaEuro = Number((lastVal - firstVal).toFixed(2));
    const deltaPct = firstVal > 0 ? Number(((deltaEuro / firstVal) * 100).toFixed(1)) : 0;
    return { deltaEuro, deltaPct, hasRange: true };
  }, [visibleSeries, effectiveView]);

  const totalValidatedSalesInWindow = useMemo(
    () => visibleSeries.reduce((sum, point) => sum + point.salesCount, 0),
    [visibleSeries]
  );

  // Date de fraîcheur des cotes (lecture publique sur price_history)
  const latestSaleDateLabel = useMemo(() => {
    if (!historyRows || historyRows.length === 0) return null;

    const nonManualRows = historyRows.filter((row) => row.sale_type !== 'MANUAL_INIT');
    const sourceRows = nonManualRows.length > 0 ? nonManualRows : historyRows;

    let maxIso: string | null = null;
    for (const row of sourceRows) {
      const match = /^(\d{4}-\d{2}-\d{2})/.exec(row.sale_date);
      const dayIso = match ? match[1] : null;
      if (dayIso && (!maxIso || dayIso > maxIso)) {
        maxIso = dayIso;
      }
    }

    if (!maxIso) return null;
    const [year, month, day] = maxIso.split('-');
    return `${day}/${month}/${year}`;
  }, [historyRows]);

  const activeViewCardCount =
    effectiveView === 'total'
      ? cards.length
      : effectiveView === 'prime'
        ? primeCount
        : effectiveView === 'legend'
          ? legendCount
          : ownedCount;
  const currentViewAvgPrice =
    activeViewCardCount > 0 ? currentViewValue / activeViewCardCount : null;

  const isPositiveVariation = periodVariation.deltaEuro >= 0;

  const seriesButtons: {
    id: SeriesView;
    label: string;
    icon: typeof Layers;
    disabled?: boolean;
  }[] = [
    { id: 'total', label: `Master Set (${cards.length})`, icon: Layers },
    { id: 'prime', label: `Prime (${primeCount})`, icon: Sparkles },
    { id: 'legend', label: `Légende (${legendCount})`, icon: BookOpen },
    {
      id: 'owned',
      label: `Ma collection (${ownedCount})`,
      icon: Coins,
      disabled: ownedCount === 0,
    },
  ];

  const inspectedDelta = useMemo(() => {
    if (!inspectedPoint) return null;
    const prevVal = getPrevSeriesValue(inspectedPoint, effectiveView);
    if (prevVal === null) return null;
    const currentVal = getSeriesValue(inspectedPoint, effectiveView);
    const diff = Number((currentVal - prevVal).toFixed(2));
    const pct = prevVal > 0 ? Number(((diff / prevVal) * 100).toFixed(1)) : 0;
    return { diff, pct };
  }, [inspectedPoint, effectiveView]);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 mobile-landscape:p-2 bg-background/70 backdrop-blur-md overflow-y-auto overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-market-modal-title"
        className="modal-panel-enter glass-panel relative w-full max-w-4xl rounded-2xl sm:rounded-3xl border border-border/60 my-auto max-h-[94dvh] sm:max-h-[92vh] mobile-landscape:max-h-[96dvh] flex flex-col overflow-hidden"
      >
        {/* En-tête fixe */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-7 sm:py-5 mobile-landscape:px-3.5 mobile-landscape:py-2 border-b border-border/50 bg-surface/40 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-accent/15 text-accent border border-accent/30 shrink-0">
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
              </span>
              <h2
                id="global-market-modal-title"
                className="text-base sm:text-xl font-extrabold text-foreground truncate"
              >
                Évolution de la valeur globale
              </h2>
            </div>

            {!isLoading && !error && latestSaleDateLabel && (
              <p className="text-[11px] text-muted">
                Dernière vente validée le {latestSaleDateLabel}
              </p>
            )}

            {/* KPIs principaux : Valeur actuelle + Variation sur la période */}
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5 pt-0.5">
              <div>
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-muted block">
                  {activeMeta.label} · Valeur actuelle
                </span>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span
                    className={`text-xl sm:text-2xl font-black font-mono tabular-nums leading-tight ${activeMeta.textClass}`}
                  >
                    {formatEuro(currentViewValue)}
                  </span>
                  {currentViewAvgPrice !== null && (
                    <span className="text-[11px] sm:text-xs font-mono tabular-nums text-muted whitespace-nowrap">
                      Moy.{' '}
                      <strong className="font-semibold text-foreground/85">
                        {formatEuro(currentViewAvgPrice)}
                      </strong>{' '}
                      / carte
                    </span>
                  )}
                </div>
              </div>

              {!isLoading && !error && periodVariation.hasRange && (
                <>
                  <div className="hidden sm:block h-7 w-px bg-border/60 self-center" aria-hidden="true" />
                  <div>
                    <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-muted block">
                      Variation ({chartRange === 'ALL' ? 'historique complet' : chartRange})
                    </span>
                    <span
                      className={`text-sm sm:text-base font-extrabold font-mono tabular-nums inline-flex items-center gap-1 ${
                        isPositiveVariation ? 'text-accent' : 'text-negative'
                      }`}
                    >
                      {isPositiveVariation ? (
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {formatSignedEuro(periodVariation.deltaEuro)} (
                        {formatSignedPct(periodVariation.deltaPct)})
                      </span>
                    </span>
                  </div>
                </>
              )}

              {effectiveView !== 'total' && (
                <>
                  <div className="hidden md:block h-7 w-px bg-border/60 self-center" aria-hidden="true" />
                  <div className="hidden md:block">
                    <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-muted block">
                      Master Set ({cards.length})
                    </span>
                    <span className="text-sm font-bold font-mono tabular-nums text-foreground">
                      {formatEuro(currentMasterSetValue)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-w-9 min-h-9 inline-flex items-center justify-center rounded-2xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="p-3.5 sm:p-7 mobile-landscape:p-3 overflow-y-auto overflow-x-hidden overscroll-contain space-y-4 mobile-landscape:space-y-2.5">
          {/* Barre de contrôles compacts : sélecteur de vue + filtre de période */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div
              role="group"
              aria-label="Courbe affichée"
              className="flex flex-wrap items-center gap-1.5"
            >
              {seriesButtons.map((btn) => {
                const Icon = btn.icon;
                const meta = SERIES_META[btn.id];
                const isActive = effectiveView === btn.id;
                const isDisabled = Boolean(btn.disabled);

                return (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={isDisabled}
                    aria-pressed={isActive}
                    title={
                      isDisabled
                        ? 'Aucune carte possédée dans la collection'
                        : `Afficher la courbe ${btn.label}`
                    }
                    onClick={() => {
                      if (isDisabled) return;
                      setActiveView(btn.id);
                    }}
                    className={`min-h-7 px-2.5 py-1 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      isDisabled
                        ? 'opacity-40 cursor-not-allowed bg-transparent border-border/50 text-muted'
                        : isActive
                          ? `${meta.activeButtonClass} active:scale-[0.97]`
                          : `${meta.inactiveButtonClass} active:scale-[0.97]`
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive || isDisabled ? 'text-current' : meta.textClass
                      }`}
                      aria-hidden="true"
                    />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Période du graphique"
              className="inline-flex items-center self-start sm:self-auto gap-0.5 p-0.5 rounded-xl bg-surface/70 border border-border/70 shrink-0"
            >
              {CHART_RANGE_OPTIONS.map((opt) => {
                const isActive = chartRange === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setChartRange(opt.value);
                      setInspectedChartKey(null);
                    }}
                    className={`min-h-7 min-w-9 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all active:scale-95 ${
                      isActive
                        ? 'bg-accent text-accent-foreground shadow-sm'
                        : 'text-muted hover:text-foreground hover:bg-foreground/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Zone graphique */}
          <div className="p-3.5 sm:p-5 mobile-landscape:p-3 rounded-3xl mobile-landscape:rounded-2xl bg-background/40 border border-border/50 space-y-3 mobile-landscape:space-y-2 overflow-x-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1 sm:space-y-0.5">
                <h3 className="text-xs sm:text-sm font-bold text-foreground">
                  Historique journalier · {activeMeta.label}
                </h3>
                <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span
                      className={`w-2 h-2 rounded-full inline-block shrink-0 ${activeMeta.dotClass}`}
                    />
                    Moy. glissante (5 ventes)
                  </span>
                </div>
              </div>
              {!isLoading && !error && visibleSeries.length > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-muted bg-surface/65 border border-border/60 px-2.5 py-1 rounded-full whitespace-nowrap">
                  {visibleSeries.length} point{visibleSeries.length > 1 ? 's' : ''} ·{' '}
                  {totalValidatedSalesInWindow} vente{totalValidatedSalesInWindow > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {isLoading ? (
              <div className="h-64 sm:h-80 flex flex-col items-center justify-center gap-2.5 text-xs text-muted">
                <Loader2 className="w-6 h-6 text-accent animate-spin" aria-hidden="true" />
                <span>Chargement de l&apos;historique global…</span>
              </div>
            ) : error ? (
              <div className="h-64 sm:h-80 flex flex-col items-center justify-center gap-3 text-center px-4">
                <p className="text-xs text-negative bg-negative/15 border border-negative/35 px-3.5 py-2.5 rounded-2xl max-w-md">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-8 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-accent/15 hover:bg-accent text-accent hover:text-accent-foreground border border-accent/30 transition-all active:scale-[0.97]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Réessayer
                </button>
              </div>
            ) : fullSeries.length === 0 ? (
              <div className="h-64 sm:h-80 flex items-center justify-center text-xs text-muted">
                Aucune donnée d&apos;historique disponible pour le moment.
              </div>
            ) : visibleSeries.length === 0 ? (
              <div className="h-52 flex flex-col items-center justify-center gap-2.5 text-center px-4">
                <p className="text-xs text-muted">
                  Aucune vente validée enregistrée sur les {chartRange === '3M' ? '3' : '6'}{' '}
                  derniers mois.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setChartRange('ALL');
                    setInspectedChartKey(null);
                  }}
                  className="min-h-8 px-3 py-1.5 rounded-xl text-xs font-semibold bg-accent/15 hover:bg-accent text-accent hover:text-accent-foreground border border-accent/30 transition-all active:scale-[0.97]"
                >
                  Afficher tout l&apos;historique
                </button>
              </div>
            ) : (
              <>
                {/* Bandeau d'inspection fixe sur mobile (< sm) et paysage mobile */}
                {inspectedPoint && (
                  <div className="sm:hidden mobile-landscape:block p-2.5 mobile-landscape:p-2 rounded-2xl bg-surface/65 border border-border/70 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground truncate">
                        {inspectedPoint.fullDate}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-foreground/10 text-foreground border border-border shrink-0 whitespace-nowrap">
                        {inspectedPoint.isInitialReference
                          ? 'Référence'
                          : `${inspectedPoint.salesCount} vente${
                              inspectedPoint.salesCount > 1 ? 's' : ''
                            }`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono tabular-nums font-extrabold text-sm ${activeMeta.textClass}`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${activeMeta.dotClass}`}
                        />
                        {formatEuro(getSeriesValue(inspectedPoint, effectiveView))}
                      </span>

                      {inspectedDelta !== null && (
                        <span
                          className={`font-mono tabular-nums font-bold text-[11px] ${
                            inspectedDelta.diff >= 0 ? 'text-accent' : 'text-negative'
                          }`}
                        >
                          {formatSignedEuro(inspectedDelta.diff)} (
                          {formatSignedPct(inspectedDelta.pct)})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-border/50 text-[10px] font-mono tabular-nums">
                      <span className="text-prime font-semibold">
                        Prime : {formatEuro(inspectedPoint.prime)}
                      </span>
                      <span className="text-legend font-semibold">
                        Légende : {formatEuro(inspectedPoint.legend)}
                      </span>
                      {ownedCount > 0 && effectiveView !== 'owned' && (
                        <span className="text-average font-semibold">
                          Coll. : {formatEuro(inspectedPoint.owned)}
                        </span>
                      )}
                    </div>

                    {!inspectedChartKey && visibleSeries.length > 1 && (
                      <p className="text-[10px] text-muted/80 italic">
                        Touche ou glisse sur la courbe pour inspecter une date
                      </p>
                    )}
                  </div>
                )}

                <div className="h-64 sm:h-80 mobile-landscape:h-44 w-full pt-1 [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none [&_*:focus:not(:focus-visible)]:outline-none">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={visibleSeries}
                      margin={{ top: 10, right: 12, left: -4, bottom: 0 }}
                      onMouseMove={handleChartInteract}
                      onClick={handleChartInteract}
                    >
                      <defs>
                        <linearGradient id={activeMeta.gradientId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={activeMeta.strokeVar} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={activeMeta.strokeVar} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>

                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />

                      <XAxis
                        dataKey="chartKey"
                        tickFormatter={(value: string) => chartDateLabelByKey.get(value) ?? value}
                        stroke="var(--muted)"
                        fontSize={10}
                        tickLine={false}
                        minTickGap={20}
                      />

                      <YAxis
                        width={54}
                        stroke="var(--muted)"
                        fontSize={10}
                        tickLine={false}
                        tickFormatter={formatYAxisTick}
                        domain={
                          visibleSeries.length === 1
                            ? [
                                (dataMin: number) => Math.max(0, Math.floor(dataMin * 0.9)),
                                (dataMax: number) => Math.ceil(dataMax * 1.1) || 100,
                              ]
                            : ['auto', 'auto']
                        }
                      />

                      <Tooltip
                        allowEscapeViewBox={{ x: false, y: false }}
                        cursor={{
                          stroke: activeMeta.strokeVar,
                          strokeWidth: 1.5,
                          strokeDasharray: '4 4',
                        }}
                        wrapperStyle={{
                          outline: 'none',
                          maxWidth: 'calc(100% - 12px)',
                          zIndex: 20,
                        }}
                        content={
                          <GlobalMarketTooltipBridge
                            effectiveView={effectiveView}
                            cardsCount={cards.length}
                            primeCount={primeCount}
                            legendCount={legendCount}
                            ownedCount={ownedCount}
                            onInspectChartKey={setInspectedChartKey}
                          />
                        }
                      />

                      <Area
                        type="monotone"
                        dataKey={effectiveView}
                        name={activeMeta.label}
                        stroke={activeMeta.strokeVar}
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill={`url(#${activeMeta.gradientId})`}
                        dot={
                          visibleSeries.length === 1
                            ? {
                                r: 5,
                                fill: activeMeta.strokeVar,
                                stroke: 'var(--background)',
                                strokeWidth: 2,
                              }
                            : false
                        }
                        activeDot={{ r: 5, fill: activeMeta.strokeVar }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
