'use client';

import { CardWithCollection } from '@/types/database';
import { useCardTilt } from '@/hooks/useCardTilt';
import {
  CheckCircle2,
  CircleDashed,
  ArrowUp,
  ArrowDown,
  Sparkles,
  TrendingUp,
  Edit3,
  PlusCircle,
  LineChart,
} from 'lucide-react';

interface CardItemProps {
  card: CardWithCollection;
  isAdmin?: boolean;
  onEdit?: (card: CardWithCollection) => void;
  onViewDetails?: (card: CardWithCollection) => void;
}

// URL haute résolution de secours si un scan FR n'est pas encore sur TCGdex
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

  const priceDiff =
    isOwned && purchasePrice !== null
      ? Number((card.current_market_price - purchasePrice).toFixed(2))
      : null;

  return (
    <div
      className={`group relative h-full flex flex-col justify-between rounded-2xl border transition-all duration-300 overflow-hidden ${
        isOwned
          ? 'bg-surface backdrop-blur-md border-accent/50 shadow-lg shadow-accent/10 hover:border-accent'
          : 'bg-surface/60 backdrop-blur-md border-border hover:border-accent/50 hover:bg-surface'
      }`}
    >
      {/* Zone 1 (Top) : Badges + Image + Titre + Cote */}
      <div>
        {/* En-tête de la carte : Catégorie + Moitié Haut/Bas + Statut Collection */}
        <div className="h-10 flex flex-nowrap items-center justify-between gap-2 px-3.5 pt-2 pb-1">
          <div className="flex flex-nowrap items-center gap-1.5 min-w-0">
            {card.category === 'PRIME' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-prime/15 text-prime border border-prime/30 shrink-0">
                <Sparkles className="w-3 h-3" />
                PRIME
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-legend/15 text-legend border border-legend/30 shrink-0">
                LÉGENDE
              </span>
            )}

            {card.legend_half === 'HAUT' && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/30 shrink-0">
                <ArrowUp className="w-3 h-3" />
                HAUT
              </span>
            )}

            {card.legend_half === 'BAS' && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent-secondary/15 text-accent-secondary border border-accent-secondary/30 shrink-0">
                <ArrowDown className="w-3 h-3" />
                BAS
              </span>
            )}
          </div>

          {isOwned ? (
            <span
              title="Possédée"
              aria-label="Possédée"
              className="inline-flex items-center justify-center p-1 rounded-full bg-accent/20 text-accent border border-accent/40 shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span
              title="Manquante"
              aria-label="Manquante"
              className="inline-flex items-center justify-center p-1 rounded-full bg-foreground/10 text-muted border border-border shrink-0"
            >
              <CircleDashed className="w-3.5 h-3.5" />
            </span>
          )}
        </div>

        {/* Visuel de la carte */}
        <div
          onClick={() => onViewDetails?.(card)}
          {...tiltHandlers}
          className="relative flex items-center justify-center p-4 bg-gradient-to-b from-foreground/5 to-foreground/10 cursor-pointer"
          title="Voir le graphique d'évolution et l'historique des ventes"
        >
          <div ref={tiltRef} className="card-tilt card-holo w-full max-w-[210px]">
            <img
              src={card.image_url}
              alt={`${card.name} ${card.card_number}`}
              loading="lazy"
              onError={(e) => {
                const fallback = getFallbackImageUrl(card.id);
                if (e.currentTarget.src !== fallback) {
                  e.currentTarget.src = fallback;
                }
              }}
              className={`w-full aspect-[2.5/3.5] object-contain rounded-lg ${
                !isOwned
                  ? 'opacity-80 group-hover:opacity-100'
                  : 'drop-shadow-[0_0_12px_var(--glow-1)]'
              }`}
            />
          </div>
        </div>

        {/* Titre, Set & Cote actuelle */}
        <div className="px-4 pt-3 border-t border-border">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-bold text-base text-foreground group-hover:text-accent transition-colors truncate">
                {card.name}
              </h3>
            </div>
            <p className="text-xs text-muted mt-0.5 flex items-center justify-between gap-2">
              <span className="truncate">{card.set_name}</span>
              <span className="font-mono font-semibold text-foreground bg-foreground/10 px-1.5 py-0.5 rounded shrink-0">
                {card.card_number}
              </span>
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-border">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-accent" />
                Cote actuelle (FR)
              </span>
              <span className="text-base font-extrabold text-accent">
                {Number(card.current_market_price).toFixed(2)} €
              </span>
            </div>

            {/* Zone 2 (Middle) : Ligne discrète Achat + PNL */}
            {isOwned && isAdmin && (
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted">
                <span>
                  Achat :{' '}
                  <span className="font-mono font-semibold text-foreground/85">
                    {purchasePrice !== null ? `${Number(purchasePrice).toFixed(2)} €` : 'Non renseigné'}
                  </span>
                </span>
                {priceDiff !== null && (
                  <span
                    className={`font-mono font-bold ${
                      priceDiff >= 0 ? 'text-accent' : 'text-negative'
                    }`}
                  >
                    ({priceDiff >= 0 ? `+${priceDiff.toFixed(2)} €` : `${priceDiff.toFixed(2)} €`})
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Zone 3 (Bottom) : Boutons d'action collés en bas */}
      <div className="mt-auto px-4 pt-3 pb-4 space-y-1.5">
        {onViewDetails && (
          <button
            onClick={() => onViewDetails(card)}
            className="w-full py-2 px-3 rounded-xl text-xs font-semibold bg-foreground/10 hover:bg-foreground/15 cursor-pointer active:scale-[0.98] text-foreground hover:text-accent border border-border hover:border-accent/30 transition-all flex items-center justify-center gap-1.5"
          >
            <LineChart className="w-3.5 h-3.5 text-accent" />
            Cote & Historique ({salesCount})
          </button>
        )}

        {isAdmin && onEdit && (
          <button
            onClick={() => onEdit(card)}
            className={`w-full py-2 px-3 rounded-xl text-xs font-bold cursor-pointer active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 ${
              isOwned
                ? 'bg-foreground/10 hover:bg-foreground/15 text-accent border border-accent/30'
                : 'bg-accent/15 hover:bg-accent hover:text-accent-foreground text-accent border border-accent/30'
            }`}
          >
            {isOwned ? (
              <>
                <Edit3 className="w-3.5 h-3.5" />
                Modifier ma fiche
              </>
            ) : (
              <>
                <PlusCircle className="w-3.5 h-3.5" />
                Ajouter à ma collection
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}