'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';
import { CardWithCollection, PriceHistoryItem } from '@/types/database';
import { getCardImageFallbackChain } from '@/lib/card-images';
import { useCardTilt } from '@/hooks/useCardTilt';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  X,
  TrendingUp,
  TrendingDown,
  Calendar,
  ExternalLink,
  Layers,
  Tag,
  Trash2,
  Sparkles,
  ArrowUp,
  ArrowDown,
  Edit3,
  PlusCircle,
  History,
  ShieldCheck,
  CheckCircle2,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Check,
  ZoomIn,
} from 'lucide-react';
import DatePicker from './DatePicker';
import FilterSelect from './FilterSelect';

const EDIT_CONDITION_OPTIONS = ['Bon état', 'Très bon état', 'Excellent', 'Near Mint', 'Mint'];
const EDIT_PLATFORM_OPTIONS = ['eBay FR', 'Cardmarket', 'Vinted', 'Leboncoin', 'Autre'];
const NO_CONDITION_VALUE = '__none__';

interface CardDetailsModalProps {
  card: CardWithCollection | null;
  partnerCard?: CardWithCollection | null;
  isPartnerOwned?: boolean;
  visibleCards?: CardWithCollection[];
  isAdmin: boolean;
  onClose: () => void;
  onSelectCard?: (cardId: string) => void;
  onEditCollection?: (card: CardWithCollection) => void;
  onAddManualSaleForCard?: (card: CardWithCollection) => void;
  onHistoryChanged?: (cardId: string) => Promise<void>;
}

function formatDateDDMMYYYY(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

interface ModalCardImageProps {
  card: CardWithCollection;
  sizes: string;
  className: string;
}

function ModalCardImage({ card, sizes, className }: ModalCardImageProps) {
  const sources = useMemo(() => getCardImageFallbackChain(card), [card]);
  const [sourceIndex, setSourceIndex] = useState(0);
  const currentSrc = sources[Math.min(sourceIndex, sources.length - 1)];

  return (
    <Image
      src={currentSrc}
      alt={card.name}
      fill
      quality={95}
      sizes={sizes}
      draggable={false}
      onError={() =>
        setSourceIndex((prev) => (prev + 1 < sources.length ? prev + 1 : prev))
      }
      className={className}
    />
  );
}

function LightboxCardImage({ card }: { card: CardWithCollection }) {
  const sources = useMemo(() => getCardImageFallbackChain(card), [card]);
  const [sourceIndex, setSourceIndex] = useState(0);
  const currentSrc = sources[Math.min(sourceIndex, sources.length - 1)];

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={currentSrc}
      alt={`${card.name} ${card.card_number}`}
      draggable={false}
      onError={() =>
        setSourceIndex((prev) => (prev + 1 < sources.length ? prev + 1 : prev))
      }
      className="modal-panel-enter max-h-[84vh] max-w-[90vw] object-contain rounded-2xl border border-border/60 shadow-2xl select-none"
    />
  );
}

type ChartRange = '3M' | '6M' | 'ALL';

const CHART_RANGE_OPTIONS: { value: ChartRange; label: string }[] = [
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: 'ALL', label: 'Tout' },
];

interface ChartPoint {
  index: number;
  id: string;
  chartKey: string;
  timestamp: number | null;
  dateLabel: string;
  fullDate: string;
  salePrice: number;
  rollingAverage: number;
  saleType: PriceHistoryItem['sale_type'];
  title: string;
  condition: string | null;
  lotTotalPrice: number | null;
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

interface CardDetailsTooltipBridgeProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartPoint }>;
  onInspectChartKey: (chartKey: string) => void;
}

