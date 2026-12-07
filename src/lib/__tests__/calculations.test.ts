import { describe, expect, it } from 'vitest';
import {
  computeAverageCardPrice,
  computeCurrentMarketPrice,
  computeLotWeightingBreakdown,
  computePortfolioStats,
} from '@/lib/calculations';
import { CardWithCollection } from '@/types/database';

function makeCard(
  overrides: Partial<CardWithCollection> & { id: string }
): CardWithCollection {
  return {
    name: `Carte ${overrides.id}`,
    category: 'PRIME',
    legend_half: null,
    legend_pair_id: null,
    set_name: 'HeartGold & SoulSilver',
    set_code: 'HGSS',
    card_number: '105/123',
    image_url: '',
    initial_price: 20,
    current_market_price: 20,
    ebay_search_query: '',
    sort_order: 1,
    collection: null,
    price_history: [],
    ...overrides,
  };
}

describe('computeCurrentMarketPrice (moyenne glissante 5 ventes)', () => {
  it('retourne la cote initiale (ou 0 par défaut) lorsqu’il y a 0 vente', () => {
    expect(computeCurrentMarketPrice([], 42.5)).toBe(42.5);
    expect(computeCurrentMarketPrice([])).toBe(0);
  });

  it('calcule la moyenne arrondie au centime (half-up) pour moins de 5 ventes', () => {
    const sales = [
      { price: 10, sale_date: '2026-01-01' },
      { price: 10.01, sale_date: '2026-01-05' },
      { price: 10.01, sale_date: '2026-01-10' },
    ];
    // (1000 + 1001 + 1001) / 3 = 1000.666... -> 1001 centimes = 10.01 €
    expect(computeCurrentMarketPrice(sales, 50)).toBe(10.01);
  });

  it('calcule la moyenne exacte pour exactement 5 ventes', () => {
    const sales = [
      { price: 20, sale_date: '2026-01-01' },
      { price: 30, sale_date: '2026-01-02' },
      { price: 40, sale_date: '2026-01-03' },
      { price: 50, sale_date: '2026-01-04' },
      { price: 60, sale_date: '2026-01-05' },
    ];
    expect(computeCurrentMarketPrice(sales, 10)).toBe(40);
  });

  it('exclut les ventes les plus anciennes au-delà de 5 et respecte le tri par date puis created_at', () => {
    // Données volontairement dans le désordre :
    // Les 2 plus anciennes (500 € et 400 €) doivent être exclues.
    // Sur la même date 2026-02-10, l'entrée la plus récente via created_at prime.
    const sales = [
      { price: 500, sale_date: '2025-12-01', created_at: '2025-12-01T10:00:00Z' },
      { price: 30, sale_date: '2026-02-10', created_at: '2026-02-10T18:00:00Z' },
      { price: 400, sale_date: '2026-01-15', created_at: '2026-01-15T12:00:00Z' },
      { price: 50, sale_date: '2026-02-20', created_at: '2026-02-20T09:00:00Z' },
      { price: 20, sale_date: '2026-02-10', created_at: '2026-02-10T08:00:00Z' },
      { price: 40, sale_date: '2026-02-15', created_at: '2026-02-15T14:00:00Z' },
      { price: 60, sale_date: '2026-02-25', created_at: '2026-02-25T11:00:00Z' },
    ];
    // Top 5 les plus récentes : 60, 50, 40, 30, 20 -> moyenne = 40 €
    expect(computeCurrentMarketPrice(sales, 99)).toBe(40);
  });
});

