import { supabase } from '@/lib/supabase';
import { Card, CollectionItem, PriceHistoryItem, CardWithCollection } from '@/types/database';
import CatalogClient from '@/components/CatalogClient';
import { Sparkles, ShieldCheck } from 'lucide-react';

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

  // Calcul rapide de la valeur totale du marché des 51 cartes
  const totalMarketValue = cards.reduce(
    (sum, card) => sum + Number(card.current_market_price || 0),
    0
  );

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      {/* Barre de navigation supérieure */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-extrabold text-base sm:text-lg tracking-tight text-white">
                PokéHGSS <span className="text-amber-400">Tracker</span>
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Collection & Cotes FR • 31 Prime & 20 Moitiés Légende
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex flex-col items-end text-xs">
              <span className="text-slate-400">Valeur totale du set (51 cartes)</span>
              <span className="font-bold text-amber-400">{totalMarketValue.toFixed(2)} €</span>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Lecture Publique
            </span>
          </div>
        </div>
      </header>

      {/* Contenu principal */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Bandeau d'introduction */}
        <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-slate-800 p-6">
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Catalogue Officiel Prime & Légende (Bloc HGSS + Anniversaires)
          </h2>
          <p className="text-sm text-slate-400 mt-1 max-w-3xl">
            Suivi en temps réel de la cote française (bon état minimum, non gradées) et de ma collection personnelle.
            Chaque moitié <strong className="text-sky-300">Haut</strong> et{' '}
            <strong className="text-indigo-300">Bas</strong> des 10 duos Légende est suivie individuellement.
          </p>
        </section>

        {/* Catalogue interactif des 51 cartes */}
        <CatalogClient initialCards={cards} />
      </div>
    </main>
  );
}