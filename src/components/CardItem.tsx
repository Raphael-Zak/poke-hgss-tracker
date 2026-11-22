'use client';

import { useMemo } from 'react';
import { CardWithCollection, PriceHistoryItem } from '@/types/database';
import { useCardTilt } from '@/hooks/useCardTilt';
import {
  CheckCircle2,
  CircleDashed,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Edit3,
  PlusCircle,
  LineChart,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';

interface CardItemProps {
  card: CardWithCollection;
  isAdmin?: boolean;
  onEdit?: (card: CardWithCollection) => void;
  onViewDetails?: (card: CardWithCollection) => void;
}

// Scans français locaux prioritaires (0 requête CDN, disponibles hors-ligne)
const LOCAL_CARD_IMAGES: Record<string, string> = {
  'hsp-hgss07': '/cards/hgssp-hgss07.png',
  'hsp-hgss08': '/cards/hgssp-hgss08.png',
  'hsp-hgss09': '/cards/hgssp-hgss09.png',
};

const LOCAL_CARD_IMAGES_BY_NUMBER: Record<string, string> = {
  hgss07: '/cards/hgssp-hgss07.png',
  hgss08: '/cards/hgssp-hgss08.png',
  hgss09: '/cards/hgssp-hgss09.png',
};

// URL haute résolution de secours si un scan FR/EN n'est pas encore sur TCGdex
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
  isAdmin = false,
  onEdit,
  onViewDetails,
}: CardItemProps) {
  const isOwned = card.collection?.is_owned ?? false;
  const { targetRef: tiltRef, handlers: tiltHandlers } = useCardTilt<HTMLDivElement>();
  const purchasePrice = card.collection?.purchase_price ?? null;
  const salesCount = card.price_history?.length ?? 1;
  const localImageUrl =
    LOCAL_CARD_IMAGES[card.id.toLowerCase()] ??
    (card.card_number ? LOCAL_CARD_IMAGES_BY_NUMBER[card.card_number.toLowerCase()] : undefined);
  const primaryImageUrl = localImageUrl ?? card.image_url;

  const priceDiff =
    isOwned && purchasePrice !== null
      ? Number((card.current_market_price - purchasePrice).toFixed(2))
      : null;

  const priceTrend = useMemo(() => computePriceTrend(card.price_history), [card.price_history]);

  return (
    <article className="group relative flex flex-col min-w-0">
      {/* Scan flottant librement au-dessus du fond "poussière d'étoiles" */}
      <div
        onClick={() => onViewDetails?.(card)}
        {...tiltHandlers}
        className="relative flex items-center justify-center p-1.5 cursor-pointer select-none"
        title={`${card.name} (${card.card_number}) — Voir la courbe de cote et les ${salesCount} vente(s)`}
      >
        <div ref={tiltRef} className="card-tilt w-full">
          <div className="card-scan-float rounded-[4.5%/3.2%] w-full">
            <div className="card-holo w-full">
              <img
                src={primaryImageUrl}
                alt={`${card.name} ${card.card_number}`}
                loading="lazy"
                onError={(e) => {
                  const img = e.currentTarget;
                  const step = img.dataset.fallbackStep ?? '0';
                  const enUrl = card.image_url.includes('/fr/')
                    ? card.image_url.replace('/fr/', '/en/')
                    : null;
                  const pokeTcgUrl = getFallbackImageUrl(card.id);

                  if (step === '0') {
                    if (localImageUrl && img.getAttribute('src') === localImageUrl) {
                      img.dataset.fallbackStep = '1';
                      img.src = card.image_url;
                      return;
                    }
                    if (enUrl && img.src !== enUrl) {
                      img.dataset.fallbackStep = '2';
                      img.src = enUrl;
                      return;
                    }
                    img.dataset.fallbackStep = '3';
                    if (img.src !== pokeTcgUrl) {
                      img.src = pokeTcgUrl;
                    }
                  } else if (step === '1') {
                    if (enUrl && img.src !== enUrl) {
                      img.dataset.fallbackStep = '2';
                      img.src = enUrl;
                      return;
                    }
                    img.dataset.fallbackStep = '3';
                    if (img.src !== pokeTcgUrl) {
                      img.src = pokeTcgUrl;
                    }
                  } else if (step === '2') {
                    img.dataset.fallbackStep = '3';
                    if (img.src !== pokeTcgUrl) {
                      img.src = pokeTcgUrl;
                    }
                  }
                }}
                className={`block w-full aspect-[2.5/3.5] object-cover rounded-[4.5%/3.2%] transition-[opacity,filter] duration-300 ${
                  isAdmin && !isOwned
                    ? 'opacity-80 saturate-[0.80] group-hover:opacity-100 group-hover:saturate-100'
                    : 'opacity-100 saturate-100'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer ultra-épuré blindé contre les débordements : Nom, Cote + Tendance, Badge Catégorie & Actions */}
      <div className="pt-2 px-1 flex flex-col gap-1 min-w-0">
        {/* Ligne 1 : Nom du Pokémon (truncate) + Cote & Flèche de tendance (shrink-0 whitespace-nowrap) */}
        <div className="flex items-baseline justify-between gap-2 min-w-0">
          <h3
            onClick={() => onViewDetails?.(card)}
            className="font-bold text-xs sm:text-sm text-foreground group-hover:text-accent transition-colors truncate min-w-0 flex-1 cursor-pointer"
            title={card.name}
          >
            {card.name}
          </h3>
          <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
            <span className="font-mono tabular-nums text-xs sm:text-sm font-extrabold text-accent whitespace-nowrap">
              {Number(card.current_market_price).toFixed(2)}&nbsp;€
            </span>
            {priceTrend && (
              <span
                title={priceTrend.formattedDiff}
                aria-label={`Tendance de la cote : ${priceTrend.formattedDiff}`}
                className={`inline-flex items-center shrink-0 ${
                  priceTrend.diff > 0 ? 'text-accent' : 'text-negative'
                }`}
              >
                {priceTrend.diff > 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
              </span>
            )}
          </div>
        </div>

        {/* Ligne 2 : Badge discret de catégorie + Numéro/Extension + Actions compactes */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            {card.category === 'PRIME' ? (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-prime/15 text-prime border border-prime/25 shrink-0 whitespace-nowrap">
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                Prime
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-legend/15 text-legend border border-legend/25 shrink-0 whitespace-nowrap">
                {card.legend_half === 'HAUT' ? (
                  <>
                    Légende
                    <ArrowUp className="w-2.5 h-2.5 text-accent-tertiary shrink-0" />
                  </>
                ) : card.legend_half === 'BAS' ? (
                  <>
                    Légende
                    <ArrowDown className="w-2.5 h-2.5 text-accent-secondary shrink-0" />
                  </>
                ) : (
                  'Légende'
                )}
              </span>
            )}

            <span
              className="text-[11px] text-muted truncate min-w-0"
              title={`${card.set_name} • ${card.card_number}`}
            >
              <span className="font-mono font-semibold text-foreground/80 whitespace-nowrap">
                {card.card_number}
              </span>{' '}
              <span className="hidden sm:inline">• {card.set_name}</span>
            </span>
          </div>

          {/* Actions compactes à droite : Historique/Graphique + Statut Possédé / Édition Admin */}
          <div className="flex items-center gap-1 shrink-0">
            {onViewDetails && (
              <button
                type="button"
                onClick={() => onViewDetails(card)}
                title={`Cote & Historique (${salesCount} vente${salesCount > 1 ? 's' : ''})`}
                aria-label={`Voir la cote et l'historique de ${card.name}`}
                className="p-1 rounded-lg text-muted hover:text-accent hover:bg-foreground/10 active:scale-95 transition-all shrink-0"
              >
                <LineChart className="w-3.5 h-3.5" />
              </button>
            )}

            {isAdmin &&
              (onEdit ? (
                <button
                  type="button"
                  onClick={() => onEdit(card)}
                  title={
                    isOwned
                      ? 'Possédée — Modifier ma fiche collection'
                      : 'Manquante — Ajouter à ma collection'
                  }
                  aria-label={
                    isOwned
                      ? `Modifier la fiche collection de ${card.name}`
                      : `Ajouter ${card.name} à ma collection`
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[10px] font-bold border active:scale-95 transition-all shrink-0 ${
                    isOwned
                      ? 'bg-accent/15 text-accent border-accent/35 hover:bg-accent hover:text-accent-foreground'
                      : 'bg-foreground/5 text-muted border-border/70 hover:text-accent hover:border-accent/40'
                  }`}
                >
                  {isOwned ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      <Edit3 className="w-2.5 h-2.5" />
                    </>
                  ) : (
                    <PlusCircle className="w-3 h-3" />
                  )}
                </button>
              ) : isOwned ? (
                <span
                  title="Carte possédée"
                  aria-label="Carte possédée"
                  className="inline-flex items-center justify-center p-1 rounded-full text-accent shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
              ) : (
                <span
                  title="Carte manquante"
                  aria-label="Carte manquante"
                  className="inline-flex items-center justify-center p-1 rounded-full text-muted/50 shrink-0"
                >
                  <CircleDashed className="w-3.5 h-3.5" />
                </span>
              ))}
          </div>
        </div>

        {/* Ligne 3 discrète (Admin uniquement si carte possédée) : Prix d'achat & PNL avec whitespace-nowrap */}
        {isOwned && isAdmin && (
          <div className="pt-1 mt-0.5 border-t border-border/40 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-muted min-w-0">
            <span className="truncate min-w-0">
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