describe('computeLotWeightingBreakdown (pondération des lots multi-cartes)', () => {
  it('répartit le prix du lot proportionnellement aux cotes de référence', () => {
    const cardA = makeCard({ id: 'card-a', current_market_price: 75 });
    const cardB = makeCard({ id: 'card-b', current_market_price: 25 });

    const result = computeLotWeightingBreakdown({
      totalLotPrice: 80,
      selectedCards: [cardA, cardB],
    });

    expect(result.isLot).toBe(true);
    expect(result.trackedRefSum).toBe(100);
    expect(result.items[0].weightPercent).toBe(75);
    expect(result.items[0].autoAllocatedPrice).toBe(60);
    expect(result.items[1].weightPercent).toBe(25);
    expect(result.items[1].autoAllocatedPrice).toBe(20);
    expect(result.sumFinalTracked).toBe(80);
  });

  it('prend en compte un montant "cartes hors-tracker" dans le prorata', () => {
    const cardA = makeCard({ id: 'card-a', current_market_price: 60 });

    const result = computeLotWeightingBreakdown({
      totalLotPrice: 100,
      externalRefValue: 40,
      selectedCards: [cardA],
    });

    expect(result.isLot).toBe(true);
    expect(result.totalReferenceValue).toBe(100);
    expect(result.items[0].weightPercent).toBe(60);
    expect(result.items[0].autoAllocatedPrice).toBe(60);
    expect(result.externalWeightPercent).toBe(40);
    expect(result.externalAllocatedPrice).toBe(40);
    expect(result.sumFinalTracked).toBe(60);
  });

  it('arrondit les parts au centime et applique une surcharge manuelle sans altérer le calcul auto', () => {
    const cards = [
      makeCard({ id: 'c1', current_market_price: 50 }),
      makeCard({ id: 'c2', current_market_price: 50 }),
      makeCard({ id: 'c3', current_market_price: 50 }),
    ];

    const result = computeLotWeightingBreakdown({
      totalLotPrice: 100,
      selectedCards: cards,
      customOverrides: { c1: '35,50' },
    });

    expect(result.items[0].autoAllocatedPrice).toBe(33.33);
    expect(result.items[0].hasOverride).toBe(true);
    expect(result.items[0].finalPrice).toBe(35.5);
    expect(result.items[1].finalPrice).toBe(33.33);
    expect(result.items[2].finalPrice).toBe(33.33);
    expect(result.sumFinalTracked).toBe(102.16);
  });

  it('gère les cas limites où une ou toutes les cartes du lot n’ont pas encore de cote', () => {
    const pricedCard = makeCard({ id: 'priced', current_market_price: 50 });
    const unpricedCard = makeCard({ id: 'unpriced', current_market_price: 0 });

    // 1 carte cotée + 1 carte sans cote : tout le poids va sur la carte cotée
    const mixed = computeLotWeightingBreakdown({
      totalLotPrice: 40,
      selectedCards: [pricedCard, unpricedCard],
    });
    expect(mixed.items[0].weightPercent).toBe(100);
    expect(mixed.items[0].autoAllocatedPrice).toBe(40);
    expect(mixed.items[1].weightPercent).toBe(0);
    expect(mixed.items[1].autoAllocatedPrice).toBe(0);

    // Toutes les cartes sans cote (et pas de hors-tracker) : répartition égale 50/50
    const unpricedCard2 = makeCard({ id: 'unpriced-2', current_market_price: 0 });
    const allUnpriced = computeLotWeightingBreakdown({
      totalLotPrice: 40,
      selectedCards: [unpricedCard, unpricedCard2],
    });
    expect(allUnpriced.items[0].weightPercent).toBe(50);
    expect(allUnpriced.items[0].autoAllocatedPrice).toBe(20);
    expect(allUnpriced.items[1].weightPercent).toBe(50);
    expect(allUnpriced.items[1].autoAllocatedPrice).toBe(20);
  });
});

