'use client';

import { useMemo, useState } from 'react';
import { CardWithCollection } from '@/types/database';
import AnimatedCounter from './AnimatedCounter';
import {
  Trophy,
  Sparkles,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Coins,
  ChevronDown,
} from 'lucide-react';

interface DashboardStatsProps {
  cards: CardWithCollection[];
  onOpenGlobalHistory?: () => void;
}

export default function DashboardStats({ cards, onOpenGlobalHistory }: DashboardStatsProps) {
  const [isMobileCollectionExpanded, setIsMobileCollectionExpanded] = useState(false);

  const stats = useMemo(() => {
    const totalCards = cards.length;
    const ownedCards = cards.filter((c) => c.collection?.is_owned);
    const missingCards = cards.filter((c) => !c.collection?.is_owned);

    // Progression globale
    const ownedCount = ownedCards.length;
    const missingCount = missingCards.length;
    const globalPercent = totalCards > 0 ? Math.round((ownedCount / totalCards) * 100) : 0;

    // Progression & sous-totaux Prime (32 cartes)
    const primeCards = cards.filter((c) => c.category === 'PRIME');
    const primeTotal = primeCards.length;
    const primeOwnedCards = primeCards.filter((c) => c.collection?.is_owned);
    const primeOwned = primeOwnedCards.length;
    const primePercent = primeTotal > 0 ? Math.round((primeOwned / primeTotal) * 100) : 0;
    const primeMarketValue = primeCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );
    const ownedPrimeMarketValue = primeOwnedCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );

    // Progression & sous-totaux Légende (20 moitiés)
    const legendeCards = cards.filter((c) => c.category === 'LEGENDE');
    const legendeTotal = legendeCards.length;
    const legendeOwnedCards = legendeCards.filter((c) => c.collection?.is_owned);
    const legendeOwned = legendeOwnedCards.length;
    const legendePercent = legendeTotal > 0 ? Math.round((legendeOwned / legendeTotal) * 100) : 0;
    const legendeMarketValue = legendeCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );
    const ownedLegendeMarketValue = legendeOwnedCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );

    // Valeurs de marché globales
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

    const investedPrime = ownedWithPurchasePrice
      .filter((c) => c.category === 'PRIME')
      .reduce((sum, c) => sum + Number(c.collection?.purchase_price || 0), 0);

    const investedLegende = ownedWithPurchasePrice
      .filter((c) => c.category === 'LEGENDE')
      .reduce((sum, c) => sum + Number(c.collection?.purchase_price || 0), 0);

    const marketValueForPnl = ownedWithPurchasePrice.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );

    const marketValueForPrimePnl = ownedWithPurchasePrice
      .filter((c) => c.category === 'PRIME')
      .reduce((sum, c) => sum + Number(c.current_market_price || 0), 0);

    const marketValueForLegendPnl = ownedWithPurchasePrice
      .filter((c) => c.category === 'LEGENDE')
      .reduce((sum, c) => sum + Number(c.current_market_price || 0), 0);

    const pnlEuro = Number((marketValueForPnl - totalInvested).toFixed(2));
    const primePnl = Number((marketValueForPrimePnl - investedPrime).toFixed(2));
    const legendPnl = Number((marketValueForLegendPnl - investedLegende).toFixed(2));
    const pnlPercent =
      totalInvested > 0 ? Number(((pnlEuro / totalInvested) * 100).toFixed(1)) : null;

    // Moyennes et parts de marché (Vitrine Public)
    const avgSetPrice = totalCards > 0 ? totalSetMarketValue / totalCards : 0;
    const primeAvgPrice = primeTotal > 0 ? primeMarketValue / primeTotal : 0;
    const primeSharePercent =
      totalSetMarketValue > 0 ? Math.round((primeMarketValue / totalSetMarketValue) * 100) : 0;
    const legendeAvgPrice = legendeTotal > 0 ? legendeMarketValue / legendeTotal : 0;
    const legendeSharePercent =
      totalSetMarketValue > 0 ? Math.round((legendeMarketValue / totalSetMarketValue) * 100) : 0;

    return {
      totalCards,
      ownedCount,
      missingCount,
      globalPercent,
      primeTotal,
      primeOwned,
      primePercent,
      primeMarketValue,
      ownedPrimeMarketValue,
      legendeTotal,
      legendeOwned,
      legendePercent,
      legendeMarketValue,
      ownedLegendeMarketValue,
      totalSetMarketValue,
      ownedMarketValue,
      remainingBudget,
      valueCoveragePercent,
      totalInvested,
      investedPrime,
      investedLegende,
      pnlEuro,
      primePnl,
      legendPnl,
      pnlPercent,
      pricedOwnedCount: ownedWithPurchasePrice.length,
      avgSetPrice,
      primeAvgPrice,
      primeSharePercent,
      legendeAvgPrice,
      legendeSharePercent,
    };
  }, [cards]);

  const isPositivePnl = stats.pnlEuro >= 0;

  // Bandeau marché compact « 1 + 2 » dédié au mobile (< md), partagé entre les modes Public et Admin
  const mobileMarketBanner = (
    <div className="space-y-2.5">
      {/* Ligne 1 (pleine largeur) : Valeur Totale · Master Set (52) + moyenne par carte */}
      <div className="pb-2.5 border-b border-border/60">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-accent truncate">
            Valeur Totale · Master Set
          </span>
          {onOpenGlobalHistory ? (
            <button
              type="button"
              onClick={onOpenGlobalHistory}
              aria-label="Voir l'évolution globale du Master Set"
              className="min-h-7 min-w-7 inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold bg-accent/12 hover:bg-accent text-accent hover:text-accent-foreground border border-accent/30 active:scale-[0.97] transition-all shrink-0 whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Évolution</span>
            </button>
          ) : (
            <Trophy className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
          )}
        </div>
        <div className="mt-0.5 flex items-baseline justify-between gap-2 flex-wrap">
          <p className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
            <AnimatedCounter value={stats.totalSetMarketValue} decimals={2} suffix=" €" />
          </p>
          <p className="text-[11px] text-muted font-mono whitespace-nowrap">
            Moy.{' '}
            <strong className="text-foreground/90 font-semibold">
              <AnimatedCounter value={stats.avgSetPrice} decimals={2} suffix=" €" />
            </strong>{' '}
            / carte
          </p>
        </div>
      </div>

      {/* Ligne 2 : Prime (32) et Légende (20) côte à côte avec séparateur vertical discret */}
      <div className="grid grid-cols-2 divide-x divide-border/60">
        <div className="pr-3 min-w-0 space-y-0.5">
          <div className="flex items-center gap-1 text-prime">
            <Sparkles className="w-3 h-3 shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider truncate">
              Prime
            </span>
          </div>
          <p className="text-base sm:text-lg font-extrabold font-mono tracking-tight text-prime whitespace-nowrap">
            <AnimatedCounter value={stats.primeMarketValue} decimals={2} suffix=" €" />
          </p>
          <p className="text-[11px] text-muted font-mono truncate">
            <strong className="text-prime font-semibold">
              <AnimatedCounter value={stats.primeSharePercent} suffix="%" />
            </strong>{' '}
            · Moy.{' '}
            <strong className="text-foreground/90 font-semibold">
              <AnimatedCounter value={stats.primeAvgPrice} decimals={2} suffix=" €" />
            </strong>
          </p>
        </div>

        <div className="pl-3 min-w-0 space-y-0.5">
          <div className="flex items-center gap-1 text-legend">
            <BookOpen className="w-3 h-3 shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider truncate">
              Légende
            </span>
          </div>
          <p className="text-base sm:text-lg font-extrabold font-mono tracking-tight text-legend whitespace-nowrap">
            <AnimatedCounter value={stats.legendeMarketValue} decimals={2} suffix=" €" />
          </p>
          <p className="text-[11px] text-muted font-mono truncate">
            <strong className="text-legend font-semibold">
              <AnimatedCounter value={stats.legendeSharePercent} suffix="%" />
            </strong>{' '}
            · Moy.{' '}
            <strong className="text-foreground/90 font-semibold">
              <AnimatedCounter value={stats.legendeAvgPrice} decimals={2} suffix=" €" />
            </strong>
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile (< md) & Paysage mobile : Bandeau marché compact « 1 + 2 » + Accordéon dépliable pour la collection & PNL */}
      <section
        aria-label="Tableau de bord financier et progression"
        className="relative md:hidden mobile-landscape:block w-full max-w-none rounded-3xl mobile-landscape:rounded-2xl bg-surface/45 backdrop-blur-xl border border-border/60 px-4 py-3.5 mobile-landscape:px-4 mobile-landscape:py-2.5 overflow-hidden"
      >
        {/* Halos d'ambiance organiques subtils */}
        <div
          aria-hidden="true"
          className="decorative-glow pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-accent/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="decorative-glow pointer-events-none absolute -bottom-28 right-1/4 w-72 h-72 rounded-full bg-prime/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="decorative-glow pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-legend/10 blur-3xl"
        />

        <div className="relative">
          {mobileMarketBanner}

          <button
            type="button"
            onClick={() => setIsMobileCollectionExpanded((prev) => !prev)}
            aria-expanded={isMobileCollectionExpanded}
            className="mt-2.5 pt-2.5 border-t border-border/60 w-full flex items-center justify-between gap-2 text-xs font-bold text-foreground hover:text-accent active:scale-[0.99] transition-all"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Coins className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>
                Ma collection &amp; PNL ({stats.ownedCount} / {stats.totalCards})
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-muted shrink-0 transition-transform duration-300 ease-out ${
                isMobileCollectionExpanded ? 'rotate-180 text-accent' : ''
              }`}
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
              isMobileCollectionExpanded
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="pt-3 mt-2.5 border-t border-border/60 space-y-3">
                {/* Valeur de ma collection & Coût total investi côte à côte */}
                <div className="grid grid-cols-2 divide-x divide-border/60">
                  <div className="pr-3 min-w-0 space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-accent truncate">
                      Ma Collection
                    </span>
                    <p className="text-base sm:text-lg font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
                      <AnimatedCounter value={stats.ownedMarketValue} decimals={2} suffix=" €" />
                    </p>
                    <p className="text-[10px] text-muted font-mono tabular-nums truncate">
                      <strong className="text-foreground/85 font-semibold">
                        <AnimatedCounter value={stats.valueCoveragePercent} suffix="%" />
                      </strong>{' '}
                      du set
                    </p>
                  </div>

                  <div className="pl-3 min-w-0 space-y-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-accent truncate">
                      Coût Investi
                    </span>
                    <p className="text-base sm:text-lg font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
                      <AnimatedCounter value={stats.totalInvested} decimals={2} suffix=" €" />
                    </p>
                  </div>
                </div>

                {/* PNL latent + Reste à acquérir */}
                <div className="pt-2.5 border-t border-border/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                        isPositivePnl ? 'text-accent' : 'text-negative'
                      }`}
                    >
                      {isPositivePnl ? (
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                      PNL Latent
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-base sm:text-lg font-extrabold font-mono tracking-tight whitespace-nowrap ${
                          isPositivePnl ? 'text-accent' : 'text-negative'
                        }`}
                      >
                        <AnimatedCounter
                          value={stats.pnlEuro}
                          decimals={2}
                          prefix={isPositivePnl ? '+' : ''}
                          suffix=" €"
                        />
                      </span>
                      {stats.pnlPercent !== null && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                            isPositivePnl
                              ? 'bg-accent/15 text-accent border border-accent/30'
                              : 'bg-negative/15 text-negative border border-negative/30'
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
                  </div>
                </div>

                {/* 3 barres de progression */}
                <div className="pt-2.5 border-t border-border/50 space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-foreground flex items-center gap-1">
                        <Trophy className="w-3 h-3 text-accent shrink-0" />
                        Globale
                      </span>
                      <span className="font-mono tabular-nums font-bold text-foreground whitespace-nowrap">
                        {stats.ownedCount} / {stats.totalCards}
                        <span className="text-muted font-normal"> · </span>
                        <span className="text-accent">{stats.globalPercent}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-border/60">
                      <div
                        className={`h-full rounded-full bg-accent transition-all duration-700 ease-out ${
                          stats.globalPercent > 0 ? 'progress-glow-accent' : ''
                        }`}
                        style={{ width: `${stats.globalPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-prime flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-prime shrink-0" />
                        Cartes Prime
                      </span>
                      <span className="font-mono tabular-nums font-bold text-foreground whitespace-nowrap">
                        {stats.primeOwned} / {stats.primeTotal}
                        <span className="text-muted font-normal"> · </span>
                        <span className="text-prime">{stats.primePercent}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-border/60">
                      <div
                        className={`h-full rounded-full bg-prime transition-all duration-700 ease-out ${
                          stats.primePercent > 0 ? 'progress-glow-prime' : ''
                        }`}
                        style={{ width: `${stats.primePercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-legend flex items-center gap-1">
                        <BookOpen className="w-3 h-3 text-legend shrink-0" />
                        Moitiés Légende
                      </span>
                      <span className="font-mono tabular-nums font-bold text-foreground whitespace-nowrap">
                        {stats.legendeOwned} / {stats.legendeTotal}
                        <span className="text-muted font-normal"> · </span>
                        <span className="text-legend">{stats.legendePercent}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-border/60">
                      <div
                        className={`h-full rounded-full bg-legend transition-all duration-700 ease-out ${
                          stats.legendePercent > 0 ? 'progress-glow-legend' : ''
                        }`}
                        style={{ width: `${stats.legendePercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Desktop (md: et plus, hors paysage mobile) : Bandeau unique homogène (4 colonnes symétriques + 3 jauges sur 1 ligne) */}
      <section
        aria-label="Tableau de bord financier et progression"
        className="hidden md:block mobile-landscape:hidden w-full max-w-none glass-panel rounded-3xl border border-border/60 px-6 py-4"
      >
        {/* Partie haute : 2×2 (md → 1599px) puis 4 colonnes symétriques dès 1600px */}
        <div className="grid grid-cols-2 min-[1600px]:grid-cols-4">
          {/* Colonne 1 : MASTER SET */}
          <div className="flex items-center justify-between gap-3 pb-3.5 pr-6 border-b border-r border-border/50 min-[1600px]:pb-0 min-[1600px]:border-t-0 min-[1600px]:border-b-0 min-[1600px]:pl-0 min-[1600px]:pr-6 min-w-0">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-2.5 min-[1600px]:gap-3 flex-wrap">
                <span className="text-base xl:text-[17px] 2xl:text-lg font-semibold tracking-tight text-foreground/90 whitespace-nowrap">
                  Master Set
                </span>
                {onOpenGlobalHistory && (
                  <button
                    type="button"
                    onClick={onOpenGlobalHistory}
                    aria-label="Voir l'évolution globale du Master Set"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/12 hover:bg-accent text-accent hover:text-accent-foreground border border-accent/30 active:scale-[0.97] transition-all shrink-0 whitespace-nowrap"
                  >
                    <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Évolution</span>
                  </button>
                )}
              </div>
              <span className="text-xs font-mono tabular-nums text-prime whitespace-nowrap">
                Prime :{' '}
                <strong className="font-bold">
                  <AnimatedCounter value={stats.primeMarketValue} decimals={2} suffix=" €" />
                </strong>
              </span>
              <span className="text-xs font-mono tabular-nums text-legend whitespace-nowrap">
                Légende :{' '}
                <strong className="font-bold">
                  <AnimatedCounter value={stats.legendeMarketValue} decimals={2} suffix=" €" />
                </strong>
              </span>
            </div>

            <p className="text-2xl xl:text-[30px] 2xl:text-[38px] font-sans font-bold tabular-nums tracking-tight leading-none whitespace-nowrap text-foreground shrink-0 text-right">
              <AnimatedCounter value={stats.totalSetMarketValue} decimals={2} suffix=" €" />
            </p>
          </div>

          {/* Colonne 2 : MA COLLECTION */}
          <div className="flex items-center justify-between gap-3 pb-3.5 pl-6 border-b border-border/50 min-[1600px]:pb-0 min-[1600px]:border-t-0 min-[1600px]:border-b-0 min-[1600px]:border-r min-[1600px]:px-6 min-w-0">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-baseline gap-2.5 min-[1600px]:gap-3 flex-wrap">
                <span className="text-base xl:text-[17px] 2xl:text-lg font-semibold tracking-tight text-foreground/90 whitespace-nowrap">
                  Ma collection
                </span>
                <span className="text-sm xl:text-[15px] font-mono tabular-nums font-semibold text-accent whitespace-nowrap">
                  <AnimatedCounter value={stats.valueCoveragePercent} suffix="%" />
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-prime whitespace-nowrap">
                Prime :{' '}
                <strong className="font-bold">
                  <AnimatedCounter value={stats.ownedPrimeMarketValue} decimals={2} suffix=" €" />
                </strong>
              </span>
              <span className="text-xs font-mono tabular-nums text-legend whitespace-nowrap">
                Légende :{' '}
                <strong className="font-bold">
                  <AnimatedCounter
                    value={stats.ownedLegendeMarketValue}
                    decimals={2}
                    suffix=" €"
                  />
                </strong>
              </span>
            </div>

            <p className="text-2xl xl:text-[30px] 2xl:text-[38px] font-sans font-bold tabular-nums tracking-tight leading-none whitespace-nowrap text-foreground shrink-0 text-right">
              <AnimatedCounter value={stats.ownedMarketValue} decimals={2} suffix=" €" />
            </p>
          </div>

          {/* Colonne 3 : COÛT INVESTI */}
          <div className="flex items-center justify-between gap-3 pt-3.5 pr-6 border-r border-border/50 min-[1600px]:pt-0 min-[1600px]:border-t-0 min-[1600px]:border-b-0 min-[1600px]:px-6 min-w-0">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-baseline gap-2.5 min-[1600px]:gap-3 flex-wrap">
                <span className="text-base xl:text-[17px] 2xl:text-lg font-semibold tracking-tight text-foreground/90 whitespace-nowrap">
                  Coût investi
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-prime whitespace-nowrap">
                Prime :{' '}
                <strong className="font-bold">
                  <AnimatedCounter value={stats.investedPrime} decimals={2} suffix=" €" />
                </strong>
              </span>
              <span className="text-xs font-mono tabular-nums text-legend whitespace-nowrap">
                Légende :{' '}
                <strong className="font-bold">
                  <AnimatedCounter value={stats.investedLegende} decimals={2} suffix=" €" />
                </strong>
              </span>
            </div>

            <p className="text-2xl xl:text-[30px] 2xl:text-[38px] font-sans font-bold tabular-nums tracking-tight leading-none whitespace-nowrap text-foreground shrink-0 text-right">
              <AnimatedCounter value={stats.totalInvested} decimals={2} suffix=" €" />
            </p>
          </div>

          {/* Colonne 4 : PNL LATENT */}
          <div className="flex items-center justify-between gap-3 pt-3.5 pl-6 min-[1600px]:pt-0 min-[1600px]:border-t-0 min-[1600px]:border-b-0 min-[1600px]:pl-6 min-[1600px]:pr-0 min-w-0">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-baseline gap-2.5 min-[1600px]:gap-3 flex-wrap">
                <span className="text-base xl:text-[17px] 2xl:text-lg font-semibold tracking-tight text-foreground/90 whitespace-nowrap">
                  PNL latent
                </span>
                {stats.pnlPercent !== null && (
                  <span
                    className={`text-sm xl:text-[15px] font-mono tabular-nums font-semibold whitespace-nowrap ${
                      isPositivePnl ? 'text-accent' : 'text-negative'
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
              <span className="text-xs font-mono tabular-nums text-prime whitespace-nowrap">
                Prime :{' '}
                <strong className="font-bold">
                  <AnimatedCounter
                    value={stats.primePnl}
                    decimals={2}
                    prefix={stats.primePnl >= 0 ? '+' : ''}
                    suffix=" €"
                  />
                </strong>
              </span>
              <span className="text-xs font-mono tabular-nums text-legend whitespace-nowrap">
                Légende :{' '}
                <strong className="font-bold">
                  <AnimatedCounter
                    value={stats.legendPnl}
                    decimals={2}
                    prefix={stats.legendPnl >= 0 ? '+' : ''}
                    suffix=" €"
                  />
                </strong>
              </span>
            </div>

            <p
              className={`text-2xl xl:text-[30px] 2xl:text-[38px] font-sans font-bold tabular-nums tracking-tight leading-none whitespace-nowrap shrink-0 text-right ${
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
          </div>
        </div>

        {/* Partie basse : 3 jauges h-1.5 sur 1 seule ligne */}
        <div className="mt-4 pt-3.5 border-t border-border/50 grid grid-cols-3 gap-4 xl:gap-8">
          {/* Jauge Globale */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 xl:gap-2 min-w-0">
              <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-wide xl:tracking-wider text-foreground inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Trophy className="hidden xl:inline-flex w-3.5 h-3.5 text-accent shrink-0" />
                Progression Globale
              </span>
              <span className="text-[11px] xl:text-xs font-mono tabular-nums text-foreground whitespace-nowrap shrink-0">
                <strong className="font-extrabold">
                  <AnimatedCounter value={stats.ownedCount} />
                </strong>
                <span className="text-muted"> / {stats.totalCards}</span>
                <span className="text-muted"> · </span>
                <strong className="text-accent font-bold">
                  <AnimatedCounter value={stats.globalPercent} suffix="%" />
                </strong>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-border/60">
              <div
                className={`h-full rounded-full bg-accent transition-all duration-700 ease-out ${
                  stats.globalPercent > 0 ? 'progress-glow-accent' : ''
                }`}
                style={{ width: `${stats.globalPercent}%` }}
              />
            </div>
          </div>

          {/* Jauge Cartes Prime */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 xl:gap-2 min-w-0">
              <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-wide xl:tracking-wider text-prime inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Sparkles className="hidden xl:inline-flex w-3.5 h-3.5 text-prime shrink-0" />
                Cartes Prime
              </span>
              <span className="text-[11px] xl:text-xs font-mono tabular-nums text-foreground whitespace-nowrap shrink-0">
                <strong className="font-extrabold">
                  <AnimatedCounter value={stats.primeOwned} />
                </strong>
                <span className="text-muted"> / {stats.primeTotal}</span>
                <span className="text-muted"> · </span>
                <strong className="text-prime font-bold">
                  <AnimatedCounter value={stats.primePercent} suffix="%" />
                </strong>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-border/60">
              <div
                className={`h-full rounded-full bg-prime transition-all duration-700 ease-out ${
                  stats.primePercent > 0 ? 'progress-glow-prime' : ''
                }`}
                style={{ width: `${stats.primePercent}%` }}
              />
            </div>
          </div>

          {/* Jauge Moitiés Légende */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 xl:gap-2 min-w-0">
              <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-wide xl:tracking-wider text-legend inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <BookOpen className="hidden xl:inline-flex w-3.5 h-3.5 text-legend shrink-0" />
                Moitiés Légende
              </span>
              <span className="text-[11px] xl:text-xs font-mono tabular-nums text-foreground whitespace-nowrap shrink-0">
                <strong className="font-extrabold">
                  <AnimatedCounter value={stats.legendeOwned} />
                </strong>
                <span className="text-muted"> / {stats.legendeTotal}</span>
                <span className="text-muted"> · </span>
                <strong className="text-legend font-bold">
                  <AnimatedCounter value={stats.legendePercent} suffix="%" />
                </strong>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-border/60">
              <div
                className={`h-full rounded-full bg-legend transition-all duration-700 ease-out ${
                  stats.legendePercent > 0 ? 'progress-glow-legend' : ''
                }`}
                style={{ width: `${stats.legendePercent}%` }}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
