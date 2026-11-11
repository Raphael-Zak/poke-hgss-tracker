'use client';

import { useMemo } from 'react';
import { CardWithCollection } from '@/types/database';
import {
  Trophy,
  Sparkles,
  BookOpen,
  Wallet,
  TrendingUp,
  TrendingDown,
  Target,
  Coins,
  Lock,
} from 'lucide-react';

interface DashboardStatsProps {
  cards: CardWithCollection[];
  isAdmin: boolean;
}

export default function DashboardStats({ cards, isAdmin }: DashboardStatsProps) {
  const stats = useMemo(() => {
    const totalCards = cards.length;
    const ownedCards = cards.filter((c) => c.collection?.is_owned);
    const missingCards = cards.filter((c) => !c.collection?.is_owned);

    // Progression globale
    const ownedCount = ownedCards.length;
    const missingCount = missingCards.length;
    const globalPercent = totalCards > 0 ? Math.round((ownedCount / totalCards) * 100) : 0;

    // Progression Prime (31 cartes)
    const primeCards = cards.filter((c) => c.category === 'PRIME');
    const primeTotal = primeCards.length;
    const primeOwned = primeCards.filter((c) => c.collection?.is_owned).length;
    const primePercent = primeTotal > 0 ? Math.round((primeOwned / primeTotal) * 100) : 0;

    // Progression Légende (20 moitiés)
    const legendeCards = cards.filter((c) => c.category === 'LEGENDE');
    const legendeTotal = legendeCards.length;
    const legendeOwned = legendeCards.filter((c) => c.collection?.is_owned).length;
    const legendePercent = legendeTotal > 0 ? Math.round((legendeOwned / legendeTotal) * 100) : 0;

    // Valeurs de marché (publiques)
    const totalSetMarketValue = cards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );
    const ownedMarketValue = ownedCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );
    const remainingBudget = missingCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );

    // Indicateurs financiers privés (Option A : PNL calculé uniquement sur les cartes possédées avec un prix d'achat renseigné)
    const ownedWithPurchasePrice = ownedCards.filter(
      (c) => c.collection?.purchase_price !== null && c.collection?.purchase_price !== undefined
    );

    const totalInvested = ownedWithPurchasePrice.reduce(
      (sum, c) => sum + Number(c.collection?.purchase_price || 0),
      0
    );

    const marketValueForPnl = ownedWithPurchasePrice.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );

    const pnlEuro = Number((marketValueForPnl - totalInvested).toFixed(2));
    const pnlPercent =
      totalInvested > 0 ? Number(((pnlEuro / totalInvested) * 100).toFixed(1)) : null;

    return {
      totalCards,
      ownedCount,
      missingCount,
      globalPercent,
      primeTotal,
      primeOwned,
      primePercent,
      legendeTotal,
      legendeOwned,
      legendePercent,
      totalSetMarketValue,
      ownedMarketValue,
      remainingBudget,
      totalInvested,
      pnlEuro,
      pnlPercent,
      pricedOwnedCount: ownedWithPurchasePrice.length,
    };
  }, [cards]);

  const isPositivePnl = stats.pnlEuro >= 0;

  return (
    <section className="space-y-4">
      {/* Bloc 1 : Barres de progression de la collection */}
      <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Jauge Globale */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-emerald-400" />
                Progression Globale
              </span>
              <span className="text-sm font-extrabold text-white">
                {stats.ownedCount} <span className="text-slate-500">/ {stats.totalCards}</span>{' '}
                <span className="ml-1 text-xs font-bold text-emerald-400">
                  ({stats.globalPercent}%)
                </span>
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${stats.globalPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              {stats.missingCount === 0
                ? 'Master Set 100% complété !'
                : `Encore ${stats.missingCount} carte(s) à acquérir pour terminer le set.`}
            </p>
          </div>

          {/* Jauge Cartes Prime */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300/90 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Cartes Prime
              </span>
              <span className="text-sm font-extrabold text-white">
                {stats.primeOwned} <span className="text-slate-500">/ {stats.primeTotal}</span>{' '}
                <span className="ml-1 text-xs font-bold text-amber-400">
                  ({stats.primePercent}%)
                </span>
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-500"
                style={{ width: `${stats.primePercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              {stats.primeTotal - stats.primeOwned} carte(s) Prime manquante(s)
            </p>
          </div>

          {/* Jauge Cartes Légende */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-300/90 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-purple-400" />
                Moitiés Légende
              </span>
              <span className="text-sm font-extrabold text-white">
                {stats.legendeOwned} <span className="text-slate-500">/ {stats.legendeTotal}</span>{' '}
                <span className="ml-1 text-xs font-bold text-purple-400">
                  ({stats.legendePercent}%)
                </span>
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-500 to-indigo-400 transition-all duration-500"
                style={{ width: `${stats.legendePercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              {stats.legendeTotal - stats.legendeOwned} moitié(s) de Légende manquante(s)
            </p>
          </div>
        </div>
      </div>

      {/* Bloc 2 : Cartes de synthèse (Marché public + Indicateurs financiers Admin) */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          isAdmin ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'
        }`}
      >
        {/* Carte 1 (Publique) : Valeur marchande de la collection */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium">Valeur de ma Collection</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-extrabold text-amber-400">
              {stats.ownedMarketValue.toFixed(2)} €
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Cote cumulée des {stats.ownedCount} carte(s) possédée(s)
            </p>
          </div>
        </div>

        {/* Carte 2 (Publique) : Budget restant estimé pour finir le set */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium">Budget Restant Estimé</span>
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-extrabold text-white">
              {stats.remainingBudget.toFixed(2)} €
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Pour les {stats.missingCount} carte(s) manquante(s) • Set complet :{' '}
              <strong className="text-slate-300">{stats.totalSetMarketValue.toFixed(2)} €</strong>
            </p>
          </div>
        </div>

        {/* Cartes 3 & 4 (Privées : affichées uniquement en mode Administrateur) */}
        {isAdmin && (
          <>
            {/* Carte 3 (Admin) : Coût Total Investi */}
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-500/30 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium flex items-center gap-1.5 text-emerald-300">
                  <Lock className="w-3 h-3" />
                  Coût Total Investi
                </span>
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-extrabold text-white">
                  {stats.totalInvested.toFixed(2)} €
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Sur {stats.pricedOwnedCount} carte(s) avec prix d&apos;achat renseigné
                </p>
              </div>
            </div>

            {/* Carte 4 (Admin) : PNL Latent (€ et %) */}
            <div
              className={`p-4 rounded-2xl border flex flex-col justify-between ${
                isPositivePnl
                  ? 'bg-emerald-950/20 border-emerald-500/40'
                  : 'bg-rose-950/20 border-rose-500/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium flex items-center gap-1.5 text-slate-200">
                  <Lock className="w-3 h-3 text-amber-400" />
                  PNL Latent (Plus/Moins-value)
                </span>
                <div
                  className={`p-2 rounded-xl border ${
                    isPositivePnl
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  }`}
                >
                  {isPositivePnl ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                </div>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <p
                    className={`text-2xl font-extrabold ${
                      isPositivePnl ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isPositivePnl ? `+${stats.pnlEuro.toFixed(2)} €` : `${stats.pnlEuro.toFixed(2)} €`}
                  </p>
                  {stats.pnlPercent !== null && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        isPositivePnl
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {isPositivePnl ? `+${stats.pnlPercent}%` : `${stats.pnlPercent}%`}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Calculé sur les {stats.pricedOwnedCount} carte(s) avec prix d&apos;achat
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
