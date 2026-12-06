import { supabase } from '@/lib/supabase';
import { CardWithCollection, SaleType } from '@/types/database';

export interface GlobalPriceHistoryRow {
  card_id: string;
  price: number;
  sale_date: string;
  sale_type: SaleType;
  created_at?: string;
}

export interface GlobalMarketPoint {
  chartKey: string;
  dateIso: string | null;
  timestamp: number | null;
  dateLabel: string;
  fullDate: string;
  isInitialReference: boolean;
  total: number;
  prime: number;
  legend: number;
  owned: number;
  salesCount: number;
}

const PAGE_SIZE = 1000;

let cachedHistory: GlobalPriceHistoryRow[] | null = null;
let inflightRequest: Promise<GlobalPriceHistoryRow[]> | null = null;

/**
 * Invalide le cache client de l'historique global (à appeler après ajout/suppression de vente).
 */
export function invalidateGlobalPriceHistoryCache(): void {
  cachedHistory = null;
  inflightRequest = null;
}

/**
 * Charge l'historique global `price_history` à la demande (colonnes minimales, tri chronologique).
 * Utilise un cache mémoire côté client + déduplication des requêtes simultanées.
 */
export async function fetchGlobalPriceHistory(): Promise<GlobalPriceHistoryRow[]> {
  if (cachedHistory !== null) {
    return cachedHistory;
  }

  if (inflightRequest !== null) {
    return inflightRequest;
  }

  inflightRequest = (async () => {
    const allRows: GlobalPriceHistoryRow[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from('price_history')
        .select('card_id, price, sale_date, sale_type, created_at')
        .order('sale_date', { ascending: true })
        .order('created_at', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error) {
        throw new Error(`Impossible de charger l'historique global : ${error.message}`);
      }

      const batch = (data || []) as GlobalPriceHistoryRow[];
      allRows.push(...batch);

      if (batch.length < PAGE_SIZE) {
        break;
      }

      from += PAGE_SIZE;
    }

    cachedHistory = allRows;
    return allRows;
  })().finally(() => {
    inflightRequest = null;
  });

  return inflightRequest;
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

function parseIsoDayToTimestamp(dayIso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayIso);
  if (!match) return new Date(dayIso).getTime();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
}

function formatDayShortFr(dayIso: string): string {
  const ts = parseIsoDayToTimestamp(dayIso);
  if (isNaN(ts)) return dayIso;
  return new Date(ts).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
}