function CardDetailsTooltipBridge({
  active,
  payload,
  onInspectChartKey,
}: CardDetailsTooltipBridgeProps) {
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

  return (
    <div
      style={{ backgroundColor: 'var(--surface-glass)' }}
      className="glass-tooltip dropdown-enter max-w-xs rounded-2xl bg-background/95 backdrop-blur-2xl border border-border shadow-2xl p-3 text-xs space-y-2 break-words"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-1.5 sm:pb-2">
        <span className="font-bold text-foreground min-w-0 break-words">
          {point.fullDate}
        </span>
        <span
          className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap ${
            point.saleType === 'LOT_WEIGHTED'
              ? 'bg-lot/20 text-lot border-lot/35'
              : point.saleType === 'SINGLE'
                ? 'bg-accent/20 text-accent border-accent/35'
                : 'bg-foreground/10 text-foreground border-border'
          }`}
        >
          {point.saleType === 'LOT_WEIGHTED'
            ? 'Lot pondéré'
            : point.saleType === 'SINGLE'
              ? 'Vente unitaire'
              : 'Cote initiale'}
        </span>
      </div>

      <p className="text-foreground font-medium line-clamp-2 leading-snug text-left break-words">
        {point.title}
      </p>

      <div className="pt-1 space-y-1.5 border-t border-border/60">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <span className="text-muted flex items-center gap-1.5 min-w-0 break-words">
            <span className="w-2 h-2 rounded-full bg-accent inline-block shrink-0" />
            Prix retenu
          </span>
          <span className="font-extrabold font-mono tabular-nums text-accent text-right shrink-0 whitespace-nowrap">
            {point.salePrice.toLocaleString('fr-FR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
            &nbsp;€
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <span className="text-muted flex items-center gap-1.5 min-w-0 break-words">
            <span className="w-2 h-2 rounded-full bg-average inline-block shrink-0" />
            Moyenne glissante
          </span>
          <span className="font-bold font-mono tabular-nums text-average text-right shrink-0 whitespace-nowrap">
            {point.rollingAverage.toLocaleString('fr-FR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
            &nbsp;€
          </span>
        </div>

        {point.lotTotalPrice !== null && (
          <div className="flex items-center justify-between gap-2 sm:gap-4 text-[11px] text-lot">
            <span className="min-w-0 break-words">Prix total du lot</span>
            <span className="font-mono tabular-nums font-semibold text-right shrink-0 whitespace-nowrap">
              {point.lotTotalPrice.toLocaleString('fr-FR', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
              &nbsp;€
            </span>
          </div>
        )}

        {point.condition && (
          <div className="flex items-center justify-between gap-2 sm:gap-4 text-[11px] text-muted pt-1 border-t border-border/60">
            <span className="shrink-0">État détecté</span>
            <span className="text-foreground font-semibold text-right break-words min-w-0">
              {point.condition}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CardDetailsModal({
  card,
  partnerCard = null,
  isPartnerOwned = false,
  visibleCards,
  isAdmin,
  onClose,
  onSelectCard,
  onEditCollection,
  onAddManualSaleForCard,
  onHistoryChanged,
}: CardDetailsModalProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriceStr, setEditPriceStr] = useState('');
  const [editSaleDate, setEditSaleDate] = useState('');
  const [editCondition, setEditCondition] = useState(NO_CONDITION_VALUE);
  const [editPlatform, setEditPlatform] = useState('eBay FR');
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAssembledDuo, setShowAssembledDuo] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [inspectedChartKey, setInspectedChartKey] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>('ALL');
  const swipeStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);
  const tiltPointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const { targetRef: tiltRef, handlers: tiltHandlers } = useCardTilt<HTMLDivElement>({
    touchMode: 'immediate',
  });

  const handleClose = () => {
    setIsLightboxOpen(false);
    setShowAssembledDuo(false);
    setInspectedChartKey(null);
    onClose();
  };

  const currentVisibleIndex = useMemo(() => {
    if (!card || !visibleCards || visibleCards.length === 0) return -1;
    return visibleCards.findIndex((c) => c.id === card.id);
  }, [card, visibleCards]);

  const prevCard =
    currentVisibleIndex > 0 && visibleCards ? visibleCards[currentVisibleIndex - 1] : null;
  const nextCard =
    currentVisibleIndex >= 0 && visibleCards && currentVisibleIndex < visibleCards.length - 1
      ? visibleCards[currentVisibleIndex + 1]
      : null;
  const hasPrev = Boolean(prevCard && onSelectCard);
  const hasNext = Boolean(nextCard && onSelectCard);

  const handleNavigatePrev = () => {
    if (!prevCard || !onSelectCard) return;
    setIsLightboxOpen(false);
    setShowAssembledDuo(false);
    setInspectedChartKey(null);
    onSelectCard(prevCard.id);
  };

  const handleNavigateNext = () => {
    if (!nextCard || !onSelectCard) return;
    setIsLightboxOpen(false);
    setShowAssembledDuo(false);
    setInspectedChartKey(null);
    onSelectCard(nextCard.id);
  };

  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isLightboxOpen) {
          e.stopPropagation();
          setIsLightboxOpen(false);
          return;
        }
        setShowAssembledDuo(false);
        setInspectedChartKey(null);
        onClose();
        return;
      }

      if (isLightboxOpen) return;

      const target = e.target as HTMLElement | null;
      const isEditable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      if (e.key === 'ArrowLeft' && prevCard && onSelectCard) {
        e.preventDefault();
        setIsLightboxOpen(false);
        setShowAssembledDuo(false);
        setInspectedChartKey(null);
        onSelectCard(prevCard.id);
      } else if (e.key === 'ArrowRight' && nextCard && onSelectCard) {
        e.preventDefault();
        setIsLightboxOpen(false);
        setShowAssembledDuo(false);
        setInspectedChartKey(null);
        onSelectCard(nextCard.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [card, onClose, prevCard, nextCard, onSelectCard, isLightboxOpen]);

  useEffect(() => {
    if (!card) return;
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
  }, [card]);

  const sortedHistory = useMemo(() => {
    if (!card?.price_history) return [];
    return [...card.price_history].sort((a, b) => {
      const dateCmp = a.sale_date.localeCompare(b.sale_date);
      if (dateCmp !== 0) return dateCmp;
      return (a.created_at || '').localeCompare(b.created_at || '');
    });
  }, [card]);

  const fullChartData: ChartPoint[] = useMemo(() => {
    const points: ChartPoint[] = sortedHistory.map((item, idx) => {
      // Moyenne glissante sur les 5 dernières ventes jusqu'à cet index (toujours calculée sur l'historique complet)
      const windowItems = sortedHistory.slice(Math.max(0, idx - 4), idx + 1);
      const avg =
        windowItems.reduce((sum, w) => sum + Number(w.price), 0) / windowItems.length;

      const dateObj = new Date(item.sale_date);
      const isValidDate = !isNaN(dateObj.getTime());
      const dateLabel = !isValidDate
        ? item.sale_date
        : dateObj.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
      const fullDate = !isValidDate
        ? item.sale_date
        : dateObj.toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          });

      return {
        index: idx + 1,
        id: item.id,
        chartKey: `${idx}-${item.id}`,
        timestamp: isValidDate ? dateObj.getTime() : null,
        dateLabel,
        fullDate,
        salePrice: Number(Number(item.price).toFixed(2)),
        rollingAverage: Number(avg.toFixed(2)),
        saleType: item.sale_type,
        title: item.source_title || item.platform || 'Vente enregistrée',
        condition: item.condition_detected,
        lotTotalPrice: item.lot_total_price ? Number(item.lot_total_price) : null,
      };
    });

    return points;
  }, [sortedHistory]);

  const chartData: ChartPoint[] = useMemo(() => {
    if (chartRange === 'ALL') return fullChartData;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setMonth(cutoff.getMonth() - (chartRange === '3M' ? 3 : 6));
    const cutoffMs = cutoff.getTime();
    return fullChartData.filter((point) => point.timestamp !== null && point.timestamp >= cutoffMs);
  }, [fullChartData, chartRange]);

  const chartDateLabelByKey = useMemo(
    () => new Map(chartData.map((point) => [point.chartKey, point.dateLabel])),
    [chartData]
  );

  const inspectedPoint = useMemo(() => {
    if (chartData.length === 0) return null;
    if (inspectedChartKey) {
      const match = chartData.find((p) => p.chartKey === inspectedChartKey);
      if (match) return match;
    }
    return chartData[chartData.length - 1];
  }, [chartData, inspectedChartKey]);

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
    if (idx >= 0 && idx < chartData.length) {
      setInspectedChartKey(chartData[idx].chartKey);
    }
  };

  if (!card) return null;

  const currentPrice = Number(card.current_market_price);
  const initialPrice = Number(card.initial_price);
  const marketEvolutionEuro = Number((currentPrice - initialPrice).toFixed(2));
  const marketEvolutionPct =
    initialPrice > 0
      ? Number(((marketEvolutionEuro / initialPrice) * 100).toFixed(1))
      : 0;

  const isOwned = card.collection?.is_owned ?? false;
  const purchasePrice =
    isOwned && card.collection?.purchase_price != null
      ? Number(card.collection.purchase_price)
      : null;
  const purchaseCondition = isOwned ? (card.collection?.condition ?? null) : null;
  const rawPurchaseDate = isOwned ? (card.collection?.purchase_date ?? null) : null;
  const formattedPurchaseDate = rawPurchaseDate
    ? (() => {
        const d = new Date(rawPurchaseDate);
        return isNaN(d.getTime())
          ? rawPurchaseDate
          : d.toLocaleDateString('fr-FR', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            });
      })()
    : null;

  const handleDeleteSale = async (sale: PriceHistoryItem) => {
    if (!isAdmin) return;
    if (sortedHistory.length <= 1) {
      setError(
        'Impossible de supprimer le dernier point d’historique (une carte doit conserver au moins une référence de prix).'
      );
      return;
    }

    setDeletingId(sale.id);
    setError(null);

    const { error: deleteErr } = await supabase
      .from('price_history')
      .delete()
      .eq('id', sale.id);

    setDeletingId(null);

    if (deleteErr) {
      setError(`Erreur lors de la suppression : ${deleteErr.message}`);
      return;
    }

    if (onHistoryChanged) {
      await onHistoryChanged(card.id);
    }
  };

  // Liste inversée (plus récente en haut) pour le tableau d'historique
  const reversedHistory = [...sortedHistory].reverse();

  const handleStartEditSale = (sale: PriceHistoryItem) => {
    if (!isAdmin) return;
    const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(sale.sale_date);
    setEditingSaleId(`${card.id}:${sale.id}`);
    setEditTitle(sale.source_title || '');
    setEditPriceStr(String(Number(sale.price)));
    setEditSaleDate(isoMatch ? isoMatch[1] : new Date().toISOString().split('T')[0]);
    setEditCondition(sale.condition_detected || NO_CONDITION_VALUE);
    setEditPlatform(sale.platform || 'eBay FR');
    setError(null);
  };

  const handleSaveEditSale = async (sale: PriceHistoryItem) => {
    if (!isAdmin) return;
    const parsedPrice = parseFloat(editPriceStr.replace(',', '.'));
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Le prix doit être supérieur à 0 €.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editSaleDate)) {
      setError('La date de vente est invalide.');
      return;
    }

    setSavingEdit(true);
    setError(null);

    const { error: updateErr } = await supabase
      .from('price_history')
      .update({
        source_title: editTitle.trim() || null,
        price: Number(parsedPrice.toFixed(2)),
        sale_date: editSaleDate,
        condition_detected: editCondition === NO_CONDITION_VALUE ? null : editCondition,
        platform: editPlatform.trim() || 'eBay FR',
      })
      .eq('id', sale.id);

    setSavingEdit(false);

    if (updateErr) {
      setError(`Erreur lors de la modification : ${updateErr.message}`);
      return;
    }

    setEditingSaleId(null);
    if (onHistoryChanged) {
      await onHistoryChanged(card.id);
    }
  };

  // Fiabilité de la cote basée uniquement sur les ventes validées (hors cote initiale MANUAL_INIT)
  const validatedSales = sortedHistory.filter((item) => item.sale_type !== 'MANUAL_INIT');
  const latestValidatedSale =
    validatedSales.length > 0 ? validatedSales[validatedSales.length - 1] : null;
  const priceReliabilityLabel = latestValidatedSale
    ? `Basé sur ${validatedSales.length} vente${validatedSales.length > 1 ? 's' : ''} validée${
        validatedSales.length > 1 ? 's' : ''
      } · dernière le ${formatDateDDMMYYYY(latestValidatedSale.sale_date)}`
    : 'Aucune vente validée enregistrée';

  // Liens externes de chasse (eBay FR en cours, eBay FR vendues, Cardmarket FR)
  const cleanCardName = card.name.replace(/\s*\([^)]*\)/g, '').trim();
  const cleanCardNumber = card.card_number.replace(/\s*\([^)]*\)/g, '').trim();
  const is30thReprint = card.set_code === '30C';
  const is25thReprint = card.set_code === '25C';
  const ebaySearchQuery = encodeURIComponent(
    `Pokemon ${cleanCardName} ${cleanCardNumber}${
      is30thReprint ? ' 30 ans' : is25thReprint ? ' 25 ans' : ''
    }`
  );
  const cardmarketSearchQuery = encodeURIComponent(`${cleanCardName} ${cleanCardNumber}`);
  const externalHuntingLinks = [
    {
      label: 'eBay En cours',
      href: `https://www.ebay.fr/sch/i.html?_nkw=${ebaySearchQuery}`,
      title: `Rechercher ${cleanCardName} (${cleanCardNumber}) en cours sur eBay FR`,
    },
    {
      label: 'eBay Vendues',
      href: `https://www.ebay.fr/sch/i.html?_nkw=${ebaySearchQuery}&LH_Sold=1&LH_Complete=1&_sop=13`,
      title: `Voir les ventes réussies de ${cleanCardName} (${cleanCardNumber}) sur eBay FR`,
    },
    {
      label: 'Cardmarket',
      href: `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${cardmarketSearchQuery}`,
      title: `Rechercher ${cleanCardName} (${cleanCardNumber}) sur Cardmarket FR`,
    },
  ];

  // Duo Légende assemblé (Haut au-dessus de Bas)
  const canShowLegendDuo =
    card.category === 'LEGENDE' &&
    !!partnerCard &&
    (card.legend_half === 'HAUT' || card.legend_half === 'BAS');
  const isDuoMode = showAssembledDuo && canShowLegendDuo;
  const duoHalves = canShowLegendDuo && partnerCard
    ? card.legend_half === 'HAUT'
      ? {
          top: { card, owned: isOwned, isCurrent: true },
          bottom: { card: partnerCard, owned: isPartnerOwned, isCurrent: false },
        }
      : {
          top: { card: partnerCard, owned: isPartnerOwned, isCurrent: false },
          bottom: { card, owned: isOwned, isCurrent: true },
        }
    : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 mobile-landscape:p-1.5 bg-background/70 backdrop-blur-md overflow-y-auto overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        onTouchStart={(e) => {
          if (e.touches.length !== 1) {
            swipeStartRef.current = null;
            return;
          }
          const targetEl = e.target as HTMLElement | null;
          const ignored = Boolean(targetEl?.closest('[data-no-swipe="true"]'));
          swipeStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            ignored,
          };
        }}
        onTouchEnd={(e) => {
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          if (!start || start.ignored || e.changedTouches.length !== 1) return;
          const deltaX = e.changedTouches[0].clientX - start.x;
          const deltaY = e.changedTouches[0].clientY - start.y;
          if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
            if (deltaX < 0) {
              handleNavigateNext();
            } else {
              handleNavigatePrev();
            }
          }
        }}
        className="modal-panel-enter glass-panel relative w-full max-w-4xl rounded-2xl sm:rounded-3xl border border-border/60 my-auto max-h-[94dvh] sm:max-h-[92vh] mobile-landscape:max-h-[96dvh] flex flex-col overflow-hidden"
      >
        {/* Barre supérieure ultra-fine fixe sur mobile (< sm) et paysage mobile : navigation ← / titre / → / fermer */}
        <div className="flex sm:hidden mobile-landscape:flex items-center justify-between gap-1.5 px-2.5 py-2 mobile-landscape:py-1.5 border-b border-border/50 bg-surface/60 shrink-0">
          {visibleCards && visibleCards.length > 1 ? (
            <button
              type="button"
              onClick={handleNavigatePrev}
              disabled={!hasPrev}
              aria-label="Carte précédente"
              className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all shrink-0"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <span className="w-2 shrink-0" />
          )}

          <h2 className="text-sm font-extrabold text-foreground truncate min-w-0 flex-1 text-center">
            {card.name}
          </h2>

          <div className="flex items-center gap-1 shrink-0">
            {visibleCards && visibleCards.length > 1 && (
              <button
                type="button"
                onClick={handleNavigateNext}
                disabled={!hasNext}
                aria-label="Carte suivante"
                className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all shrink-0"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Fermer"
              className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* En-tête fixe Desktop (sm: et plus, hors paysage mobile) */}
        <div className="hidden sm:flex mobile-landscape:hidden items-start justify-between gap-4 p-7 border-b border-border/50 bg-surface/40 shrink-0">
          <div className="flex items-center gap-5 min-w-0">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="relative shrink-0">
                <div
                  {...tiltHandlers}
                  onPointerDown={(e) => {
                    tiltPointerDownRef.current = { x: e.clientX, y: e.clientY };
                    tiltHandlers.onPointerDown?.(e);
                  }}
                  onPointerUp={(e) => {
                    const start = tiltPointerDownRef.current;
                    tiltPointerDownRef.current = null;
                    tiltHandlers.onPointerUp?.(e);
                    if (
                      start &&
                      Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6
                    ) {
                      setIsLightboxOpen(true);
                    }
                  }}
                  onPointerCancel={(e) => {
                    tiltPointerDownRef.current = null;
                    tiltHandlers.onPointerCancel?.(e);
                  }}
                  className="card-no-callout relative shrink-0 touch-none select-none cursor-zoom-in"
                  title="Cliquer pour agrandir ou incliner au survol"
                >
                  <div ref={tiltRef} data-touch-tilt="true" className="card-tilt w-24">
                    <div className="card-scan-float rounded-[4.5%/3.2%] w-full">
                      <div className="card-holo relative w-full aspect-[2.5/3.5]">
                        <ModalCardImage
                          key={card.id}
                          card={card}
                          sizes="(max-width: 640px) 160px, 240px"
                          className="object-cover rounded-[4.5%/3.2%]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(true)}
                  aria-label="Agrandir la carte"
                  title="Agrandir la carte"
                  className="absolute -bottom-1.5 -right-1.5 z-20 inline-flex items-center justify-center w-7 h-7 rounded-full glass-panel border border-border/70 text-muted hover:text-accent hover:border-accent/60 active:scale-95 transition-all shadow-md"
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {canShowLegendDuo && (
                <button
                  type="button"
                  onClick={() => setShowAssembledDuo((prev) => !prev)}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold border transition-all active:scale-[0.97] whitespace-nowrap ${
                    isDuoMode
                      ? 'bg-legend text-accent-foreground border-legend shadow-sm'
                      : 'bg-legend/10 hover:bg-legend/20 text-legend border-legend/35'
                  }`}
                >
                  <BookOpen className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{isDuoMode ? 'Vue individuelle' : 'Voir le duo assemblé'}</span>
                </button>
              )}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {card.category === 'PRIME' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-prime/15 text-prime border border-prime/30">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    PRIME
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-legend/15 text-legend border border-legend/30">
                    LÉGENDE
                  </span>
                )}

                {card.legend_half === 'HAUT' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/30">
                    <ArrowUp className="w-3 h-3" aria-hidden="true" />
                    HAUT
                  </span>
                )}

                {card.legend_half === 'BAS' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent-secondary/15 text-accent-secondary border border-accent-secondary/30">
                    <ArrowDown className="w-3 h-3" aria-hidden="true" />
                    BAS
                  </span>
                )}

                <span className="text-xs font-mono font-semibold text-foreground bg-foreground/10 px-2 py-0.5 rounded-md">
                  {card.set_name} • {card.card_number}
                </span>

                {isOwned && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/15 text-accent border border-accent/30">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Possédée
                  </span>
                )}
              </div>

              <h2 className="text-2xl font-extrabold text-foreground leading-tight">
                {card.name}
              </h2>

              <div className="flex flex-wrap items-start gap-4 pt-1">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-muted block">
                    Cote actuelle (Moy. 5 ventes)
                  </span>
                  <span className="text-xl font-black font-mono tabular-nums text-accent block leading-tight">
                    {currentPrice.toFixed(2)} €
                  </span>
                  <span className="text-[11px] text-muted block mt-0.5">
                    {priceReliabilityLabel}
                  </span>
                </div>

                <div className="h-7 w-px bg-border/60 mt-1" />

                <div>
                  <span className="text-[11px] uppercase tracking-wider text-muted block">
                    Évolution vs Cote initiale ({initialPrice.toFixed(2)} €)
                  </span>
                  <span
                    className={`text-sm font-bold font-mono tabular-nums inline-flex items-center gap-1 ${
                      marketEvolutionEuro >= 0 ? 'text-accent' : 'text-negative'
                    }`}
                  >
                    {marketEvolutionEuro >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {marketEvolutionEuro >= 0
                      ? `+${marketEvolutionEuro.toFixed(2)} € (+${marketEvolutionPct}%)`
                      : `${marketEvolutionEuro.toFixed(2)} € (${marketEvolutionPct}%)`}
                  </span>
                </div>

                {isOwned && (purchasePrice !== null || purchaseCondition || formattedPurchaseDate) && (
                  <>
                    <div className="h-7 w-px bg-border/60 mt-1" />
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-accent/80 block">
                        Prix d&apos;achat
                      </span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {purchasePrice !== null && (
                          <span className="text-sm font-bold font-mono tabular-nums text-foreground">
                            {purchasePrice.toFixed(2)} €{' '}
                            <span
                              className={
                                currentPrice - purchasePrice >= 0
                                  ? 'text-accent'
                                  : 'text-negative'
                              }
                            >
                              ({currentPrice - purchasePrice >= 0 ? '+' : ''}
                              {(currentPrice - purchasePrice).toFixed(2)} €)
                            </span>
                          </span>
                        )}
                        {purchaseCondition && (
                          <span className="text-[11px] font-semibold text-foreground bg-surface px-2 py-0.5 rounded border border-border">
                            {purchaseCondition}
                          </span>
                        )}
                        {formattedPurchaseDate && (
                          <span className="text-[11px] text-muted inline-flex items-center gap-1 whitespace-nowrap">
                            <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {formattedPurchaseDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Raccourcis de chasse externes (Desktop) */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {externalHuntingLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.title}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-surface/65 hover:bg-accent/15 text-muted hover:text-accent border border-border/70 hover:border-accent/40 transition-all active:scale-[0.97] whitespace-nowrap"
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {visibleCards && visibleCards.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handleNavigatePrev}
                  disabled={!hasPrev}
                  aria-label="Carte précédente"
                  className="min-w-9 min-h-9 inline-flex items-center justify-center rounded-2xl text-muted hover:text-foreground hover:bg-foreground/10 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleNavigateNext}
                  disabled={!hasNext}
                  aria-label="Carte suivante"
                  className="min-w-9 min-h-9 inline-flex items-center justify-center rounded-2xl text-muted hover:text-foreground hover:bg-foreground/10 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all shrink-0"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
                <div className="w-px h-5 bg-border/60 mx-1" aria-hidden="true" />
              </>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Fermer"
              className="min-w-9 min-h-9 inline-flex items-center justify-center rounded-2xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Corps scrollable (inclut le header compact sur mobile < sm et paysage mobile) */}
        <div className="p-3 sm:p-7 mobile-landscape:p-2.5 overflow-y-auto overflow-x-hidden overscroll-contain space-y-4 sm:space-y-6 mobile-landscape:space-y-3">
          {/* Header compact scrollable sur mobile (< sm) et paysage mobile */}
          <div className="sm:hidden mobile-landscape:block p-3 mobile-landscape:p-2.5 rounded-2xl bg-surface/45 border border-border/50 space-y-3 mobile-landscape:space-y-0">
            {/* Ligne 1 : miniature à gauche + infos (en paysage mobile, cote + évolution + liens sont aussi à droite) */}
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="relative shrink-0">
                  <div
                    onClick={() => setIsLightboxOpen(true)}
                    className="w-16 mobile-landscape:w-20 card-scan-float rounded-[4.5%/3.2%] cursor-zoom-in"
                  >
                    <div className="card-holo relative w-full aspect-[2.5/3.5]">
                      <ModalCardImage
                        key={`mobile-${card.id}`}
                        card={card}
                        sizes="160px"
                        className="object-cover rounded-[4.5%/3.2%]"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLightboxOpen(true)}
                    aria-label="Agrandir la carte"
                    title="Agrandir la carte"
                    className="absolute -bottom-1 -right-1 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full glass-panel border border-border/70 text-muted hover:text-accent hover:border-accent/60 active:scale-95 transition-all shadow-sm"
                  >
                    <ZoomIn className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
                {canShowLegendDuo && (
                  <button
                    type="button"
                    onClick={() => setShowAssembledDuo((prev) => !prev)}
                    className={`min-h-6 inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all active:scale-[0.97] whitespace-nowrap ${
                      isDuoMode
                        ? 'bg-legend text-accent-foreground border-legend shadow-sm'
                        : 'bg-legend/10 hover:bg-legend/20 text-legend border-legend/35'
                    }`}
                  >
                    <BookOpen className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{isDuoMode ? 'Individuelle' : 'Duo'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1">
                  {card.category === 'PRIME' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-prime/15 text-prime border border-prime/30">
                      <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                      PRIME
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-legend/15 text-legend border border-legend/30">
                      LÉGENDE
                    </span>
                  )}

                  {card.legend_half === 'HAUT' && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/30">
                      <ArrowUp className="w-2.5 h-2.5" aria-hidden="true" />
                      HAUT
                    </span>
                  )}

                  {card.legend_half === 'BAS' && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-secondary/15 text-accent-secondary border border-accent-secondary/30">
                      <ArrowDown className="w-2.5 h-2.5" aria-hidden="true" />
                      BAS
                    </span>
                  )}

                  {isOwned && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent/15 text-accent border border-accent/30">
                      <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                      Possédée
                    </span>
                  )}

                  <span className="hidden mobile-landscape:inline-block text-[10px] font-mono font-semibold text-foreground bg-foreground/10 px-1.5 py-0.5 rounded-md">
                    {card.set_name} • {card.card_number}
                  </span>
                </div>

                <p className="text-base font-extrabold text-foreground leading-tight">
                  {card.name}
                </p>

                <span className="inline-block mobile-landscape:hidden text-[11px] font-mono font-semibold text-foreground bg-foreground/10 px-2 py-0.5 rounded-md">
                  {card.set_name} • {card.card_number}
                </span>

                {/* Paysage mobile : Cote + Évolution + 3 liens externes compacts à droite de la carte */}
                <div className="hidden mobile-landscape:flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 border-t border-border/40">
                  <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-[10px] uppercase tracking-wider text-muted">Cote</span>
                    <span className="text-sm font-black font-mono tabular-nums text-accent">
                      {currentPrice.toFixed(2)}&nbsp;€
                    </span>
                  </div>

                  <span
                    className={`text-xs font-bold font-mono tabular-nums inline-flex items-center gap-1 whitespace-nowrap ${
                      marketEvolutionEuro >= 0 ? 'text-accent' : 'text-negative'
                    }`}
                  >
                    {marketEvolutionEuro >= 0 ? (
                      <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {marketEvolutionEuro >= 0
                        ? `+${marketEvolutionEuro.toFixed(2)} € (${marketEvolutionPct}%)`
                        : `${marketEvolutionEuro.toFixed(2)} € (${marketEvolutionPct}%)`}
                    </span>
                  </span>

                  {isOwned && purchasePrice !== null && (
                    <span className="text-[11px] font-mono tabular-nums text-muted whitespace-nowrap">
                      Achat :{' '}
                      <strong className="text-foreground">{purchasePrice.toFixed(2)}&nbsp;€</strong>
                    </span>
                  )}
                </div>

                <div className="hidden mobile-landscape:flex items-center gap-1.5 pt-1">
                  {externalHuntingLinks.map((link) => (
                    <a
                      key={`landscape-${link.label}`}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.title}
                      className="min-h-7 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-semibold bg-surface/75 hover:bg-accent/15 text-muted hover:text-accent border border-border/70 hover:border-accent/40 transition-all active:scale-[0.97] whitespace-nowrap"
                    >
                      <span>{link.label}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Ligne 2 (portrait uniquement) : Cote actuelle et Évolution côte à côte */}
            <div className="mobile-landscape:hidden grid grid-cols-2 gap-3 pt-2 border-t border-border/40">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-muted block">
                  Cote actuelle
                </span>
                <span className="text-base font-black font-mono tabular-nums text-accent block leading-tight">
                  {currentPrice.toFixed(2)} €
                </span>
                <span className="text-[10px] text-muted block mt-0.5 leading-snug">
                  {priceReliabilityLabel}
                </span>
              </div>

              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-muted block">
                  Évolution ({initialPrice.toFixed(2)} €)
                </span>
                <span
                  className={`text-xs font-bold font-mono tabular-nums inline-flex items-center gap-1 mt-0.5 ${
                    marketEvolutionEuro >= 0 ? 'text-accent' : 'text-negative'
                  }`}
                >
                  {marketEvolutionEuro >= 0 ? (
                    <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {marketEvolutionEuro >= 0
                      ? `+${marketEvolutionEuro.toFixed(2)} € (${marketEvolutionPct}%)`
                      : `${marketEvolutionEuro.toFixed(2)} € (${marketEvolutionPct}%)`}
                  </span>
                </span>
              </div>
            </div>

            {isOwned && (purchasePrice !== null || purchaseCondition || formattedPurchaseDate) && (
              <div className="mobile-landscape:hidden pt-2 border-t border-border/40 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                <span className="text-[10px] uppercase tracking-wider text-accent/80 font-semibold">
                  Achat :
                </span>
                {purchasePrice !== null && (
                  <span className="font-bold font-mono tabular-nums text-foreground">
                    {purchasePrice.toFixed(2)} €{' '}
                    <span
                      className={
                        currentPrice - purchasePrice >= 0 ? 'text-accent' : 'text-negative'
                      }
                    >
                      ({currentPrice - purchasePrice >= 0 ? '+' : ''}
                      {(currentPrice - purchasePrice).toFixed(2)} €)
                    </span>
                  </span>
                )}
                {purchaseCondition && (
                  <span className="text-[10px] font-semibold text-foreground bg-surface px-1.5 py-0.5 rounded border border-border">
                    {purchaseCondition}
                  </span>
                )}
                {formattedPurchaseDate && (
                  <span className="text-[10px] text-muted inline-flex items-center gap-1 whitespace-nowrap">
                    <Calendar className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    {formattedPurchaseDate}
                  </span>
                )}
              </div>
            )}

            {/* Ligne 3 (portrait uniquement) : 3 liens externes sur une seule ligne horizontale compacte */}
            <div className="mobile-landscape:hidden grid grid-cols-3 gap-1.5 pt-1">
              {externalHuntingLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={link.title}
                  className="min-h-8 inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-xl text-[10px] font-semibold bg-surface/75 hover:bg-accent/15 text-muted hover:text-accent border border-border/70 hover:border-accent/40 transition-all active:scale-[0.97] whitespace-nowrap truncate"
                >
                  <span className="truncate">{link.label}</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
          {error && (
            <div className="p-3.5 rounded-2xl bg-negative/15 border border-negative/35 text-xs text-negative">
              {error}
            </div>
          )}

          {/* Aperçu du duo Légende assemblé (Haut au-dessus de Bas, bord à bord) */}
          {isDuoMode && duoHalves && (
            <div className="p-4 sm:p-6 rounded-3xl bg-background/40 border border-legend/30 space-y-4">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-legend shrink-0" aria-hidden="true" />
                  Duo Légende assemblé · {card.set_name}
                </h3>
                <p className="hidden sm:block text-xs text-muted">
                  Clique sur l&apos;autre moitié pour consulter sa fiche et son historique.
                </p>
              </div>

              <div className="flex flex-col md:flex-row items-center justify-center gap-5 md:gap-8">
                {/* Empilement bord à bord Haut + Bas au format paysage (rotation 90° horaire) */}
                <div className="w-full max-w-[340px] sm:max-w-[380px] shrink-0 card-scan-float rounded-xl overflow-hidden flex flex-col gap-0 border border-border/40">
                  {[duoHalves.top, duoHalves.bottom].map((half, idx) => {
                    const isTop = idx === 0;
                    const roundingClass = isTop ? 'rounded-t-xl' : 'rounded-b-xl';
                    const imageEl = (
                      <div
                        className={`relative w-full aspect-[88/63] overflow-hidden ${roundingClass}`}
                      >
                        <div
                          style={{
                            width: 'calc(100% * 63 / 88)',
                            height: 'calc(100% * 88 / 63)',
                          }}
                          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90"
                        >
                          <ModalCardImage
                            key={half.card.id}
                            card={half.card}
                            sizes="(max-width: 640px) 450px, 560px"
                            className={`object-cover transition-all duration-300 ${
                              half.owned ? 'opacity-100' : 'opacity-50 grayscale-[40%]'
                            }`}
                          />
                        </div>
                        {!half.owned && (
                          <span className="pointer-events-none absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold bg-background/85 text-foreground border border-border/70 backdrop-blur-sm">
                            Manquante
                          </span>
                        )}
                      </div>
                    );

                    if (!half.isCurrent && onSelectCard) {
                      return (
                        <button
                          key={half.card.id}
                          type="button"
                          onClick={() => onSelectCard(half.card.id)}
                          title={`Basculer vers la fiche de ${half.card.name}`}
                          className="block w-full p-0 m-0 border-0 bg-transparent text-left leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-legend group"
                        >
                          {imageEl}
                        </button>
                      );
                    }

                    return (
                      <div key={half.card.id} className="w-full leading-none">
                        {imageEl}
                      </div>
                    );
                  })}
                </div>

                {/* Légende & accès rapide aux deux moitiés */}
                <div className="w-full max-w-[340px] sm:max-w-[380px] md:max-w-xs space-y-2.5">
                  {[duoHalves.top, duoHalves.bottom].map((half, idx) => {
                    const isTop = idx === 0;
                    return (
                      <div
                        key={half.card.id}
                        className={`p-3 rounded-2xl border transition-colors ${
                          half.isCurrent
                            ? 'bg-legend/10 border-legend/40'
                            : 'bg-surface/50 border-border/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${
                              isTop ? 'text-accent-tertiary' : 'text-accent-secondary'
                            }`}
                          >
                            {isTop ? (
                              <ArrowUp className="w-3 h-3" />
                            ) : (
                              <ArrowDown className="w-3 h-3" />
                            )}
                            Moitié {isTop ? 'Haut' : 'Bas'} · {half.card.card_number}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              half.owned
                                ? 'bg-accent/15 text-accent border-accent/30'
                                : 'bg-foreground/10 text-muted border-border'
                            }`}
                          >
                            {half.owned ? 'Possédée' : 'Manquante'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-foreground truncate">
                          {half.card.name}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold tabular-nums text-accent">
                            {Number(half.card.current_market_price).toFixed(2)} €
                          </span>
                          {half.isCurrent ? (
                            <span className="text-[10px] font-semibold text-legend">
                              Fiche ouverte
                            </span>
                          ) : (
                            onSelectCard && (
                              <button
                                type="button"
                                onClick={() => onSelectCard(half.card.id)}
                                className="text-[11px] font-semibold text-accent hover:underline"
                              >
                                Ouvrir sa fiche →
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Section 1 : Courbe d'évolution Recharts */}
          <div className="p-3.5 sm:p-6 mobile-landscape:p-3 rounded-3xl mobile-landscape:rounded-2xl bg-background/40 border border-border/50 space-y-3 sm:space-y-4 mobile-landscape:space-y-2.5 overflow-x-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1 sm:space-y-0.5">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <span>
                    Évolution ({chartData.length} pt{chartData.length > 1 ? 's' : ''})
                  </span>
                </h3>
                <div className="flex items-center gap-3 text-[11px] font-medium text-muted">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-accent inline-block shrink-0" />
                    Vente
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-3.5 border-t-2 border-dashed border-average inline-block shrink-0" />
                    Moyenne
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {fullChartData.length > 0 && (
                  <div
                    role="group"
                    aria-label="Période du graphique"
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-surface/70 border border-border/70"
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
                          className={`min-h-7 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all active:scale-95 ${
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
                )}

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    {onAddManualSaleForCard && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onAddManualSaleForCard(card);
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-accent/15 hover:bg-accent active:scale-[0.97] text-accent hover:text-accent-foreground border border-accent/30 transition-all flex items-center gap-1.5"
                      >
                        <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Ajouter une vente
                      </button>
                    )}
                    {onEditCollection && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditCollection(card);
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-foreground/10 hover:bg-foreground/15 active:scale-[0.97] text-foreground border border-border transition-all flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        Ma fiche
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {fullChartData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-muted">
                Aucune donnée d&apos;historique disponible pour cette carte.
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-44 flex flex-col items-center justify-center gap-2.5 text-center px-4">
                <p className="text-xs text-muted">
                  Aucune vente enregistrée sur les {chartRange === '3M' ? '3' : '6'} derniers mois.
                </p>
                <button
                  type="button"
                  onClick={() => setChartRange('ALL')}
                  className="min-h-8 px-3 py-1.5 rounded-xl text-xs font-semibold bg-accent/15 hover:bg-accent text-accent hover:text-accent-foreground border border-accent/30 transition-all active:scale-[0.97]"
                >
                  Afficher tout l&apos;historique
                </button>
              </div>
            ) : (
              <>
                {/* Bandeau d'inspection dédié sur mobile (< sm) et paysage mobile */}
                {inspectedPoint && (
                  <div className="sm:hidden mobile-landscape:block p-2.5 mobile-landscape:p-2 rounded-2xl bg-surface/65 border border-border/70 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground truncate">
                        {inspectedPoint.fullDate}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap ${
                          inspectedPoint.saleType === 'LOT_WEIGHTED'
                            ? 'bg-lot/20 text-lot border-lot/35'
                            : inspectedPoint.saleType === 'SINGLE'
                              ? 'bg-accent/20 text-accent border-accent/35'
                              : 'bg-foreground/10 text-foreground border-border'
                        }`}
                      >
                        {inspectedPoint.saleType === 'LOT_WEIGHTED'
                          ? 'Lot pondéré'
                          : inspectedPoint.saleType === 'SINGLE'
                            ? 'Vente unitaire'
                            : 'Cote initiale'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums font-extrabold text-accent">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                        {inspectedPoint.salePrice.toLocaleString('fr-FR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        &nbsp;€
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-average">
                        <span className="w-1.5 h-1.5 rounded-full bg-average shrink-0" />
                        Moy.{' '}
                        {inspectedPoint.rollingAverage.toLocaleString('fr-FR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        &nbsp;€
                      </span>
                      {inspectedPoint.condition && (
                        <span className="text-[10px] font-semibold text-foreground bg-background/60 px-1.5 py-0.5 rounded border border-border/60">
                          {inspectedPoint.condition}
                        </span>
                      )}
                    </div>

                    <p className="text-muted truncate">{inspectedPoint.title}</p>

                    {!inspectedChartKey && chartData.length > 1 && (
                      <p className="text-[10px] text-muted/80 italic">
                        Touche ou glisse sur la courbe pour inspecter une vente
                      </p>
                    )}
                  </div>
                )}

                <div
                  data-no-swipe="true"
                  className="h-60 sm:h-72 mobile-landscape:h-40 w-full pt-2 mobile-landscape:pt-1 [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none [&_*:focus:not(:focus-visible)]:outline-none"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartData}
                      margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      onMouseMove={handleChartInteract}
                      onClick={handleChartInteract}
                    >
                    <defs>
                      <linearGradient id="colorSalePrice" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent-primary)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis
                      dataKey="chartKey"
                      tickFormatter={(value: string) =>
                        chartDateLabelByKey.get(value) ?? value
                      }
                      stroke="var(--muted)"
                      fontSize={10}
                      tickLine={false}
                    />
                    <YAxis
                      width={46}
                      stroke="var(--muted)"
                      fontSize={10}
                      tickLine={false}
                      tickFormatter={(val) => `${val}€`}
                      domain={
                        chartData.length === 1
                          ? [
                              (dataMin: number) => Math.max(0, Math.floor(dataMin * 0.85)),
                              (dataMax: number) => Math.ceil(dataMax * 1.15) || 10,
                            ]
                          : ['auto', 'auto']
                      }
                    />
                    <Tooltip
                      allowEscapeViewBox={{ x: false, y: false }}
                      cursor={{
                        stroke: 'var(--accent-primary)',
                        strokeWidth: 1.5,
                        strokeDasharray: '4 4',
                      }}
                      wrapperStyle={{
                        outline: 'none',
                        maxWidth: 'calc(100% - 12px)',
                        zIndex: 20,
                      }}
                      content={<CardDetailsTooltipBridge onInspectChartKey={setInspectedChartKey} />}
                    />
                    {purchasePrice !== null && (
                      <ReferenceLine
                        y={purchasePrice}
                        stroke="var(--accent-secondary)"
                        strokeDasharray="4 4"
                        label={{
                          value: `Achat (${purchasePrice.toFixed(2)}€)`,
                          position: 'insideTopRight',
                          fill: 'var(--accent-secondary)',
                          fontSize: 11,
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="salePrice"
                      name="Prix de vente"
                      stroke="var(--accent-primary)"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorSalePrice)"
                      dot={
                        chartData.length === 1
                          ? {
                              r: 5,
                              fill: 'var(--accent-primary)',
                              stroke: 'var(--background)',
                              strokeWidth: 2,
                            }
                          : false
                      }
                      activeDot={{ r: 5, fill: 'var(--accent-primary)' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="rollingAverage"
                      name="Moyenne glissante (5 ventes)"
                      stroke="var(--accent-average)"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      fillOpacity={0}
                      activeDot={{ r: 4, fill: 'var(--accent-average)' }}
                    />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>

          {/* Section 2 : Historique détaillé des ventes */}
          <div className="space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <History className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                Historique des ventes validées ({reversedHistory.length})
              </h3>
              <span className="text-[11px] text-muted">
                Les 5 ventes les plus récentes déterminent la cote actuelle
              </span>
            </div>

            <div className="space-y-2">
              {reversedHistory.map((item, idx) => {
                const isIncludedInMovingAvg = idx < 5;
                const saleTypeText =
                  item.sale_type === 'SINGLE'
                    ? 'Vente unitaire'
                    : item.sale_type === 'LOT_WEIGHTED'
                      ? item.lot_total_price
                        ? `Lot pondéré (${Number(item.lot_total_price).toFixed(2)} €)`
                        : 'Lot pondéré'
                      : 'Cote initiale';
                const mobileMetaParts = [
                  item.platform,
                  saleTypeText,
                  item.condition_detected,
                ].filter(Boolean);

                if (isAdmin && editingSaleId === `${card.id}:${item.id}`) {
                  const conditionOptions = [
                    { value: NO_CONDITION_VALUE, label: 'Non précisé' },
                    ...Array.from(
                      new Set(
                        item.condition_detected &&
                          !EDIT_CONDITION_OPTIONS.includes(item.condition_detected)
                          ? [...EDIT_CONDITION_OPTIONS, item.condition_detected]
                          : EDIT_CONDITION_OPTIONS
                      )
                    ).map((c) => ({ value: c, label: c })),
                  ];
                  const platformOptions = Array.from(
                    new Set(
                      item.platform && !EDIT_PLATFORM_OPTIONS.includes(item.platform)
                        ? [...EDIT_PLATFORM_OPTIONS, item.platform]
                        : EDIT_PLATFORM_OPTIONS
                    )
                  ).map((p) => ({ value: p, label: p }));

                  return (
                    <div
                      key={item.id}
                      data-no-swipe="true"
                      className="p-3 sm:p-4 rounded-xl border border-accent/40 bg-accent/5 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-8">
                          <label
                            htmlFor={`edit-sale-title-${item.id}`}
                            className="block text-xs font-medium text-foreground mb-1"
                          >
                            Titre / Description
                          </label>
                          <input
                            id={`edit-sale-title-${item.id}`}
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-surface border border-border text-xs sm:text-sm text-foreground focus:outline-none focus:border-accent"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`edit-sale-price-${item.id}`}
                            className="block text-xs font-medium text-foreground mb-1"
                          >
                            Prix (€)
                          </label>
                          <input
                            id={`edit-sale-price-${item.id}`}
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={editPriceStr}
                            onChange={(e) => setEditPriceStr(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-surface border border-border text-sm font-bold font-mono tabular-nums text-accent focus:outline-none focus:border-accent"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <span className="block text-xs font-medium text-foreground mb-1">Date</span>
                          <DatePicker
                            value={editSaleDate}
                            onChange={(d) =>
                              setEditSaleDate(d || new Date().toISOString().split('T')[0])
                            }
                            ariaLabel="Date de la vente"
                            allowClear={false}
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <span className="block text-xs font-medium text-foreground mb-1">État</span>
                          <FilterSelect
                            value={editCondition}
                            options={conditionOptions}
                            onChange={setEditCondition}
                            ariaLabel="État de la vente"
                            buttonClassName="py-2 rounded-xl bg-surface"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <span className="block text-xs font-medium text-foreground mb-1">
                            Plateforme
                          </span>
                          <FilterSelect
                            value={editPlatform}
                            options={platformOptions}
                            onChange={setEditPlatform}
                            ariaLabel="Plateforme de la vente"
                            buttonClassName="py-2 rounded-xl bg-surface"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSaleId(null)}
                          disabled={savingEdit}
                          className="min-h-9 px-3.5 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-foreground/10 active:scale-[0.97] transition-all disabled:opacity-50"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditSale(item)}
                          disabled={savingEdit}
                          className="min-h-9 px-4 py-2 rounded-xl text-xs font-bold bg-accent hover:bg-accent/90 text-accent-foreground active:scale-[0.97] transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                          {savingEdit ? 'Enregistrement...' : 'Enregistrer'}
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className={`p-3 sm:p-3.5 rounded-xl border transition-colors ${
                      isIncludedInMovingAvg
                        ? 'bg-foreground/5 border-border'
                        : 'bg-foreground/5 border-border opacity-75'
                    }`}
                  >
                    {/* Layout Mobile (< sm) en 3 lignes propres */}
                    <div className="flex flex-col gap-2 sm:hidden">
                      {/* Ligne 1 : Prix à gauche + date & badge TOP 5 à droite */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-extrabold font-mono tabular-nums text-accent">
                          {Number(item.price).toLocaleString('fr-FR', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                          &nbsp;€
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-muted inline-flex items-center gap-1 whitespace-nowrap">
                            <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {formatDateDDMMYYYY(item.sale_date)}
                          </span>
                          {isIncludedInMovingAvg && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent/10 text-accent border border-accent/20 whitespace-nowrap">
                              TOP 5
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Ligne 2 : Titre de l'annonce */}
                      <p className="text-xs text-foreground font-medium line-clamp-2 leading-snug">
                        {item.source_title || item.platform}
                      </p>

                      {/* Ligne 3 : Métadonnées discrètes à gauche + 2 boutons regroupés à droite */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-muted truncate min-w-0">
                          {mobileMetaParts.join(' · ')}
                        </span>

                        {(item.source_url || isAdmin) && (
                          <div className="flex items-center gap-2 shrink-0">
                            {item.source_url && (
                              <a
                                href={item.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Voir l'annonce source"
                                className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-lg bg-surface hover:bg-foreground/10 text-foreground hover:text-accent border border-border transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              </a>
                            )}

                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleStartEditSale(item)}
                                aria-label="Modifier cette entrée de l'historique"
                                className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-lg bg-surface hover:bg-foreground/10 text-muted hover:text-accent border border-border active:scale-95 transition-all"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}

                            {isAdmin && sortedHistory.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSale(item)}
                                disabled={deletingId === item.id}
                                aria-label="Supprimer cette entrée de l'historique"
                                className="min-w-8 min-h-8 inline-flex items-center justify-center rounded-lg bg-surface hover:bg-negative/15 text-muted hover:text-negative border border-border hover:border-negative/40 active:scale-95 transition-all disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Layout Desktop (sm: et plus) intact */}
                    <div className="hidden sm:flex sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.sale_type === 'SINGLE' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-accent/15 text-accent border border-accent/30">
                              <Tag className="w-3 h-3" aria-hidden="true" />
                              Vente unitaire
                            </span>
                          )}
                          {item.sale_type === 'LOT_WEIGHTED' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-lot/15 text-lot border border-lot/30">
                              <Layers className="w-3 h-3" aria-hidden="true" />
                              Lot pondéré
                              {item.lot_total_price
                                ? ` (Lot à ${Number(item.lot_total_price).toFixed(2)} €)`
                                : ''}
                            </span>
                          )}
                          {item.sale_type === 'MANUAL_INIT' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-foreground/10 text-foreground border border-border">
                              <ShieldCheck className="w-3 h-3 text-accent" aria-hidden="true" />
                              Cote initiale
                            </span>
                          )}

                          {isIncludedInMovingAvg && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/20">
                              Top 5 actif
                            </span>
                          )}

                          <span className="text-xs text-muted flex items-center gap-1">
                            <Calendar className="w-3 h-3" aria-hidden="true" />
                            {new Date(item.sale_date).toLocaleDateString('fr-FR')}
                          </span>

                          {item.condition_detected && (
                            <span className="text-xs text-foreground bg-surface px-2 py-0.5 rounded border border-border">
                              {item.condition_detected}
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-foreground font-medium truncate">
                          {item.source_title || item.platform}
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-3 shrink-0">
                        <div className="text-right">
                          <span className="text-base font-extrabold text-accent">
                            {Number(item.price).toFixed(2)} €
                          </span>
                          <span className="block text-[10px] text-muted">{item.platform}</span>
                        </div>

                        {item.source_url && (
                          <a
                            href={item.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Voir l'annonce source"
                            className="p-2 rounded-lg bg-surface hover:bg-foreground/10 text-foreground hover:text-accent border border-border transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          </a>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleStartEditSale(item)}
                            aria-label="Modifier cette entrée de l'historique"
                            className="p-2 rounded-lg bg-surface hover:bg-foreground/10 text-muted hover:text-accent border border-border active:scale-95 transition-all"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}

                        {isAdmin && sortedHistory.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSale(item)}
                            disabled={deletingId === item.id}
                            aria-label="Supprimer cette entrée de l'historique"
                            className="p-2 rounded-lg bg-surface hover:bg-negative/15 text-muted hover:text-negative border border-border hover:border-negative/40 active:scale-95 transition-all disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox plein écran de la carte (ou du duo Légende assemblé) */}
      {isLightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Aperçu plein écran de ${card.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsLightboxOpen(false);
          }}
          className="modal-backdrop-enter fixed inset-0 z-[60] bg-background/85 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 sm:p-6"
        >
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            aria-label="Fermer l'aperçu plein écran"
            className="fixed top-4 right-4 z-10 glass-panel min-w-10 min-h-10 inline-flex items-center justify-center rounded-xl border border-border/70 text-foreground hover:text-accent hover:border-accent/60 active:scale-95 transition-all"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          {isDuoMode && duoHalves ? (
            <div className="modal-panel-enter w-[min(86vw,500px)] max-h-[82vh] card-scan-float rounded-2xl overflow-hidden flex flex-col gap-0 border border-border/60 shadow-2xl">
              {[duoHalves.top, duoHalves.bottom].map((half, idx) => {
                const isTop = idx === 0;
                const roundingClass = isTop ? 'rounded-t-2xl' : 'rounded-b-2xl';
                return (
                  <div
                    key={half.card.id}
                    className={`relative w-full aspect-[88/63] overflow-hidden ${roundingClass}`}
                  >
                    <div
                      style={{
                        width: 'calc(100% * 63 / 88)',
                        height: 'calc(100% * 88 / 63)',
                      }}
                      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90"
                    >
                      <ModalCardImage
                        key={`lightbox-${half.card.id}`}
                        card={half.card}
                        sizes="(max-width: 640px) 90vw, 600px"
                        className={`object-cover ${
                          half.owned ? 'opacity-100' : 'opacity-50 grayscale-[40%]'
                        }`}
                      />
                    </div>
                    {!half.owned && (
                      <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-background/85 text-foreground border border-border/70 backdrop-blur-sm">
                        Manquante
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <LightboxCardImage key={`lightbox-${card.id}`} card={card} />
          )}

          <div className="glass-panel px-4 py-1.5 rounded-full border border-border/70 text-xs sm:text-sm font-bold text-foreground flex items-center gap-2 max-w-[90vw]">
            <span className="truncate">
              {isDuoMode && duoHalves ? `${duoHalves.top.card.name} + ${duoHalves.bottom.card.name}` : card.name}
            </span>
            <span className="font-mono text-muted shrink-0">
              {isDuoMode && duoHalves
                ? `${duoHalves.top.card.card_number} · ${duoHalves.bottom.card.card_number}`
                : card.card_number}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