describe('computePortfolioStats & computeAverageCardPrice (statistiques de portefeuille)', () => {
  it('calcule la valeur Master Set (Prime + Légende), la valeur collection et les progressions', () => {
    const cards: CardWithCollection[] = [
      makeCard({
        id: 'p1',
        category: 'PRIME',
        current_market_price: 60,
        collection: {
          card_id: 'p1',
          is_owned: true,
          purchase_price: 50,
          purchase_date: '2026-01-10',
          condition: 'Near Mint',
          source_notes: null,
        },
      }),
      makeCard({
        id: 'p2',
        category: 'PRIME',
        current_market_price: 40,
        collection: null,
      }),
      makeCard({
        id: 'l1',
        category: 'LEGENDE',
        legend_half: 'HAUT',
        current_market_price: 100,
        collection: {
          card_id: 'l1',
          is_owned: true,
          purchase_price: 80,
          purchase_date: '2026-01-15',
          condition: 'Excellent',
          source_notes: null,
        },
      }),
    ];

    const stats = computePortfolioStats(cards);
    expect(stats.primeMarketValue).toBe(100);
    expect(stats.legendeMarketValue).toBe(100);
    expect(stats.totalSetMarketValue).toBe(200);
    expect(stats.ownedMarketValue).toBe(160);
    expect(stats.remainingBudget).toBe(40);
    expect(stats.valueCoveragePercent).toBe(80);
    expect(stats.ownedCount).toBe(2);
    expect(stats.totalCards).toBe(3);
    expect(stats.globalPercent).toBe(67);
    expect(stats.primePercent).toBe(50);
    expect(stats.legendePercent).toBe(100);
  });

  it('calcule un PNL latent positif en € et % en ignorant les cartes possédées sans prix d’achat', () => {
    const cards: CardWithCollection[] = [
      makeCard({
        id: 'p1',
        category: 'PRIME',
        current_market_price: 75,
        collection: {
          card_id: 'p1',
          is_owned: true,
          purchase_price: 50,
          purchase_date: null,
          condition: null,
          source_notes: null,
        },
      }),
      makeCard({
        id: 'l1',
        category: 'LEGENDE',
        current_market_price: 125,
        collection: {
          card_id: 'l1',
          is_owned: true,
          purchase_price: 100,
          purchase_date: null,
          condition: null,
          source_notes: null,
        },
      }),
      makeCard({
        id: 'p2-no-cost',
        category: 'PRIME',
        current_market_price: 90,
        collection: {
          card_id: 'p2-no-cost',
          is_owned: true,
          purchase_price: null,
          purchase_date: null,
          condition: null,
          source_notes: null,
        },
      }),
    ];

    const stats = computePortfolioStats(cards);
    expect(stats.pricedOwnedCount).toBe(2);
    expect(stats.totalInvested).toBe(150);
    expect(stats.pnlEuro).toBe(50);
    expect(stats.primePnl).toBe(25);
    expect(stats.legendPnl).toBe(25);
    expect(stats.pnlPercent).toBe(33.3);
  });

  it('calcule un PNL latent négatif en € et %', () => {
    const cards: CardWithCollection[] = [
      makeCard({
        id: 'p1',
        category: 'PRIME',
        current_market_price: 40,
        collection: {
          card_id: 'p1',
          is_owned: true,
          purchase_price: 80,
          purchase_date: null,
          condition: null,
          source_notes: null,
        },
      }),
    ];

    const stats = computePortfolioStats(cards);
    expect(stats.pnlEuro).toBe(-40);
    expect(stats.pnlPercent).toBe(-50);
  });

  it('gère un PNL latent nul et retourne pnlPercent = null si aucun coût investi', () => {
    const evenCard = makeCard({
      id: 'even',
      current_market_price: 50,
      collection: {
        card_id: 'even',
        is_owned: true,
        purchase_price: 50,
        purchase_date: null,
        condition: null,
        source_notes: null,
      },
    });
    const evenStats = computePortfolioStats([evenCard]);
    expect(evenStats.pnlEuro).toBe(0);
    expect(evenStats.pnlPercent).toBe(0);

    const noCostCard = makeCard({
      id: 'no-cost',
      current_market_price: 50,
      collection: {
        card_id: 'no-cost',
        is_owned: true,
        purchase_price: null,
        purchase_date: null,
        condition: null,
        source_notes: null,
      },
    });
    const noCostStats = computePortfolioStats([noCostCard]);
    expect(noCostStats.totalInvested).toBe(0);
    expect(noCostStats.pnlEuro).toBe(0);
    expect(noCostStats.pnlPercent).toBeNull();
  });

  it('calcule le prix moyen par carte en ignorant les cartes sans cote et sans division par zéro', () => {
    expect(computeAverageCardPrice([])).toBeNull();
    expect(
      computeAverageCardPrice([
        { current_market_price: 0 },
        { current_market_price: -5 },
      ])
    ).toBeNull();

    const avg = computeAverageCardPrice([
      { current_market_price: 30 },
      { current_market_price: 0 },
      { current_market_price: 60 },
    ]);
    expect(avg).toBe(45);
  });
});