function formatDayFullFr(dayIso: string): string {
  const ts = parseIsoDayToTimestamp(dayIso);
  if (isNaN(ts)) return dayIso;
  return new Date(ts).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

/**
 * Reproduit exactement `ROUND(AVG(price)::numeric, 2)` de PostgreSQL (arrondi demi-centime
 * vers le haut sur arithmétique décimale exacte, sans erreur flottante IEEE 754).
 */
function avgCentsRoundHalfUp(centsQueue: number[]): number {
  const n = centsQueue.length;
  if (n === 0) return 0;
  const sumCents = centsQueue.reduce((sum, c) => sum + c, 0);
  if (sumCents >= 0) {
    return Math.floor((2 * sumCents + n) / (2 * n));
  }
  return -Math.floor((2 * Math.abs(sumCents) + n) / (2 * n));
}

function compareCreatedAt(a?: string, b?: string): number {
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

/**
 * Reconstruit la série temporelle journalière de valorisation globale du Master Set (52 cartes),
 * des cartes Prime (32), des moitiés Légende (20) et de la collection personnelle.
 *
 * Règle métier identique au trigger SQL `recalculate_card_market_price()` :
 * à chaque date `YYYY-MM-DD`, la cote d'une carte est la moyenne des 5 dernières entrées
 * `price_history` jusqu'à cette date incluse, sinon sa `initial_price`.
 */
export function buildGlobalMarketSeries(
  cards: CardWithCollection[],
  historyRows: GlobalPriceHistoryRow[]
): GlobalMarketPoint[] {
  if (cards.length === 0) return [];

  const cardById = new Map<string, CardWithCollection>();
  cards.forEach((card) => cardById.set(card.id, card));

  // Normalisation et tri chronologique strict (sale_date ASC, created_at ASC)
  const normalizedRows = historyRows
    .map((row) => {
      const dayIso = extractIsoDay(row.sale_date);
      if (!dayIso || !cardById.has(row.card_id)) return null;
      return {
        ...row,
        dayIso,
        numericPrice: Number(row.price),
        priceCents: toCents(Number(row.price)),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null && !isNaN(row.numericPrice))
    .sort((a, b) => {
      const dayCmp = a.dayIso.localeCompare(b.dayIso);
      if (dayCmp !== 0) return dayCmp;
      const saleCmp = a.sale_date.localeCompare(b.sale_date);
      if (saleCmp !== 0) return saleCmp;
      return compareCreatedAt(a.created_at, b.created_at);
    });

  // Calcul des totaux de référence initiaux en centimes entiers (basés sur initial_price de chaque carte)
  let initialTotalCents = 0;
  let initialPrimeCents = 0;
  let initialLegendCents = 0;
  let initialOwnedCents = 0;

  for (const card of cards) {
    const initCents = toCents(Number(card.initial_price || 0));
    initialTotalCents += initCents;
    if (card.category === 'PRIME') {
      initialPrimeCents += initCents;
    } else {
      initialLegendCents += initCents;
    }
    if (card.collection?.is_owned) {
      initialOwnedCents += initCents;
    }
  }

  // Dates distinctes ayant au moins une vente validée (hors MANUAL_INIT)
  const validatedSalesCountByDay = new Map<string, number>();
  for (const row of normalizedRows) {
    if (row.sale_type !== 'MANUAL_INIT') {
      validatedSalesCountByDay.set(row.dayIso, (validatedSalesCountByDay.get(row.dayIso) || 0) + 1);
    }
  }

  const validatedDays = Array.from(validatedSalesCountByDay.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  const points: GlobalMarketPoint[] = [];

  // Point initial de référence avant la première vente validée
  const firstValidatedDay = validatedDays[0] ?? null;
  const initialTimestamp = firstValidatedDay
    ? parseIsoDayToTimestamp(firstValidatedDay) - 86_400_000
    : null;

  points.push({
    chartKey: 'initial-reference',
    dateIso: null,
    timestamp: initialTimestamp,
    dateLabel: 'Initial',
    fullDate: 'Cote initiale de référence',
    isInitialReference: true,
    total: initialTotalCents / 100,
    prime: initialPrimeCents / 100,
    legend: initialLegendCents / 100,
    owned: initialOwnedCents / 100,
    salesCount: 0,
  });

  if (validatedDays.length === 0) {
    return points;
  }

  // Suivi incrémental de la fenêtre glissante (max 5 dernières entrées en centimes) pour chaque carte
  const recentCentsByCard = new Map<string, number[]>();
  let rowCursor = 0;

  validatedDays.forEach((dayIso, idx) => {
    while (rowCursor < normalizedRows.length && normalizedRows[rowCursor].dayIso <= dayIso) {
      const row = normalizedRows[rowCursor];
      let queue = recentCentsByCard.get(row.card_id);
      if (!queue) {
        queue = [];
        recentCentsByCard.set(row.card_id, queue);
      }
      queue.push(row.priceCents);
      if (queue.length > 5) {
        queue.shift();
      }
      rowCursor += 1;
    }

    let dayTotalCents = 0;
    let dayPrimeCents = 0;
    let dayLegendCents = 0;
    let dayOwnedCents = 0;

    for (const card of cards) {
      const queue = recentCentsByCard.get(card.id);
      const cardPriceCents =
        queue && queue.length > 0
          ? avgCentsRoundHalfUp(queue)
          : toCents(Number(card.initial_price || 0));

      dayTotalCents += cardPriceCents;
      if (card.category === 'PRIME') {
        dayPrimeCents += cardPriceCents;
      } else {
        dayLegendCents += cardPriceCents;
      }
      if (card.collection?.is_owned) {
        dayOwnedCents += cardPriceCents;
      }
    }

    points.push({
      chartKey: `day-${idx + 1}-${dayIso}`,
      dateIso: dayIso,
      timestamp: parseIsoDayToTimestamp(dayIso),
      dateLabel: formatDayShortFr(dayIso),
      fullDate: formatDayFullFr(dayIso),
      isInitialReference: false,
      total: dayTotalCents / 100,
      prime: dayPrimeCents / 100,
      legend: dayLegendCents / 100,
      owned: dayOwnedCents / 100,
      salesCount: validatedSalesCountByDay.get(dayIso) || 0,
    });
  });

  return points;
}
