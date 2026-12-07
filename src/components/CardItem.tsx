'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { CardWithCollection, PriceHistoryItem } from '@/types/database';
import { useCardTilt } from '@/hooks/useCardTilt';
import { getCardImageFallbackChain } from '@/lib/card-images';
import {
  CheckCircle2,
  CircleDashed,
  Sparkles,
  BookOpen,
  Edit3,
  PlusCircle,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';

interface CardItemProps {
  card: CardWithCollection;
  priority?: boolean;
  isAdmin?: boolean;
  dimMissing?: boolean;
  onEdit?: (card: CardWithCollection) => void;
  onViewDetails?: (card: CardWithCollection) => void;
}

/**
 * Nettoie le titre pour la grille : retire toute mention entre parenthèses et « Légende ».
 */
function getGridDisplayName(name: string): string {
  const cleaned = name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*L[ée]gende\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || name;
}

/**
 * Calcule la variation entre la cote actuelle (moyenne des 5 dernières ventes)
 * et la moyenne glissante précédente (moyenne des 5 ventes précédant la dernière entrée).
 */
function computePriceTrend(history?: PriceHistoryItem[]): {
  diff: number;
  formattedDiff: string;
} | null {
  if (!history || history.length < 2) return null;

  const sorted = [...history].sort((a, b) => {
    const dateCmp = a.sale_date.localeCompare(b.sale_date);
    if (dateCmp !== 0) return dateCmp;
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  const currentWindow = sorted.slice(Math.max(0, sorted.length - 5));
  const currentAvg =
    currentWindow.reduce((sum, item) => sum + Number(item.price), 0) / currentWindow.length;

  const prevWindow = sorted.slice(Math.max(0, sorted.length - 6), sorted.length - 1);
  if (prevWindow.length === 0) return null;

  const prevAvg =
    prevWindow.reduce((sum, item) => sum + Number(item.price), 0) / prevWindow.length;

  const diff = Number((Number(currentAvg.toFixed(2)) - Number(prevAvg.toFixed(2))).toFixed(2));
  if (Math.abs(diff) < 0.01) return null;

  const sign = diff > 0 ? '+' : '';
  const formattedDiff = `${sign}${diff.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}\u00A0€`;

  return { diff, formattedDiff };
}

export default function CardItem({
  card,
  priority = false,
  isAdmin = false,
  dimMissing = false,
  onEdit,
  onViewDetails,
}: CardItemProps) {
  const isOwned = card.collection?.is_owned ?? false;
  const shouldDimMissing = dimMissing && !isOwned;
  const {
    containerRef: tiltContainerRef,
    targetRef: tiltRef,
    handlers: tiltHandlers,
  } = useCardTilt<HTMLDivElement>({ touchMode: 'press' });
  const purchasePrice = card.collection?.purchase_price ?? null;
  const salesCount = card.price_history?.length ?? 1;
  const imageSources = useMemo(() => getCardImageFallbackChain(card), [card]);
  const [sourceIndex, setSourceIndex] = useState(0);
  const currentImageSrc = imageSources[Math.min(sourceIndex, imageSources.length - 1)];

  const handleImageError = () => {
    setSourceIndex((prev) => (prev + 1 < imageSources.length ? prev + 1 : prev));
  };

  const priceDiff =
    isOwned && purchasePrice !== null
      ? Number((card.current_market_price - purchasePrice).toFixed(2))
      : null;

  const priceTrend = useMemo(() => computePriceTrend(card.price_history), [card.price_history]);

  const isLegendWithHalf =
    card.category === 'LEGENDE' && (card.legend_half === 'HAUT' || card.legend_half === 'BAS');
  const gridDisplayName = getGridDisplayName(card.name);

  return (
    <article className="card-grid-item group relative isolate flex flex-col min-w-0">
      {/* Scan flottant librement au-dessus du fond "poussière d'étoiles" */}
      <div
        ref={tiltContainerRef}
        onClick={() => onViewDetails?.(card)}
        {...tiltHandlers}
        className="card-no-callout touch-pan-y relative flex items-center justify-center p-0.5 sm:p-1.5 cursor-pointer select-none"
        title={`${card.name} (${card.card_number}) — Voir la courbe de cote et les ${salesCount} vente(s)`}
      >
        <div ref={tiltRef} className="card-tilt w-full">
          <div className="card-scan-float rounded-[4.5%/3.2%] w-full">
            <div className="card-holo relative w-full aspect-[2.5/3.5]">
              <Image
                src={currentImageSrc}
                alt={`${card.name} ${card.card_number}`}
                fill
                quality={85}
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 320px"
                preload={priority}
                fetchPriority={priority ? 'high' : undefined}
                draggable={false}
                data-missing={shouldDimMissing ? 'true' : undefined}
                onError={handleImageError}
                className={`object-cover rounded-[4.5%/3.2%] transition-[opacity,filter] duration-300 ${
                  shouldDimMissing
                    ? 'opacity-55 grayscale-[75%] brightness-75 group-hover:opacity-100 group-hover:grayscale-0 group-hover:brightness-100'
                    : 'opacity-100 grayscale-0 brightness-100'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer mobile compact (< sm) calibré pour 3 colonnes (~110 px de large) */}
      <div className="sm:hidden pt-1.5 px-0.5 flex flex-col gap-0.5 min-w-0">
        {/* Ligne 1 : Nom de la carte + icônes catégorie/orientation unifiées avec le Desktop */}
        <h3
          onClick={() => onViewDetails?.(card)}
          className="text-[11px] font-medium text-foreground group-hover:text-accent transition-colors cursor-pointer flex items-center gap-1 min-w-0"
        >
          <span className="truncate" aria-hidden={isLegendWithHalf ? true : undefined}>
            {gridDisplayName}
          </span>
          {card.category === 'PRIME' ? (
            <span className="inline-flex items-center text-prime shrink-0" aria-hidden="true">
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-0.5 text-legend shrink-0" aria-hidden="true">
                <BookOpen className="w-2.5 h-2.5 text-legend shrink-0" />
                {card.legend_half === 'HAUT' ? (
                  <span className="text-[10px] font-bold leading-none text-accent-tertiary">
                    ↑
                  </span>
                ) : card.legend_half === 'BAS' ? (
                  <span className="text-[10px] font-bold leading-none text-accent-secondary">
                    ↓
                  </span>
                ) : null}
              </span>
              {isLegendWithHalf && <span className="sr-only">{card.name}</span>}
            </>
          )}
        </h3>

        {/* Ligne 2 : Prix à gauche + bouton rapide Admin discret (+ / ✓) ou indicateur lecture seule Possédée à droite */}
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span className="text-[11px] font-semibold font-mono tabular-nums text-foreground whitespace-nowrap">
            {Number(card.current_market_price).toFixed(2)}&nbsp;€
          </span>

          {isAdmin && onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(card)}
              aria-label={
                isOwned
                  ? `Modifier la fiche collection de ${card.name}`
                  : `Ajouter ${card.name} à ma collection`
              }
              className={`inline-flex items-center justify-center w-5 h-5 p-0.5 rounded-md border active:scale-95 transition-all shrink-0 ${
                isOwned
                  ? 'bg-accent/15 text-accent border-accent/35 hover:bg-accent hover:text-accent-foreground'
                  : 'bg-foreground/5 text-muted border-border/70 hover:text-accent hover:border-accent/40'
              }`}
            >
              {isOwned ? (
                <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
              ) : (
                <PlusCircle className="w-2.5 h-2.5" aria-hidden="true" />
              )}
            </button>
          ) : isOwned ? (
            <span className="inline-flex items-center justify-center text-accent shrink-0">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              <span className="sr-only">Carte possédée</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Footer Desktop (sm: et plus) inchangé : Nom, Cote + Tendance, Badge Catégorie & Actions */}
      <div className="hidden sm:flex pt-2 px-1 flex-col gap-1 min-w-0">
        {/* Ligne 1 : Nom du Pokémon (truncate) + Cote & Flèche de tendance (shrink-0 whitespace-nowrap) */}
        <div className="flex items-baseline justify-between gap-2 min-w-0">
          <h3
            onClick={() => onViewDetails?.(card)}
            className="font-bold text-sm text-foreground group-hover:text-accent transition-colors truncate min-w-0 flex-1 cursor-pointer"
          >
            {gridDisplayName}
          </h3>
          <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
            <span className="font-mono tabular-nums text-sm font-extrabold text-foreground whitespace-nowrap">
              {Number(card.current_market_price).toFixed(2)}&nbsp;€
            </span>
            {priceTrend && (
              <span
                className={`inline-flex items-center shrink-0 ${
                  priceTrend.diff > 0 ? 'text-accent' : 'text-negative'
                }`}
              >
                {priceTrend.diff > 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="sr-only">
                  Tendance de la cote : {priceTrend.formattedDiff}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Ligne 2 : Badge discret de catégorie + Numéro/Extension + Actions compactes */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            {card.category === 'PRIME' ? (
              <span
                className="hidden sm:inline-flex items-center text-prime shrink-0"
                title="Prime"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Prime</span>
              </span>
            ) : (
              <span
                className="hidden sm:inline-flex items-center gap-1 text-legend shrink-0"
                title="Légende"
              >
                <BookOpen className="w-3.5 h-3.5 text-legend shrink-0" aria-hidden="true" />
                {card.legend_half === 'HAUT' ? (
                  <span
                    aria-hidden="true"
                    className="text-[11px] font-bold leading-none text-accent-tertiary"
                  >
                    ↑
                  </span>
                ) : card.legend_half === 'BAS' ? (
                  <span
                    aria-hidden="true"
                    className="text-[11px] font-bold leading-none text-accent-secondary"
                  >
                    ↓
                  </span>
                ) : null}
                <span className="sr-only">
                  Légende{card.legend_half === 'HAUT' ? ' (Haut)' : card.legend_half === 'BAS' ? ' (Bas)' : ''}
                </span>
              </span>
            )}

            <span className="font-mono text-[11px] font-semibold text-foreground/80 whitespace-nowrap">
              {card.card_number}
            </span>
          </div>

          {/* Actions compactes à droite : Historique/Graphique + Statut Possédé / Édition Admin */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && onEdit ? (
              <button
                type="button"
                onClick={() => onEdit(card)}
                aria-label={
                  isOwned
                    ? `Modifier la fiche collection de ${card.name}`
                    : `Ajouter ${card.name} à ma collection`
                }
                className={`inline-flex items-center justify-center gap-1 min-w-6 min-h-6 px-1.5 py-1 rounded-lg text-[10px] font-bold border active:scale-95 transition-all shrink-0 ${
                  isOwned
                    ? 'bg-accent/15 text-accent border-accent/35 hover:bg-accent hover:text-accent-foreground'
                    : 'bg-foreground/5 text-muted border-border/70 hover:text-accent hover:border-accent/40'
                }`}
              >
                {isOwned ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <Edit3 className="w-2.5 h-2.5" aria-hidden="true" />
                  </>
                ) : (
                  <PlusCircle className="w-3 h-3" aria-hidden="true" />
                )}
              </button>
            ) : isOwned ? (
              <span className="inline-flex items-center justify-center p-1 rounded-full text-accent shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sr-only">Carte possédée</span>
              </span>
            ) : (
              <span className="inline-flex items-center justify-center p-1 rounded-full text-muted/50 shrink-0">
                <CircleDashed className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sr-only">Carte manquante</span>
              </span>
            )}
          </div>
        </div>

        {/* Ligne 3 discrète (si carte possédée, Public & Admin) : Prix d'achat & PNL avec whitespace-nowrap */}
        {isOwned && (
          <div className="pt-1 mt-0.5 border-t border-border/40 flex items-center justify-between gap-1.5 text-[10.5px] xl:text-[11px] font-mono tabular-nums text-muted min-w-0">
            <span className="truncate min-w-0 whitespace-nowrap">
              Achat :{' '}
              <strong className="text-foreground/80 whitespace-nowrap">
                {purchasePrice !== null ? `${Number(purchasePrice).toFixed(2)}\u00A0€` : '—'}
              </strong>
            </span>
            {priceDiff !== null && (
              <span
                className={`font-bold shrink-0 whitespace-nowrap ${
                  priceDiff >= 0 ? 'text-accent' : 'text-negative'
                }`}
              >
                {priceDiff >= 0
                  ? `+${priceDiff.toFixed(2)}\u00A0€`
                  : `${priceDiff.toFixed(2)}\u00A0€`}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
