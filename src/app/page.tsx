import { supabase } from '@/lib/supabase';
import { Card, CollectionItem, PriceHistoryItem, CardWithCollection } from '@/types/database';
import CatalogClient from '@/components/CatalogClient';

// Force la récupération des données fraîches depuis Supabase à chaque visite
export const dynamic = 'force-dynamic';

async function getCardsWithCollection(): Promise<CardWithCollection[]> {
  // Récupération parallèle des 51 cartes, des informations de ta collection et de l'historique des prix
  const [cardsResult, collectionResult, historyResult] = await Promise.all([
    supabase.from('cards').select('*').order('sort_order', { ascending: true }),
    supabase.from('collection_items').select('*'),
    supabase
      .from('price_history')
      .select('*')
      .order('sale_date', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (cardsResult.error) {
    throw new Error(`Erreur chargement des cartes: ${cardsResult.error.message}`);
  }

  const cards = (cardsResult.data || []) as Card[];
  const collectionItems = (collectionResult.data || []) as CollectionItem[];
  const historyItems = (historyResult.data || []) as PriceHistoryItem[];

  // Association rapide par card_id via des Maps
  const collectionMap = new Map<string, CollectionItem>();
  collectionItems.forEach((item) => {
    collectionMap.set(item.card_id, item);
  });

  const historyMap = new Map<string, PriceHistoryItem[]>();
  historyItems.forEach((item) => {
    const existing = historyMap.get(item.card_id) || [];
    existing.push(item);
    historyMap.set(item.card_id, existing);
  });

  return cards.map((card) => ({
    ...card,
    collection: collectionMap.get(card.id) || null,
    price_history: historyMap.get(card.id) || [],
  }));
}

export default async function HomePage() {
  const cards = await getCardsWithCollection();

  return (
    <main className="w-full max-w-none min-h-screen text-foreground overflow-x-clip">
      <CatalogClient initialCards={cards} />
    </main>
  );
}
