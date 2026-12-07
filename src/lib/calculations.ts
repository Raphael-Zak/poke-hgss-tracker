import { CardWithCollection } from '@/types/database';

export interface SalePriceEntry {
  price: number;
  sale_date: string;
  created_at?: string;
}

export function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

/**
 * Reproduit exactement `ROUND(AVG(price)::numeric, 2)` de PostgreSQL (arrondi demi-centime
 * vers le haut sur arithmétique décimale exacte, sans erreur flottante IEEE 754).
 */
export function avgCentsRoundHalfUp(centsQueue: number[]): number {
  const n = centsQueue.length;
  if (n === 0) return 0;
  const sumCents = centsQueue.reduce((sum, c) => sum + c, 0);
  if (sumCents >= 0) {
    return Math.floor((2 * sumCents + n) / (2 * n));
  }
  return -Math.floor((2 * Math.abs(sumCents) + n) / (2 * n));
}

export function compareCreatedAt(a?: string, b?: string): number {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  const tsA = Date.parse(a);
  const tsB = Date.parse(b);
  if (!isNaN(tsA) && !isNaN(tsB) && tsA !== tsB) {
    return tsA - tsB;
  }
  return a.localeCompare(b);
}

function extractIsoDay(rawDate: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(rawDate);
  if (match) return match[1];

  const parsed = new Date(rawDate);
  if (isNaN(parsed.getTime())) return null;

  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calcule la cote actuelle d'une carte selon la règle du trigger SQL
 * `recalculate_card_market_price()` : moyenne arrondie à 2 décimales des 5 ventes
 * les plus récentes (`ORDER BY sale_date DESC, created_at DESC LIMIT 5`),
 * avec repli sur `initialPrice` s'il n'y a aucune vente.
 */
export function computeCurrentMarketPrice(
  sales: SalePriceEntry[],
  initialPrice = 0,
  windowSize = 5
): number {
  const validSales = sales
    .map((entry) => {
      const numericPrice = Number(entry.price);
      const dayIso = extractIsoDay(entry.sale_date);
      if (!Number.isFinite(numericPrice) || !dayIso) return null;
      return {
        dayIso,
        saleDate: entry.sale_date,
        createdAt: entry.created_at,
        priceCents: toCents(numericPrice),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (validSales.length === 0) {
    return toCents(Number(initialPrice || 0)) / 100;
  }

  validSales.sort((a, b) => {
    const dayCmp = b.dayIso.localeCompare(a.dayIso);
    if (dayCmp !== 0) return dayCmp;
    const saleCmp = b.saleDate.localeCompare(a.saleDate);
    if (saleCmp !== 0) return saleCmp;
    return compareCreatedAt(b.createdAt, a.createdAt);
  });

  const latestCents = validSales.slice(0, windowSize).map((s) => s.priceCents);
  return avgCentsRoundHalfUp(latestCents) / 100;
}

export interface LotWeightingCardInput {
  id: string;
  current_market_price: number;
}

export interface LotWeightingParams<TCard extends LotWeightingCardInput> {
  totalLotPrice: number;
  externalRefValue?: number;
  selectedCards: TCard[];
  customOverrides?: Record<string, string>;
  isLotSuspected?: boolean;
}

export interface LotWeightingItem<TCard extends LotWeightingCardInput> {
  card: TCard;
  refPrice: number;
  weightPercent: number;
  autoAllocatedPrice: number;
  finalPrice: number;
  hasOverride: boolean;
}

export interface LotWeightingBreakdown<TCard extends LotWeightingCardInput> {
  totalLotPrice: number;
  externalRefValue: number;
  trackedRefSum: number;
  totalReferenceValue: number;
  isLot: boolean;
  items: LotWeightingItem<TCard>[];
  externalWeightPercent: number;
  externalAllocatedPrice: number;
  sumFinalTracked: number;
}

/**
 * Algorithme de pondération d'un lot multi-cartes au prorata des cotes actuelles,
 * avec gestion d'une part optionnelle « cartes hors-tracker » et surcharges manuelles.
 */
export function computeLotWeightingBreakdown<TCard extends LotWeightingCardInput>({
  totalLotPrice: rawTotalLotPrice,
  externalRefValue: rawExternalRefValue = 0,
  selectedCards,
  customOverrides = {},
  isLotSuspected = false,
}: LotWeightingParams<TCard>): LotWeightingBreakdown<TCard> {
  const totalLotPrice = Math.max(0, Number.isFinite(rawTotalLotPrice) ? rawTotalLotPrice : 0);
  const externalRefValue = Math.max(
    0,
    Number.isFinite(rawExternalRefValue) ? rawExternalRefValue : 0
  );

  const trackedRefSum = selectedCards.reduce(
    (sum, c) => sum + Number(c.current_market_price || 0),
    0
  );

  const totalReferenceValue = trackedRefSum + externalRefValue;
  const isLot = selectedCards.length > 1 || externalRefValue > 0 || isLotSuspected;

  const items = selectedCards.map((card) => {
    const refPrice = Number(card.current_market_price || 0);
    const weight =
      totalReferenceValue > 0
        ? refPrice / totalReferenceValue
        : selectedCards.length > 0
          ? 1 / selectedCards.length
          : 0;

    const autoAllocatedPrice = Number((totalLotPrice * weight).toFixed(2));
    const overrideStr = customOverrides[card.id];
    const hasOverride = overrideStr !== undefined && overrideStr.trim() !== '';
    const finalPrice = hasOverride
      ? Math.max(0, Number((parseFloat(overrideStr.replace(',', '.')) || 0).toFixed(2)))
      : autoAllocatedPrice;

    return {
      card,
      refPrice,
      weightPercent: Number((weight * 100).toFixed(1)),
      autoAllocatedPrice,
      finalPrice,
      hasOverride,
    };
  });

  const externalWeight =
    totalReferenceValue > 0 ? externalRefValue / totalReferenceValue : 0;
  const externalAllocatedPrice = Number((totalLotPrice * externalWeight).toFixed(2));

  const sumFinalTracked = Number(
    items.reduce((sum, item) => sum + item.finalPrice, 0).toFixed(2)
  );

  return {
    totalLotPrice,
    externalRefValue,
    trackedRefSum: Number(trackedRefSum.toFixed(2)),
    totalReferenceValue: Number(totalReferenceValue.toFixed(2)),
    isLot,
    items,
    externalWeightPercent: Number((externalWeight * 100).toFixed(1)),
    externalAllocatedPrice,
    sumFinalTracked,
  };
}

export interface PortfolioStats {
  totalCards: number;
  ownedCount: number;
  missingCount: number;
  globalPercent: number;
  primeTotal: number;
  primeOwned: number;
  primePercent: number;
  primeMarketValue: number;
  ownedPrimeMarketValue: number;
  legendeTotal: number;
  legendeOwned: number;
  legendePercent: number;
  legendeMarketValue: number;
  ownedLegendeMarketValue: number;
  totalSetMarketValue: number;
  ownedMarketValue: number;
  remainingBudget: number;
  valueCoveragePercent: number;
  totalInvested: number;
  investedPrime: number;
  investedLegende: number;
  pnlEuro: number;
  primePnl: number;
  legendPnl: number;
  pnlPercent: number | null;
  pricedOwnedCount: number;
  avgSetPrice: number;
  primeAvgPrice: number;
  primeSharePercent: number;
  legendeAvgPrice: number;
  legendeSharePercent: number;
}

/**
 * Calcule les statistiques financières et de progression du portefeuille
 * (Master Set Prime + Légende, collection personnelle, coût investi et PNL latent).
 */
export function computePortfolioStats(cards: CardWithCollection[]): PortfolioStats {
  const totalCards = cards.length;
  const ownedCards = cards.filter((c) => c.collection?.is_owned);
  const missingCards = cards.filter((c) => !c.collection?.is_owned);

  const ownedCount = ownedCards.length;
  const missingCount = missingCards.length;
  const globalPercent = totalCards > 0 ? Math.round((ownedCount / totalCards) * 100) : 0;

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
    totalSetMarketValue > 0 ? Math.round((ownedMarketValue / totalSetMarketValue) * 100) : 0;

  // PNL calculé uniquement sur les cartes possédées avec un prix d'achat renseigné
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
}

/**
 * Calcule le prix moyen par carte en ignorant les cartes sans cote (`<= 0`).
 * Retourne `null` si aucune carte n'a de cote valide (évite toute division par zéro).
 */
export function computeAverageCardPrice(
  cards: Pick<CardWithCollection, 'current_market_price'>[]
): number | null {
  const pricedCards = cards.filter((c) => Number(c.current_market_price) > 0);
  if (pricedCards.length === 0) return null;
  const total = pricedCards.reduce((sum, c) => sum + Number(c.current_market_price), 0);
  return total / pricedCards.length;
}
