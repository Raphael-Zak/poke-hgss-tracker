'use client';

import { useMemo } from 'react';
import { CardWithCollection } from '@/types/database';
import AnimatedCounter from './AnimatedCounter';
import {
  Trophy,
  Sparkles,
  BookOpen,
  Wallet,
  TrendingUp,
  TrendingDown,
  Coins,
  Lock,
  Layers,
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

    // Valeurs de marché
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
    const valueCoveragePercent =
      totalSetMarketValue > 0
        ? Math.round((ownedMarketValue / totalSetMarketValue) * 100)
        : 0;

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
      valueCoveragePercent,
      totalInvested,
      pnlEuro,
      pnlPercent,
      pricedOwnedCount: ownedWithPurchasePrice.length,
    };
  }, [cards]);

  const isPositivePnl = stats.pnlEuro >= 0;

  return (
    <section aria-label="Tableau de bord financier et progression" className="space-y-4">
      {/* Bento Grid : Widgets Financiers (Haut) + Jauges Master Set (Bas) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Carte 1 (Publique & Admin) : Valeur Totale Estimée du Master Set */}
        <div
          className={`relative overflow-hidden rounded-2xl bg-surface backdrop-blur-md border border-border hover:border-accent-tertiary/40 transition-colors shadow-xl flex flex-col justify-between ${
            isAdmin
              ? 'p-5 md:col-span-6 lg:col-span-3'
              : 'p-6 sm:p-8 col-span-full'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span
                className={`font-bold uppercase tracking-wider block ${
                  isAdmin ? 'text-[11px] text-muted' : 'text-xs tracking-widest text-accent-tertiary'
                }`}
              >
                Valeur Totale Estimée
              </span>
              <span className={`text-muted mt-0.5 block ${isAdmin ? 'text-xs' : 'text-xs sm:text-sm mt-1'}`}>
                Cote cumulée du Master Set ({stats.totalCards} cartes)
              </span>
            </div>
            <div
              className={`rounded-xl bg-accent-tertiary/10 text-accent-tertiary border border-accent-tertiary/25 shrink-0 ${
                isAdmin ? 'p-2.5' : 'p-3 rounded-2xl'
              }`}
            >
              <Layers className={isAdmin ? 'w-4 h-4' : 'w-5 h-5'} />
            </div>
          </div>

          <div className={isAdmin ? 'mt-4' : 'mt-6'}>
            <div className="flex items-baseline gap-3 flex-wrap">
              <p
                className={`font-extrabold font-mono tracking-tight text-foreground ${
                  isAdmin ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-5xl'
                }`}
              >
                <AnimatedCounter value={stats.totalSetMarketValue} decimals={2} suffix=" €" />
              </p>
              <span
                className={`rounded-full font-bold bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/25 ${
                  isAdmin ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
                }`}
              >
                {stats.primeTotal} Prime • {stats.legendeTotal} Légende
              </span>
            </div>

            <div
              className={`border-t border-border/70 flex items-center justify-between text-muted ${
                isAdmin ? 'mt-3 pt-2.5 text-xs' : 'mt-5 pt-3.5 text-xs sm:text-sm'
              }`}
            >
              <span>Reste à acquérir ({stats.missingCount})</span>
              <span className="font-semibold text-foreground">
                <AnimatedCounter value={stats.remainingBudget} decimals={2} suffix=" €" />
              </span>
            </div>
          </div>
        </div>

        {/* Cartes 2, 3 & 4 (Privées : affichées uniquement en mode Administrateur) */}
        {isAdmin && (
          <>
            {/* Carte 2 (Admin) : Valeur de ma Collection */}
            <div className="relative overflow-hidden p-5 rounded-2xl bg-surface backdrop-blur-md border border-accent/35 hover:border-accent/60 transition-colors shadow-xl flex flex-col justify-between md:col-span-6 lg:col-span-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5">
                    <Lock className="w-3 h-3" />
                    Valeur de ma Collection
                  </span>
                  <span className="text-xs text-muted mt-0.5 block">
                    Cote actuelle des cartes possédées
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-accent/10 text-accent border border-accent/25 shrink-0">
                  <Coins className="w-4 h-4" />
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-accent">
                    <AnimatedCounter value={stats.ownedMarketValue} decimals={2} suffix=" €" />
                  </p>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/15 text-accent border border-accent/25">
                    <AnimatedCounter value={stats.valueCoveragePercent} suffix="%" /> du set
                  </span>
                </div>

                <div className="mt-3 pt-2.5 border-t border-border/70 flex items-center justify-between text-xs text-muted">
                  <span>Cartes possédées</span>
                  <span className="font-semibold font-mono text-foreground">
                    <AnimatedCounter value={stats.ownedCount} /> / {stats.totalCards}
                  </span>
                </div>
              </div>
            </div>

            {/* Carte 3 (Admin) : Coût Total Investi */}
            <div className="relative overflow-hidden p-5 rounded-2xl bg-surface backdrop-blur-md border border-accent/35 hover:border-accent/60 transition-colors shadow-xl flex flex-col justify-between md:col-span-6 lg:col-span-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5">
                    <Lock className="w-3 h-3" />
                    Coût Total Investi
                  </span>
                  <span className="text-xs text-muted mt-0.5 block">
                    Total des acquisitions saisies
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-accent/10 text-accent border border-accent/25 shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>

              <div className="mt-4">
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-foreground">
                  <AnimatedCounter value={stats.totalInvested} decimals={2} suffix=" €" />
                </p>

                <div className="mt-3 pt-2.5 border-t border-border/70 flex items-center justify-between text-xs text-muted">
                  <span>Fiches avec prix d&apos;achat</span>
                  <span className="font-semibold font-mono text-foreground">
                    <AnimatedCounter value={stats.pricedOwnedCount} /> / {stats.ownedCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Carte 4 (Admin) : PNL Latent (€ et %) */}
            <div
              className={`relative overflow-hidden p-5 rounded-2xl backdrop-blur-md border transition-colors shadow-xl flex flex-col justify-between md:col-span-6 lg:col-span-3 ${
                isPositivePnl
                  ? 'bg-accent/10 border-accent/45 hover:border-accent/70'
                  : 'bg-negative/10 border-negative/45 hover:border-negative/70'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                      isPositivePnl ? 'text-accent' : 'text-negative'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    PNL Latent
                  </span>
                  <span className="text-xs text-muted mt-0.5 block">
                    Plus/Moins-value sur portefeuille
                  </span>
                </div>
                <div
                  className={`p-2.5 rounded-xl border shrink-0 ${
                    isPositivePnl
                      ? 'bg-accent/15 text-accent border-accent/30'
                      : 'bg-negative/15 text-negative border-negative/30'
                  }`}
                >
                  {isPositivePnl ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <p
                    className={`text-2xl sm:text-3xl font-extrabold font-mono tracking-tight ${
                      isPositivePnl ? 'text-accent' : 'text-negative'
                    }`}
                  >
                    <AnimatedCounter
                      value={stats.pnlEuro}
                      decimals={2}
                      prefix={isPositivePnl ? '+' : ''}
                      suffix=" €"
                    />
                  </p>
                  {stats.pnlPercent !== null && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        isPositivePnl
                          ? 'bg-accent/20 text-accent border border-accent/35'
                          : 'bg-negative/20 text-negative border border-negative/35'
                      }`}
                    >
                      <AnimatedCounter
                        value={stats.pnlPercent}
                        decimals={1}
                        prefix={isPositivePnl ? '+' : ''}
                        suffix="%"
                      />
                    </span>
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-border/70 flex items-center justify-between text-xs text-muted">
                  <span>Base de calcul</span>
                  <span className="font-semibold font-mono text-foreground">
                    {stats.pricedOwnedCount} carte{stats.pricedOwnedCount > 1 ? 's' : ''} pricée
                    {stats.pricedOwnedCount > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Panneau Bento inférieur (12 colonnes) : Jauges de progression par série */}
        <div className="md:col-span-12 p-5 rounded-2xl bg-surface backdrop-blur-md border border-border shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:divide-x lg:divide-border/70">
            {/* Jauge Globale */}
            <div className="space-y-2.5 lg:pr-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-accent" />
                  Progression Globale
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold font-mono text-foreground">
                    <AnimatedCounter value={stats.ownedCount} />{' '}
                    <span className="text-muted font-normal">/ {stats.totalCards}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-accent/15 text-accent border border-accent/25">
                    <AnimatedCounter value={stats.globalPercent} suffix="%" />
                  </span>
                </div>
              </div>
              <div className="h-3 w-full rounded-full bg-foreground/10 border border-border overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent to-accent-secondary transition-all duration-700 ease-out"
                  style={{ width: `${stats.globalPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-muted">
                {stats.missingCount === 0
                  ? 'Master Set 100% complété !'
                  : `Encore ${stats.missingCount} carte(s) à acquérir pour terminer le set.`}
              </p>
            </div>

            {/* Jauge Cartes Prime */}
            <div className="space-y-2.5 lg:px-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-prime flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-prime" />
                  Cartes Prime
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold font-mono text-foreground">
                    <AnimatedCounter value={stats.primeOwned} />{' '}
                    <span className="text-muted font-normal">/ {stats.primeTotal}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-prime/15 text-prime border border-prime/30">
                    <AnimatedCounter value={stats.primePercent} suffix="%" />
                  </span>
                </div>
              </div>
              <div className="h-3 w-full rounded-full bg-foreground/10 border border-border overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-prime to-prime/70 transition-all duration-700 ease-out"
                  style={{ width: `${stats.primePercent}%` }}
                />
              </div>
              <p className="text-[11px] text-muted">
                {stats.primeTotal - stats.primeOwned} carte(s) Prime manquante(s)
              </p>
            </div>

            {/* Jauge Cartes Légende */}
            <div className="space-y-2.5 lg:pl-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-legend flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-legend" />
                  Moitiés Légende
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold font-mono text-foreground">
                    <AnimatedCounter value={stats.legendeOwned} />{' '}
                    <span className="text-muted font-normal">/ {stats.legendeTotal}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-legend/15 text-legend border border-legend/30">
                    <AnimatedCounter value={stats.legendePercent} suffix="%" />
                  </span>
                </div>
              </div>
              <div className="h-3 w-full rounded-full bg-foreground/10 border border-border overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-legend to-legend/70 transition-all duration-700 ease-out"
                  style={{ width: `${stats.legendePercent}%` }}
                />
              </div>
              <p className="text-[11px] text-muted">
                {stats.legendeTotal - stats.legendeOwned} moitié(s) de Légende manquante(s)
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
