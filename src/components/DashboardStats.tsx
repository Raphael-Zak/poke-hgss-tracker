'use client';

import { useMemo, useState } from 'react';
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
  ChevronDown,
} from 'lucide-react';

interface DashboardStatsProps {
  cards: CardWithCollection[];
  isAdmin: boolean;
}

export default function DashboardStats({ cards, isAdmin }: DashboardStatsProps) {
  const [isMobileAdminExpanded, setIsMobileAdminExpanded] = useState(false);

  const stats = useMemo(() => {
    const totalCards = cards.length;
    const ownedCards = cards.filter((c) => c.collection?.is_owned);
    const missingCards = cards.filter((c) => !c.collection?.is_owned);

    // Progression globale
    const ownedCount = ownedCards.length;
    const missingCount = missingCards.length;
    const globalPercent = totalCards > 0 ? Math.round((ownedCount / totalCards) * 100) : 0;

    // Progression & sous-totaux Prime (31 cartes)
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

    const pnlEuro = Number((marketValueForPnl - totalInvested).toFixed(2));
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
      {/* Ligne 1 (pleine largeur) : Valeur Totale · Master Set (51) + moyenne par carte */}
      <div className="pb-2.5 border-b border-border/60">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-accent-tertiary truncate">
            Valeur Totale · Master Set ({stats.totalCards})
          </span>
          <Trophy className="w-3.5 h-3.5 text-accent shrink-0" />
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

      {/* Ligne 2 : Prime (31) et Légende (20) côte à côte avec séparateur vertical discret */}
      <div className="grid grid-cols-2 divide-x divide-border/60">
        <div className="pr-3 min-w-0 space-y-0.5">
          <div className="flex items-center gap-1 text-prime">
            <Sparkles className="w-3 h-3 shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider truncate">
              Prime ({stats.primeTotal})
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
              Légende ({stats.legendeTotal})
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
    <section
      aria-label="Tableau de bord financier et progression"
      className="relative w-full max-w-none rounded-3xl bg-surface/45 backdrop-blur-xl border border-border/60 px-4 py-3.5 md:px-8 md:py-7 overflow-hidden"
    >
      {/* Halos d'ambiance organiques subtils */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-accent/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-1/4 w-72 h-72 rounded-full bg-prime/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-legend/10 blur-3xl"
      />

      {isAdmin ? (
        /* ==================== MODE ADMINISTRATEUR ==================== */
        <>
          {/* Mobile (< md) : Bandeau marché compact « 1 + 2 » + Accordéon dépliable pour les stats privées */}
          <div className="relative md:hidden">
            {mobileMarketBanner}

            <button
              type="button"
              onClick={() => setIsMobileAdminExpanded((prev) => !prev)}
              aria-expanded={isMobileAdminExpanded}
              className="mt-2.5 pt-2.5 border-t border-border/60 w-full flex items-center justify-between gap-2 text-xs font-bold text-foreground hover:text-accent active:scale-[0.99] transition-all"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Lock className="w-3 h-3 text-accent shrink-0" />
                <span>
                  Ma collection &amp; PNL ({stats.ownedCount} / {stats.totalCards})
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-muted shrink-0 transition-transform duration-300 ease-out ${
                  isMobileAdminExpanded ? 'rotate-180 text-accent' : ''
                }`}
              />
            </button>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                isMobileAdminExpanded
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="pt-3 mt-2.5 border-t border-border/60 space-y-3">
                  {/* Valeur de ma collection & Coût total investi côte à côte */}
                  <div className="grid grid-cols-2 divide-x divide-border/60">
                    <div className="pr-3 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-accent truncate">
                          Ma Collection
                        </span>
                        <Coins className="w-3.5 h-3.5 text-accent/80 shrink-0" />
                      </div>
                      <p className="text-base sm:text-lg font-extrabold font-mono tracking-tight text-accent whitespace-nowrap">
                        <AnimatedCounter value={stats.ownedMarketValue} decimals={2} suffix=" €" />
                      </p>
                      <p className="text-[10px] text-muted font-mono truncate">
                        <strong className="text-accent font-semibold">
                          <AnimatedCounter value={stats.valueCoveragePercent} suffix="%" />
                        </strong>{' '}
                        du set
                      </p>
                    </div>

                    <div className="pl-3 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-accent truncate">
                          Coût Investi
                        </span>
                        <Wallet className="w-3.5 h-3.5 text-accent/80 shrink-0" />
                      </div>
                      <p className="text-base sm:text-lg font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
                        <AnimatedCounter value={stats.totalInvested} decimals={2} suffix=" €" />
                      </p>
                      <p className="text-[10px] text-muted font-mono truncate">
                        {stats.pricedOwnedCount} / {stats.ownedCount} pricée
                        {stats.ownedCount > 1 ? 's' : ''}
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

                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="truncate">
                        Reste à acquérir ({stats.missingCount} cartes)
                      </span>
                      <span className="font-semibold font-mono text-foreground shrink-0 whitespace-nowrap">
                        <AnimatedCounter value={stats.remainingBudget} decimals={2} suffix=" €" />
                      </span>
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
                        <span className="font-mono font-bold text-foreground whitespace-nowrap">
                          {stats.ownedCount}/{stats.totalCards}{' '}
                          <span className="text-accent">({stats.globalPercent}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-foreground/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-accent to-accent-secondary transition-all duration-700 ease-out"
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
                        <span className="font-mono font-bold text-foreground whitespace-nowrap">
                          {stats.primeOwned}/{stats.primeTotal}{' '}
                          <span className="text-prime">({stats.primePercent}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-foreground/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-prime to-prime/70 transition-all duration-700 ease-out"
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
                        <span className="font-mono font-bold text-foreground whitespace-nowrap">
                          {stats.legendeOwned}/{stats.legendeTotal}{' '}
                          <span className="text-legend">({stats.legendePercent}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-foreground/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-legend to-legend/70 transition-all duration-700 ease-out"
                          style={{ width: `${stats.legendePercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop (md: et plus) : Tableau de bord Admin complet toujours déplié */}
          <div className="hidden md:block relative space-y-6">
          {/* Bandeau supérieur : Hero Master Set + 3 KPIs Privés avec séparateurs hairlines 1x4 (mobile), 2x2 (md/lg) et 4x1 (xl) */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12">
            {/* Colonne 1 : Hero Valeur Totale Estimée + Sous-totaux Prime / Légende */}
            <div className="xl:col-span-3 pb-5 md:pb-6 xl:pb-0 md:pr-6 border-b xl:border-b-0 md:border-r border-border/60 flex flex-col justify-between space-y-3 min-w-0">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-accent-tertiary block truncate">
                  Valeur Totale Estimée • Master Set ({stats.totalCards})
                </span>
                <div className="mt-1.5 flex items-baseline gap-3 flex-wrap">
                  <p className="text-2xl sm:text-3xl 2xl:text-4xl font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
                    <AnimatedCounter value={stats.totalSetMarketValue} decimals={2} suffix=" €" />
                  </p>
                </div>
              </div>

              {/* Deux sous-totaux séparés et colorés : Prime (31) et Légende (20) */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-prime/15 text-prime border border-prime/30 whitespace-nowrap">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>Prime ({stats.primeTotal}) :</span>
                  <strong className="font-mono font-extrabold">
                    <AnimatedCounter value={stats.primeMarketValue} decimals={2} suffix=" €" />
                  </strong>
                </span>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-legend/15 text-legend border border-legend/30 whitespace-nowrap">
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span>Légende ({stats.legendeTotal}) :</span>
                  <strong className="font-mono font-extrabold">
                    <AnimatedCounter value={stats.legendeMarketValue} decimals={2} suffix=" €" />
                  </strong>
                </span>
              </div>

              <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2 text-xs text-muted">
                <span className="truncate">Reste à acquérir ({stats.missingCount} cartes)</span>
                <span className="font-semibold font-mono text-foreground shrink-0 whitespace-nowrap">
                  <AnimatedCounter value={stats.remainingBudget} decimals={2} suffix=" €" />
                </span>
              </div>
            </div>

            {/* Colonne 2 : Valeur de ma Collection + Sous-ligne répartition Prime / Légende */}
            <div className="xl:col-span-3 py-5 md:py-0 md:pb-6 xl:pb-0 md:pl-6 xl:px-6 border-b xl:border-b-0 xl:border-r border-border/60 flex flex-col justify-between space-y-3 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5 truncate">
                    <Lock className="w-3 h-3 shrink-0" />
                    Valeur de ma Collection
                  </span>
                  <Coins className="w-4 h-4 text-accent/80 shrink-0" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-accent whitespace-nowrap">
                    <AnimatedCounter value={stats.ownedMarketValue} decimals={2} suffix=" €" />
                  </p>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/15 text-accent border border-accent/25 whitespace-nowrap">
                    <AnimatedCounter value={stats.valueCoveragePercent} suffix="%" /> du set
                  </span>
                </div>
              </div>

              {/* Sous-ligne discrète de répartition Prime / Légende possédées */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span className="text-prime font-medium whitespace-nowrap">
                  Prime :{' '}
                  <strong className="font-mono font-bold">
                    <AnimatedCounter value={stats.ownedPrimeMarketValue} decimals={2} suffix=" €" />
                  </strong>
                </span>
                <span className="text-border">·</span>
                <span className="text-legend font-medium whitespace-nowrap">
                  Légende :{' '}
                  <strong className="font-mono font-bold">
                    <AnimatedCounter
                      value={stats.ownedLegendeMarketValue}
                      decimals={2}
                      suffix=" €"
                    />
                  </strong>
                </span>
              </div>

              <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2 text-xs text-muted">
                <span className="truncate">Cartes possédées</span>
                <span className="font-semibold font-mono text-foreground shrink-0 whitespace-nowrap">
                  <AnimatedCounter value={stats.ownedCount} /> / {stats.totalCards}
                </span>
              </div>
            </div>

            {/* Colonne 3 : Coût Total Investi + Sous-ligne répartition Prime / Légende */}
            <div className="xl:col-span-3 py-5 md:py-0 md:pt-6 xl:pt-0 md:pr-6 xl:px-6 border-b md:border-b-0 md:border-r border-border/60 flex flex-col justify-between space-y-3 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1.5 truncate">
                    <Lock className="w-3 h-3 shrink-0" />
                    Coût Total Investi
                  </span>
                  <Wallet className="w-4 h-4 text-accent/80 shrink-0" />
                </div>
                <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
                  <AnimatedCounter value={stats.totalInvested} decimals={2} suffix=" €" />
                </p>
              </div>

              {/* Sous-ligne discrète de répartition Prime / Légende investis */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span className="text-prime font-medium whitespace-nowrap">
                  Prime :{' '}
                  <strong className="font-mono font-bold">
                    <AnimatedCounter value={stats.investedPrime} decimals={2} suffix=" €" />
                  </strong>
                </span>
                <span className="text-border">·</span>
                <span className="text-legend font-medium whitespace-nowrap">
                  Légende :{' '}
                  <strong className="font-mono font-bold">
                    <AnimatedCounter value={stats.investedLegende} decimals={2} suffix=" €" />
                  </strong>
                </span>
              </div>

              <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2 text-xs text-muted">
                <span className="truncate">Fiches pricées</span>
                <span className="font-semibold font-mono text-foreground shrink-0 whitespace-nowrap">
                  <AnimatedCounter value={stats.pricedOwnedCount} /> / {stats.ownedCount}
                </span>
              </div>
            </div>

            {/* Colonne 4 : PNL Latent (€ et %) */}
            <div className="xl:col-span-3 pt-5 md:pt-6 xl:pt-0 md:pl-6 flex flex-col justify-between space-y-3 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 truncate ${
                      isPositivePnl ? 'text-accent' : 'text-negative'
                    }`}
                  >
                    <Lock className="w-3 h-3 shrink-0" />
                    PNL Latent
                  </span>
                  {isPositivePnl ? (
                    <TrendingUp className="w-4 h-4 text-accent shrink-0" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-negative shrink-0" />
                  )}
                </div>

                <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                  <p
                    className={`text-2xl sm:text-3xl font-extrabold font-mono tracking-tight whitespace-nowrap ${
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
                      className={`px-2 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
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
                <span className="text-[11px] text-muted block mt-1 truncate">
                  Plus/Moins-value sur portefeuille
                </span>
              </div>

              <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2 text-xs text-muted">
                <span className="truncate">Base de calcul</span>
                <span className="font-semibold font-mono text-foreground shrink-0 whitespace-nowrap">
                  {stats.pricedOwnedCount} carte{stats.pricedOwnedCount > 1 ? 's' : ''} pricée
                  {stats.pricedOwnedCount > 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Bande horizontale légère des 3 jauges Master Set */}
          <div className="pt-5 border-t border-border/60 grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-border/60">
            {/* Jauge Globale */}
            <div className="space-y-2 pb-4 lg:pb-0 lg:pr-7">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-accent shrink-0" />
                  Progression Globale
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-extrabold font-mono text-foreground whitespace-nowrap">
                    <AnimatedCounter value={stats.ownedCount} />{' '}
                    <span className="text-muted font-normal">/ {stats.totalCards}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent/15 text-accent border border-accent/25">
                    <AnimatedCounter value={stats.globalPercent} suffix="%" />
                  </span>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-foreground/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent to-accent-secondary transition-all duration-700 ease-out"
                  style={{ width: `${stats.globalPercent}%` }}
                />
              </div>
            </div>

            {/* Jauge Cartes Prime */}
            <div className="space-y-2 py-4 lg:py-0 lg:px-7">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-prime flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-prime shrink-0" />
                  Cartes Prime
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-extrabold font-mono text-foreground whitespace-nowrap">
                    <AnimatedCounter value={stats.primeOwned} />{' '}
                    <span className="text-muted font-normal">/ {stats.primeTotal}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-prime/15 text-prime border border-prime/30">
                    <AnimatedCounter value={stats.primePercent} suffix="%" />
                  </span>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-foreground/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-prime to-prime/70 transition-all duration-700 ease-out"
                  style={{ width: `${stats.primePercent}%` }}
                />
              </div>
            </div>

            {/* Jauge Moitiés Légende */}
            <div className="space-y-2 pt-4 lg:pt-0 lg:pl-7">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-legend flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-legend shrink-0" />
                  Moitiés Légende
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-extrabold font-mono text-foreground whitespace-nowrap">
                    <AnimatedCounter value={stats.legendeOwned} />{' '}
                    <span className="text-muted font-normal">/ {stats.legendeTotal}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-legend/15 text-legend border border-legend/30">
                    <AnimatedCounter value={stats.legendePercent} suffix="%" />
                  </span>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-foreground/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-legend to-legend/70 transition-all duration-700 ease-out"
                  style={{ width: `${stats.legendePercent}%` }}
                />
              </div>
            </div>
          </div>
          </div>
        </>
      ) : (
        /* ==================== MODE VISITEUR PUBLIC ==================== */
        <>
          {/* Mobile (< md) : Bandeau marché compact « 1 + 2 » */}
          <div className="relative md:hidden">{mobileMarketBanner}</div>

          {/* Desktop (md: et plus) : Vitrine Marché 3 Colonnes */}
          <div className="hidden md:grid relative grid-cols-3 divide-x divide-border">
          {/* Colonne 1 : Valeur Totale · Master Set */}
          <div className="pb-5 md:pb-0 md:pr-7 flex flex-col justify-between space-y-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-accent-tertiary truncate">
                Valeur Totale • Master Set ({stats.totalCards} cartes)
              </span>
              <Trophy className="w-4 h-4 text-accent shrink-0" />
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight text-foreground whitespace-nowrap">
              <AnimatedCounter value={stats.totalSetMarketValue} decimals={2} suffix=" €" />
            </p>
            <p className="text-xs text-muted font-mono whitespace-nowrap">
              Moyenne :{' '}
              <strong className="text-foreground/90 font-semibold">
                <AnimatedCounter value={stats.avgSetPrice} decimals={2} suffix=" €" />
              </strong>{' '}
              / carte
            </p>
          </div>

          {/* Colonne 2 : Valeur · Cartes Prime */}
          <div className="py-5 md:py-0 md:px-7 flex flex-col justify-between space-y-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-prime truncate">
                Valeur • Cartes Prime ({stats.primeTotal} cartes)
              </span>
              <Sparkles className="w-4 h-4 text-prime shrink-0" />
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight text-prime whitespace-nowrap">
              <AnimatedCounter value={stats.primeMarketValue} decimals={2} suffix=" €" />
            </p>
            <p className="text-xs text-muted font-mono whitespace-nowrap">
              <strong className="text-prime font-semibold">
                <AnimatedCounter value={stats.primeSharePercent} suffix="%" />
              </strong>{' '}
              du set · Moy.{' '}
              <strong className="text-foreground/90 font-semibold">
                <AnimatedCounter value={stats.primeAvgPrice} decimals={2} suffix=" €" />
              </strong>
            </p>
          </div>

          {/* Colonne 3 : Valeur · Moitiés Légende */}
          <div className="pt-5 md:pt-0 md:pl-7 flex flex-col justify-between space-y-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-legend truncate">
                Valeur • Moitiés Légende ({stats.legendeTotal} cartes)
              </span>
              <BookOpen className="w-4 h-4 text-legend shrink-0" />
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight text-legend whitespace-nowrap">
              <AnimatedCounter value={stats.legendeMarketValue} decimals={2} suffix=" €" />
            </p>
            <p className="text-xs text-muted font-mono whitespace-nowrap">
              <strong className="text-legend font-semibold">
                <AnimatedCounter value={stats.legendeSharePercent} suffix="%" />
              </strong>{' '}
              du set · Moy.{' '}
              <strong className="text-foreground/90 font-semibold">
                <AnimatedCounter value={stats.legendeAvgPrice} decimals={2} suffix=" €" />
              </strong>
            </p>
          </div>
          </div>
        </>
      )}
    </section>
  );
}
