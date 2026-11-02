'use client';

import { CardWithCollection } from '@/types/database';
import { CheckCircle2, CircleDashed, ArrowUp, ArrowDown, Sparkles, TrendingUp } from 'lucide-react';

interface CardItemProps {
  card: CardWithCollection;
}

export default function CardItem({ card }: CardItemProps) {
  const isOwned = card.collection?.is_owned ?? false;
  const purchasePrice = card.collection?.purchase_price ?? null;
  const condition = card.collection?.condition ?? null;

  // Calcul de la plus-value sur cette carte si elle est possédée et a un prix d'achat
  const priceDiff =
    isOwned && purchasePrice !== null
      ? Number((card.current_market_price - purchasePrice).toFixed(2))
      : null;

  return (
    <div
      className={`group relative flex flex-col rounded-2xl border transition-all duration-300 overflow-hidden ${
        isOwned
          ? 'bg-slate-900/90 border-emerald-500/50 shadow-lg shadow-emerald-950/20 hover:border-emerald-400'
          : 'bg-slate-900/50 border-slate-800 hover:border-amber-500/50 hover:bg-slate-900/80'
      }`}
    >
      {/* En-tête de la carte : Catégorie + Moitié Haut/Bas + Statut Collection */}
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2">
        <div className="flex items-center gap-1.5 flex-wrap">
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
        </div>

        {/* Badge Possédée / Manquante */}
        {isOwned ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Possédée
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700">
            <CircleDashed className="w-3.5 h-3.5" />
            Manquante
          </span>
        )}
      </div>

      {/* Visuel de la carte */}
      <div className="relative flex items-center justify-center p-4 bg-gradient-to-b from-slate-950/40 to-slate-950/80">
        <img
          src={card.image_url}
          alt={`${card.name} ${card.card_number}`}
          loading="lazy"
          className={`w-full max-w-[210px] aspect-[2.5/3.5] object-contain rounded-lg transition-transform duration-300 group-hover:scale-105 ${
            !isOwned ? 'opacity-80 group-hover:opacity-100' : 'drop-shadow-[0_0_12px_rgba(16,185,129,0.2)]'
          }`}
        />
      </div>

      {/* Informations de la carte */}
      <div className="flex flex-col flex-1 justify-between p-4 pt-3 border-t border-slate-800/80">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-bold text-base text-slate-100 group-hover:text-amber-300 transition-colors">
              {card.name}
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 flex items-center justify-between">
            <span>{card.set_name}</span>
            <span className="font-mono font-semibold text-slate-300 bg-slate-800/80 px-1.5 py-0.5 rounded">
              {card.card_number}
            </span>
          </p>
        </div>

        {/* Bloc Financier (Cote actuelle + Détails d'acquisition si possédée) */}
        <div className="mt-4 pt-3 border-t border-slate-800/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
              Cote actuelle (FR)
            </span>
            <span className="text-base font-extrabold text-amber-400">
              {Number(card.current_market_price).toFixed(2)} €
            </span>
          </div>

          {isOwned && (
            <div className="p-2 rounded-lg bg-emerald-950/30 border border-emerald-500/20 text-xs space-y-1">
              <div className="flex items-center justify-between text-slate-300">
                <span>Mon achat :</span>
                <span className="font-semibold text-white">
                  {purchasePrice !== null ? `${Number(purchasePrice).toFixed(2)} €` : 'Non renseigné'}
                </span>
              </div>

              {priceDiff !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Plus/Moins-value :</span>
                  <span
                    className={`font-bold ${
                      priceDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {priceDiff >= 0 ? `+${priceDiff.toFixed(2)} €` : `${priceDiff.toFixed(2)} €`}
                  </span>
                </div>
              )}

              {condition && (
                <div className="flex items-center justify-between text-slate-400 pt-0.5">
                  <span>État :</span>
                  <span className="text-emerald-300 font-medium">{condition}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}