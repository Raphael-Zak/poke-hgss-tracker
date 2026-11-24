'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CardWithCollection, PriceHistoryItem } from '@/types/database';
import { getLocalCardImageUrl, handleCardImageError } from '@/lib/card-images';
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
} from 'lucide-react';

interface CardDetailsModalProps {
  card: CardWithCollection | null;
  isAdmin: boolean;
  onClose: () => void;
  onEditCollection?: (card: CardWithCollection) => void;
  onAddManualSaleForCard?: (card: CardWithCollection) => void;
  onHistoryChanged?: (cardId: string) => Promise<void>;
}

interface ChartPoint {
  index: number;
  id: string;
  dateLabel: string;
  fullDate: string;
  salePrice: number;
  rollingAverage: number;
  saleType: PriceHistoryItem['sale_type'];
  title: string;
  condition: string | null;
  lotTotalPrice: number | null;
  isToday?: boolean;
}

export default function CardDetailsModal({
  card,
  isAdmin,
  onClose,
  onEditCollection,
  onAddManualSaleForCard,
  onHistoryChanged,
}: CardDetailsModalProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { targetRef: tiltRef, handlers: tiltHandlers } = useCardTilt<HTMLDivElement>({
    touchMode: 'immediate',
  });

  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [card, onClose]);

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

  const chartData: ChartPoint[] = useMemo(() => {
    const points: ChartPoint[] = sortedHistory.map((item, idx) => {
      // Moyenne glissante sur les 5 dernières ventes jusqu'à cet index
      const windowItems = sortedHistory.slice(Math.max(0, idx - 4), idx + 1);
      const avg =
        windowItems.reduce((sum, w) => sum + Number(w.price), 0) / windowItems.length;

      const dateObj = new Date(item.sale_date);
      const dateLabel = isNaN(dateObj.getTime())
        ? item.sale_date
        : dateObj.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
      const fullDate = isNaN(dateObj.getTime())
        ? item.sale_date
        : dateObj.toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          });

      return {
        index: idx + 1,
        id: item.id,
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

    if (points.length > 0) {
      const lastPoint = points[points.length - 1];
      const now = new Date();
      const todayFullDate = `Aujourd'hui (${now.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })})`;

      points.push({
        index: points.length + 1,
        id: 'today-projection',
        dateLabel: "Aujourd'hui",
        fullDate: todayFullDate,
        salePrice: lastPoint.salePrice,
        rollingAverage: lastPoint.rollingAverage,
        saleType: lastPoint.saleType,
        title: 'Prolongation de la cote actuelle jusqu’à aujourd’hui',
        condition: null,
        lotTotalPrice: null,
        isToday: true,
      });
    }

    return points;
  }, [sortedHistory]);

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

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-background/70 backdrop-blur-md overflow-y-auto overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="modal-panel-enter glass-panel relative w-full max-w-4xl rounded-3xl border border-border/60 my-auto max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* En-tête de la modale */}
        <div className="flex items-start justify-between gap-3 sm:gap-4 p-3.5 sm:p-7 border-b border-border/50 bg-surface/40">
          <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
            <div
              {...tiltHandlers}
              className="card-no-callout relative shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
              title="Inclinez la carte au survol ou au doigt"
            >
              <div ref={tiltRef} data-touch-tilt="true" className="card-tilt w-16 sm:w-24">
                <div className="card-scan-float rounded-[4.5%/3.2%] w-full">
                  <div className="card-holo w-full">
                    <img
                      src={getLocalCardImageUrl(card.id, card.card_number) ?? card.image_url}
                      alt={card.name}
                      loading="lazy"
                      draggable={false}
                      onError={(e) => handleCardImageError(e.currentTarget, card)}
                      className="block w-full aspect-[2.5/3.5] object-cover rounded-[4.5%/3.2%]"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="space-y-1 sm:space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {card.category === 'PRIME' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-prime/15 text-prime border border-prime/30">
                    <Sparkles className="w-3 h-3" />
                    PRIME
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-legend/15 text-legend border border-legend/30">
                    LÉGENDE
                  </span>
                )}

                {card.legend_half === 'HAUT' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/30">
                    <ArrowUp className="w-3 h-3" />
                    HAUT
                  </span>
                )}

                {card.legend_half === 'BAS' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent-secondary/15 text-accent-secondary border border-accent-secondary/30">
                    <ArrowDown className="w-3 h-3" />
                    BAS
                  </span>
                )}

                <span className="text-xs font-mono font-semibold text-foreground bg-foreground/10 px-2 py-0.5 rounded-md">
                  {card.set_name} • {card.card_number}
                </span>

                {isOwned && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/15 text-accent border border-accent/30">
                    <CheckCircle2 className="w-3 h-3" />
                    Possédée
                  </span>
                )}
              </div>

              <h2 className="text-lg sm:text-2xl font-extrabold text-foreground leading-tight">
                {card.name}
              </h2>

              <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-0.5 sm:pt-1">
                <div>
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-wider text-muted block">
                    Cote actuelle (Moy. 5 ventes)
                  </span>
                  <span className="text-lg sm:text-xl font-black font-mono tabular-nums text-accent">
                    {currentPrice.toFixed(2)} €
                  </span>
                </div>

                <div className="h-7 w-px bg-border/60 hidden sm:block" />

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
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {marketEvolutionEuro >= 0
                      ? `+${marketEvolutionEuro.toFixed(2)} € (+${marketEvolutionPct}%)`
                      : `${marketEvolutionEuro.toFixed(2)} € (${marketEvolutionPct}%)`}
                  </span>
                </div>

                {isOwned && (purchasePrice !== null || purchaseCondition || formattedPurchaseDate) && (
                  <>
                    <div className="h-7 w-px bg-border/60 hidden sm:block" />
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
                            <Calendar className="w-3 h-3 shrink-0" />
                            {formattedPurchaseDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-2xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="p-3.5 sm:p-7 overflow-y-auto overflow-x-hidden overscroll-contain space-y-5 sm:space-y-6">
          {error && (
            <div className="p-3.5 rounded-2xl bg-negative/15 border border-negative/35 text-xs text-negative">
              {error}
            </div>
          )}

          {/* Section 1 : Courbe d'évolution Recharts */}
          <div className="p-3.5 sm:p-6 rounded-3xl bg-background/40 border border-border/50 space-y-3 sm:space-y-4 overflow-x-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-accent" />
                  Courbe d&apos;évolution de la cote et des ventes ({chartData.length} point
                  {chartData.length > 1 ? 's' : ''})
                </h3>
                <p className="text-xs text-muted">
                  La courbe ambrée représente la vente enregistrée et la ligne pointillée la moyenne
                  glissante.
                </p>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2">
                  {onAddManualSaleForCard && (
                    <button
                      onClick={() => {
                        onClose();
                        onAddManualSaleForCard(card);
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-accent/15 hover:bg-accent active:scale-[0.97] text-accent hover:text-accent-foreground border border-accent/30 transition-all flex items-center gap-1.5"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Ajouter une vente
                    </button>
                  )}
                  {onEditCollection && (
                    <button
                      onClick={() => {
                        onClose();
                        onEditCollection(card);
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-foreground/10 hover:bg-foreground/15 active:scale-[0.97] text-foreground border border-border transition-all flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ma fiche
                    </button>
                  )}
                </div>
              )}
            </div>

            {chartData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-muted">
                Aucune donnée d&apos;historique disponible pour cette carte.
              </div>
            ) : (
              <div className="h-64 sm:h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorSalePrice" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent-primary)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis
                      dataKey="dateLabel"
                      stroke="var(--muted)"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="var(--muted)"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(val) => `${val}€`}
                      domain={['auto', 'auto']}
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
                        maxWidth: 'calc(100% - 16px)',
                        zIndex: 20,
                      }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const point = payload[0].payload as ChartPoint;
                        return (
                          <div
                            style={{ backgroundColor: 'var(--surface-glass)' }}
                            className="glass-tooltip dropdown-enter w-[215px] sm:w-auto sm:min-w-[260px] sm:max-w-[300px] rounded-2xl bg-background/95 backdrop-blur-2xl border border-border shadow-2xl p-2.5 sm:p-3 text-[11px] sm:text-xs space-y-2 sm:space-y-2.5 break-words"
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-border pb-1.5 sm:pb-2">
                              <span className="font-bold text-foreground min-w-0 break-words">
                                {point.fullDate}
                              </span>
                              <span
                                className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap ${
                                  point.isToday
                                    ? 'bg-average/20 text-average border-average/35'
                                    : point.saleType === 'LOT_WEIGHTED'
                                    ? 'bg-lot/20 text-lot border-lot/35'
                                    : point.saleType === 'SINGLE'
                                    ? 'bg-accent/20 text-accent border-accent/35'
                                    : 'bg-foreground/10 text-foreground border-border'
                                }`}
                              >
                                {point.isToday
                                  ? 'Aujourd’hui'
                                  : point.saleType === 'LOT_WEIGHTED'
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
                              {point.isToday ? (
                                <div className="flex items-center justify-between gap-2 sm:gap-4">
                                  <span className="text-muted flex items-center gap-1.5 min-w-0 break-words">
                                    <span className="w-2 h-2 rounded-full bg-accent inline-block shrink-0" />
                                    Dernière cote connue
                                  </span>
                                  <span className="font-extrabold font-mono tabular-nums text-accent text-right shrink-0 whitespace-nowrap">
                                    {currentPrice.toLocaleString('fr-FR', {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}
                                    &nbsp;€
                                  </span>
                                </div>
                              ) : (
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
                              )}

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
                      }}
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
                      activeDot={(props: { cx?: number; cy?: number; payload?: ChartPoint }) =>
                        props.payload?.isToday || props.cx == null || props.cy == null ? (
                          <g />
                        ) : (
                          <circle
                            cx={props.cx}
                            cy={props.cy}
                            r={5}
                            fill="var(--accent-primary)"
                          />
                        )
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="rollingAverage"
                      name="Moyenne glissante (5 ventes)"
                      stroke="var(--accent-average)"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Section 2 : Historique détaillé des ventes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <History className="w-4 h-4 text-accent" />
                Historique des ventes validées ({reversedHistory.length})
              </h3>
              <span className="text-[11px] text-muted">
                Les 5 ventes les plus récentes déterminent la cote actuelle
              </span>
            </div>

            <div className="space-y-2">
              {reversedHistory.map((item, idx) => {
                const isIncludedInMovingAvg = idx < 5;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isIncludedInMovingAvg
                        ? 'bg-foreground/5 border-border'
                        : 'bg-foreground/5 border-border opacity-75'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.sale_type === 'SINGLE' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-accent/15 text-accent border border-accent/30">
                            <Tag className="w-3 h-3" />
                            Vente unitaire
                          </span>
                        )}
                        {item.sale_type === 'LOT_WEIGHTED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-lot/15 text-lot border border-lot/30">
                            <Layers className="w-3 h-3" />
                            Lot pondéré
                            {item.lot_total_price
                              ? ` (Lot à ${Number(item.lot_total_price).toFixed(2)} €)`
                              : ''}
                          </span>
                        )}
                        {item.sale_type === 'MANUAL_INIT' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-foreground/10 text-foreground border border-border">
                            <ShieldCheck className="w-3 h-3 text-accent" />
                            Cote initiale
                          </span>
                        )}

                        {isIncludedInMovingAvg && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/20">
                            Top 5 actif
                          </span>
                        )}

                        <span className="text-xs text-muted flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(item.sale_date).toLocaleDateString('fr-FR')}
                        </span>

                        {item.condition_detected && (
                          <span className="text-xs text-foreground bg-surface px-2 py-0.5 rounded border border-border">
                            {item.condition_detected}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-foreground font-medium truncate">
                        {item.source_title || item.platform}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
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
                          className="p-2 rounded-lg bg-surface hover:bg-foreground/10 text-foreground hover:text-accent border border-border transition-colors"
                          title="Voir l'annonce source"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}

                      {isAdmin && sortedHistory.length > 1 && (
                        <button
                          onClick={() => handleDeleteSale(item)}
                          disabled={deletingId === item.id}
                          className="p-2 rounded-lg bg-surface hover:bg-negative/15 text-muted hover:text-negative border border-border hover:border-negative/40 active:scale-95 transition-all disabled:opacity-50"
                          title="Supprimer cette entrée de l'historique"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
