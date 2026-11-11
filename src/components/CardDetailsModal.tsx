'use client';

import { useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CardWithCollection, PriceHistoryItem } from '@/types/database';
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
} from 'lucide-react';

interface CardDetailsModalProps {
  card: CardWithCollection | null;
  isAdmin: boolean;
  onClose: () => void;
  onEditCollection?: (card: CardWithCollection) => void;
  onAddManualSaleForCard?: (card: CardWithCollection) => void;
  onHistoryChanged?: (cardId: string) => Promise<void>;
}

function getFallbackImageUrl(cardId: string): string {
  if (cardId === 'cel30c-94') return 'https://images.pokemontcg.io/hgss4/94_hires.png';
  if (cardId === 'cel30c-99') return 'https://images.pokemontcg.io/hgss4/99_hires.png';
  if (cardId === 'cel30c-100') return 'https://images.pokemontcg.io/hgss4/100_hires.png';
  const [setPart, numPart] = cardId.split('-');
  const formattedNum =
    numPart.toUpperCase().startsWith('HGSS') || numPart.toUpperCase().startsWith('SWSH')
      ? numPart.toUpperCase()
      : numPart;
  return `https://images.pokemontcg.io/${setPart}/${formattedNum}_hires.png`;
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

  const sortedHistory = useMemo(() => {
    if (!card?.price_history) return [];
    return [...card.price_history].sort((a, b) => {
      const dateCmp = a.sale_date.localeCompare(b.sale_date);
      if (dateCmp !== 0) return dateCmp;
      return (a.created_at || '').localeCompare(b.created_at || '');
    });
  }, [card]);

  const chartData: ChartPoint[] = useMemo(() => {
    return sortedHistory.map((item, idx) => {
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
    isAdmin && isOwned && card.collection?.purchase_price != null
      ? Number(card.collection.purchase_price)
      : null;

  const handleDeleteSale = async (sale: PriceHistoryItem) => {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
        {/* En-tête de la modale */}
        <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-slate-800 bg-slate-900/95">
          <div className="flex items-center gap-4">
            <img
              src={card.image_url}
              alt={card.name}
              loading="lazy"
              onError={(e) => {
                const fallback = getFallbackImageUrl(card.id);
                if (e.currentTarget.src !== fallback) {
                  e.currentTarget.src = fallback;
                }
              }}
              className="w-16 h-24 sm:w-20 sm:h-28 object-contain rounded-xl bg-slate-950 p-1.5 border border-slate-800 shrink-0"
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {card.category === 'PRIME' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    <Sparkles className="w-3 h-3" />
                    PRIME
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    LÉGENDE
                  </span>
                )}

                {card.legend_half === 'HAUT' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    <ArrowUp className="w-3 h-3" />
                    HAUT
                  </span>
                )}

                {card.legend_half === 'BAS' && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    <ArrowDown className="w-3 h-3" />
                    BAS
                  </span>
                )}

                <span className="text-xs font-mono font-semibold text-slate-300 bg-slate-800 px-2 py-0.5 rounded">
                  {card.set_name} • {card.card_number}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold text-white">{card.name}</h2>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                    Cote actuelle (Moy. 5 ventes)
                  </span>
                  <span className="text-xl font-black text-amber-400">
                    {currentPrice.toFixed(2)} €
                  </span>
                </div>

                <div className="h-7 w-px bg-slate-800 hidden sm:block" />

                <div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                    Évolution vs Cote initiale ({initialPrice.toFixed(2)} €)
                  </span>
                  <span
                    className={`text-sm font-bold inline-flex items-center gap-1 ${
                      marketEvolutionEuro >= 0 ? 'text-emerald-400' : 'text-rose-400'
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

                {purchasePrice !== null && (
                  <>
                    <div className="h-7 w-px bg-slate-800 hidden sm:block" />
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-emerald-400/80 block">
                        Mon prix d&apos;achat (Admin)
                      </span>
                      <span className="text-sm font-bold text-white">
                        {purchasePrice.toFixed(2)} €{' '}
                        <span
                          className={
                            currentPrice - purchasePrice >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          ({currentPrice - purchasePrice >= 0 ? '+' : ''}
                          {(currentPrice - purchasePrice).toFixed(2)} €)
                        </span>
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Section 1 : Courbe d'évolution Recharts */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-slate-800/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-400" />
                  Courbe d&apos;évolution de la cote et des ventes ({chartData.length} point
                  {chartData.length > 1 ? 's' : ''})
                </h3>
                <p className="text-xs text-slate-400">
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
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 transition-all flex items-center gap-1.5"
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
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ma fiche
                    </button>
                  )}
                </div>
              )}
            </div>

            {chartData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-500">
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
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="dateLabel"
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(val) => `${val}€`}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const point = payload[0].payload as ChartPoint;
                        return (
                          <div className="rounded-xl bg-slate-900 border border-slate-700 p-3 shadow-xl text-xs space-y-1.5 max-w-xs">
                            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1">
                              <span className="font-bold text-slate-200">{point.fullDate}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  point.saleType === 'LOT_WEIGHTED'
                                    ? 'bg-purple-500/20 text-purple-300'
                                    : point.saleType === 'SINGLE'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {point.saleType === 'LOT_WEIGHTED'
                                  ? 'Lot pondéré'
                                  : point.saleType === 'SINGLE'
                                  ? 'Vente unitaire'
                                  : 'Cote initiale'}
                              </span>
                            </div>
                            <p className="text-slate-300 font-medium line-clamp-2">{point.title}</p>
                            <div className="pt-1 space-y-0.5">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">Prix retenu :</span>
                                <span className="font-extrabold text-amber-400">
                                  {point.salePrice.toFixed(2)} €
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">Moyenne glissante :</span>
                                <span className="font-bold text-sky-400">
                                  {point.rollingAverage.toFixed(2)} €
                                </span>
                              </div>
                              {point.lotTotalPrice !== null && (
                                <div className="flex items-center justify-between text-[11px] text-purple-300">
                                  <span>Prix total du lot :</span>
                                  <span>{point.lotTotalPrice.toFixed(2)} €</span>
                                </div>
                              )}
                              {point.condition && (
                                <div className="flex items-center justify-between text-[11px] text-slate-400">
                                  <span>État :</span>
                                  <span className="text-slate-200">{point.condition}</span>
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
                        stroke="#10b981"
                        strokeDasharray="4 4"
                        label={{
                          value: `Mon achat (${purchasePrice.toFixed(2)}€)`,
                          position: 'insideTopRight',
                          fill: '#10b981',
                          fontSize: 11,
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="salePrice"
                      name="Prix de vente"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorSalePrice)"
                      activeDot={{ r: 5, strokeWidth: 0, fill: '#fbbf24' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="rollingAverage"
                      name="Moyenne glissante (5 ventes)"
                      stroke="#38bdf8"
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
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-amber-400" />
                Historique des ventes validées ({reversedHistory.length})
              </h3>
              <span className="text-[11px] text-slate-400">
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
                        ? 'bg-slate-950/90 border-slate-800'
                        : 'bg-slate-950/40 border-slate-800/50 opacity-75'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.sale_type === 'SINGLE' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            <Tag className="w-3 h-3" />
                            Vente unitaire
                          </span>
                        )}
                        {item.sale_type === 'LOT_WEIGHTED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            <Layers className="w-3 h-3" />
                            Lot pondéré
                            {item.lot_total_price
                              ? ` (Lot à ${Number(item.lot_total_price).toFixed(2)} €)`
                              : ''}
                          </span>
                        )}
                        {item.sale_type === 'MANUAL_INIT' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                            <ShieldCheck className="w-3 h-3 text-amber-400" />
                            Cote initiale
                          </span>
                        )}

                        {isIncludedInMovingAvg && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            Top 5 actif
                          </span>
                        )}

                        <span className="text-xs text-slate-400 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(item.sale_date).toLocaleDateString('fr-FR')}
                        </span>

                        {item.condition_detected && (
                          <span className="text-xs text-slate-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                            {item.condition_detected}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-200 font-medium truncate">
                        {item.source_title || item.platform}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-right">
                        <span className="text-base font-extrabold text-amber-400">
                          {Number(item.price).toFixed(2)} €
                        </span>
                        <span className="block text-[10px] text-slate-500">{item.platform}</span>
                      </div>

                      {item.source_url && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-400 border border-slate-800 transition-colors"
                          title="Voir l'annonce source"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}

                      {isAdmin && sortedHistory.length > 1 && (
                        <button
                          onClick={() => handleDeleteSale(item)}
                          disabled={deletingId === item.id}
                          className="p-2 rounded-lg bg-slate-900 hover:bg-rose-950/80 text-slate-400 hover:text-rose-300 border border-slate-800 hover:border-rose-500/40 transition-colors disabled:opacity-50"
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
