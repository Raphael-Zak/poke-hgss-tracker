'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  Card,
  CardWithCollection,
  CollectionItem,
  PriceHistoryItem,
} from '@/types/database';
import CardItem from './CardItem';
import DashboardStats from './DashboardStats';
import AdminLoginModal from './AdminLoginModal';
import EditCollectionModal from './EditCollectionModal';
import CardDetailsModal from './CardDetailsModal';
import SalesValidationModal from './SalesValidationModal';
import {
  Search,
  Filter,
  ArrowUpDown,
  Layers,
  Sparkles,
  BookOpen,
  Lock,
  Unlock,
  LogOut,
  Calculator,
} from 'lucide-react';

interface CatalogClientProps {
  initialCards: CardWithCollection[];
}

type CategoryFilter = 'ALL' | 'PRIME' | 'LEGENDE' | 'LEGENDE_HAUT' | 'LEGENDE_BAS';
type OwnershipFilter = 'ALL' | 'OWNED' | 'MISSING';
type SortOption = 'SORT_ORDER' | 'PRICE_DESC' | 'PRICE_ASC' | 'NAME_ASC';

export default function CatalogClient({ initialCards }: CatalogClientProps) {
  // État local des cartes (permet une mise à jour instantanée sans recharger la page)
  const [cards, setCards] = useState<CardWithCollection[]>(initialCards);

  // États des filtres
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('ALL');
  const [selectedSet, setSelectedSet] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('SORT_ORDER');

  // États Administrateur & Modales
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CardWithCollection | null>(null);
  const [detailsCardId, setDetailsCardId] = useState<string | null>(null);
  const [isSalesModalOpen, setIsSalesModalOpen] = useState(false);
  const [manualSaleCard, setManualSaleCard] = useState<CardWithCollection | null>(null);
  const [pendingSalesCount, setPendingSalesCount] = useState<number>(0);

  const detailsCard = useMemo(
    () => (detailsCardId ? cards.find((c) => c.id === detailsCardId) || null : null),
    [cards, detailsCardId]
  );

  // Rechargement des cotes, de l'historique et du compteur du sas depuis Supabase
  const refreshCardsAndHistory = useCallback(async () => {
    const [cardsRes, historyRes, pendingRes] = await Promise.all([
      supabase.from('cards').select('*').order('sort_order', { ascending: true }),
      supabase
        .from('price_history')
        .select('*')
        .order('sale_date', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('pending_scraped_sales')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'PENDING'),
    ]);

    if (!cardsRes.error && cardsRes.data) {
      const freshCards = cardsRes.data as Card[];
      const freshHistory = (historyRes.data || []) as PriceHistoryItem[];
      const historyMap = new Map<string, PriceHistoryItem[]>();
      freshHistory.forEach((h) => {
        const list = historyMap.get(h.card_id) || [];
        list.push(h);
        historyMap.set(h.card_id, list);
      });

      setCards((prevCards) => {
        const collectionMap = new Map<string, CollectionItem | null | undefined>();
        prevCards.forEach((c) => collectionMap.set(c.id, c.collection));

        return freshCards.map((fc) => ({
          ...fc,
          collection: collectionMap.get(fc.id) || null,
          price_history: historyMap.get(fc.id) || [],
        }));
      });
    }

    if (pendingRes.count !== null && pendingRes.count !== undefined) {
      setPendingSalesCount(pendingRes.count);
    }
  }, []);

  // Vérification de la session Supabase Auth au chargement
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const adminActive = !!session?.user;
      setIsAdmin(adminActive);
      setAdminEmail(session?.user?.email ?? null);
      if (adminActive) {
        supabase
          .from('pending_scraped_sales')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'PENDING')
          .then(({ count }) => {
            if (count !== null && count !== undefined) setPendingSalesCount(count);
          });
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const adminActive = !!session?.user;
      setIsAdmin(adminActive);
      setAdminEmail(session?.user?.email ?? null);
      if (adminActive) {
        supabase
          .from('pending_scraped_sales')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'PENDING')
          .then(({ count }) => {
            if (count !== null && count !== undefined) setPendingSalesCount(count);
          });
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setAdminEmail(null);
  };

  // Mise à jour instantanée d'une carte après sauvegarde dans la modale
  const handleCollectionSaved = (updatedItem: CollectionItem) => {
    setCards((prevCards) =>
      prevCards.map((c) =>
        c.id === updatedItem.card_id ? { ...c, collection: updatedItem } : c
      )
    );
  };

  const availableSets = useMemo(() => {
    const sets = new Set(cards.map((c) => c.set_name));
    return Array.from(sets);
  }, [cards]);

  const counts = useMemo(() => {
    const total = cards.length;
    const prime = cards.filter((c) => c.category === 'PRIME').length;
    const legende = cards.filter((c) => c.category === 'LEGENDE').length;
    const owned = cards.filter((c) => c.collection?.is_owned).length;
    const missing = total - owned;
    return { total, prime, legende, owned, missing };
  }, [cards]);

  const filteredCards = useMemo(() => {
    return cards
      .filter((card) => {
        if (searchQuery.trim() !== '') {
          const q = searchQuery.toLowerCase();
          const matchName = card.name.toLowerCase().includes(q);
          const matchNumber = card.card_number.toLowerCase().includes(q);
          const matchSet = card.set_name.toLowerCase().includes(q);
          if (!matchName && !matchNumber && !matchSet) return false;
        }

        if (categoryFilter === 'PRIME' && card.category !== 'PRIME') return false;
        if (categoryFilter === 'LEGENDE' && card.category !== 'LEGENDE') return false;
        if (categoryFilter === 'LEGENDE_HAUT' && card.legend_half !== 'HAUT') return false;
        if (categoryFilter === 'LEGENDE_BAS' && card.legend_half !== 'BAS') return false;

        const isOwned = card.collection?.is_owned ?? false;
        if (ownershipFilter === 'OWNED' && !isOwned) return false;
        if (ownershipFilter === 'MISSING' && isOwned) return false;

        if (selectedSet !== 'ALL' && card.set_name !== selectedSet) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'SORT_ORDER') return a.sort_order - b.sort_order;
        if (sortBy === 'PRICE_DESC')
          return Number(b.current_market_price) - Number(a.current_market_price);
        if (sortBy === 'PRICE_ASC')
          return Number(a.current_market_price) - Number(b.current_market_price);
        if (sortBy === 'NAME_ASC') return a.name.localeCompare(b.name, 'fr');
        return 0;
      });
  }, [cards, searchQuery, categoryFilter, ownershipFilter, selectedSet, sortBy]);

  return (
    <div className="space-y-6">
      {/* Barre de contrôle Administrateur / Visiteur */}
      <div
        className={`p-3.5 px-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 transition-all ${
          isAdmin
            ? 'bg-accent/10 border-accent/40 text-foreground'
            : 'bg-surface backdrop-blur-md border-border text-muted'
        }`}
      >
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          {isAdmin ? (
            <>
              <Unlock className="w-4 h-4 text-accent shrink-0" />
              <span>
                <strong className="text-accent">Mode Administrateur actif</strong> ({adminEmail}) —
                Clique sur n&apos;importe quelle carte pour gérer ta collection.
              </span>
            </>
          ) : (
            <>
              <Lock className="w-4 h-4 text-muted shrink-0" />
              <span>
                Mode <strong className="text-foreground">Consultation publique</strong> (Lecture seule).
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <>
              <button
                onClick={() => {
                  setManualSaleCard(null);
                  setIsSalesModalOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-accent hover:bg-accent/85 text-accent-foreground transition-all flex items-center gap-1.5 shadow-md shadow-accent/10"
              >
                <Calculator className="w-3.5 h-3.5" />
                Sas de Validation & Cotes
                {pendingSalesCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-accent-foreground text-accent">
                    {pendingSalesCount}
                  </span>
                )}
              </button>

              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-foreground/5 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 text-foreground/80 border border-border transition-colors flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Se déconnecter
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsLoginModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-accent/15 hover:bg-accent text-accent hover:text-accent-foreground border border-accent/30 transition-all flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              Connexion Admin
            </button>
          )}
        </div>
      </div>

      {/* Tableau de bord financier et statistiques de progression */}
      <DashboardStats cards={cards} isAdmin={isAdmin} />

      {/* Barre d'outils et de filtres */}
      <div className="p-4 sm:p-5 rounded-2xl bg-surface backdrop-blur-md border border-border shadow-xl space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un Pokémon, un numéro (ex: 110/123, Lugia...)"
              className="w-full pl-10 pr-4 py-2.5 bg-background/60 border border-border rounded-xl text-sm text-foreground placeholder:text-muted focus:outline-none focus:border-accent"
            />
          </div>

          <div className="relative md:col-span-4">
            <Filter className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedSet}
              onChange={(e) => setSelectedSet(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-background/60 border border-border rounded-xl text-sm text-foreground focus:outline-none focus:border-accent"
            >
              <option value="ALL">Toutes les extensions ({availableSets.length})</option>
              {availableSets.map((setName) => (
                <option key={setName} value={setName}>
                  {setName}
                </option>
              ))}
            </select>
          </div>

          <div className="relative md:col-span-3">
            <ArrowUpDown className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full pl-10 pr-4 py-2.5 bg-background/60 border border-border rounded-xl text-sm text-foreground focus:outline-none focus:border-accent"
            >
              <option value="SORT_ORDER">Tri : Ordre officiel du bloc</option>
              <option value="PRICE_DESC">Tri : Cote la plus élevée</option>
              <option value="PRICE_ASC">Tri : Cote la plus basse</option>
              <option value="NAME_ASC">Tri : Ordre alphabétique (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                categoryFilter === 'ALL'
                  ? 'bg-accent text-accent-foreground shadow-sm'
                  : 'bg-foreground/5 text-foreground/80 hover:bg-foreground/10'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Toutes ({counts.total})
            </button>
            <button
              onClick={() => setCategoryFilter('PRIME')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                categoryFilter === 'PRIME'
                  ? 'bg-accent text-accent-foreground shadow-sm'
                  : 'bg-foreground/5 text-foreground/80 hover:bg-foreground/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Prime ({counts.prime})
            </button>
            <button
              onClick={() => setCategoryFilter('LEGENDE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                categoryFilter === 'LEGENDE'
                  ? 'bg-purple-500 text-white shadow-sm'
                  : 'bg-foreground/5 text-foreground/80 hover:bg-foreground/10'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Légende ({counts.legende})
            </button>
            <button
              onClick={() => setCategoryFilter('LEGENDE_HAUT')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                categoryFilter === 'LEGENDE_HAUT'
                  ? 'bg-sky-500 text-sky-950 font-semibold'
                  : 'bg-foreground/5 text-muted hover:bg-foreground/10'
              }`}
            >
              ↑ Moitiés Haut (10)
            </button>
            <button
              onClick={() => setCategoryFilter('LEGENDE_BAS')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                categoryFilter === 'LEGENDE_BAS'
                  ? 'bg-indigo-500 text-white font-semibold'
                  : 'bg-foreground/5 text-muted hover:bg-foreground/10'
              }`}
            >
              ↓ Moitiés Bas (10)
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setOwnershipFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                ownershipFilter === 'ALL'
                  ? 'bg-foreground text-background'
                  : 'bg-foreground/5 text-muted hover:bg-foreground/10'
              }`}
            >
              Tout voir
            </button>
            <button
              onClick={() => setOwnershipFilter('OWNED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                ownershipFilter === 'OWNED'
                  ? 'bg-emerald-500 text-emerald-950'
                  : 'bg-foreground/5 text-emerald-700 dark:text-emerald-400 hover:bg-foreground/10'
              }`}
            >
              Possédées ({counts.owned})
            </button>
            <button
              onClick={() => setOwnershipFilter('MISSING')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                ownershipFilter === 'MISSING'
                  ? 'bg-rose-500 text-white'
                  : 'bg-foreground/5 text-muted hover:bg-foreground/10'
              }`}
            >
              Manquantes ({counts.missing})
            </button>
          </div>
        </div>
      </div>

      {/* Résumé du filtre actif */}
      <div className="flex items-center justify-between text-xs text-muted px-1">
        <span>
          Affichage de <strong className="text-foreground">{filteredCards.length}</strong> carte(s) sur{' '}
          {cards.length}
        </span>
        {(searchQuery || categoryFilter !== 'ALL' || ownershipFilter !== 'ALL' || selectedSet !== 'ALL') && (
          <button
            onClick={() => {
              setSearchQuery('');
              setCategoryFilter('ALL');
              setOwnershipFilter('ALL');
              setSelectedSet('ALL');
            }}
            className="text-accent hover:underline font-medium"
          >
            Réinitialiser tous les filtres
          </button>
        )}
      </div>

      {/* Grille des cartes */}
      {filteredCards.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-surface border border-border text-muted">
          Aucune carte ne correspond à tes critères de recherche.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {filteredCards.map((card) => (
            <CardItem
              key={card.id}
              card={card}
              isAdmin={isAdmin}
              onEdit={(selectedCard) => setEditingCard(selectedCard)}
              onViewDetails={(selectedCard) => setDetailsCardId(selectedCard.id)}
            />
          ))}
        </div>
      )}

      {/* Modale de connexion Admin */}
      <AdminLoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onSuccess={() => setIsAdmin(true)}
      />

      {/* Modale d'édition d'une carte de la collection */}
      <EditCollectionModal
        card={editingCard}
        onClose={() => setEditingCard(null)}
        onSaved={handleCollectionSaved}
      />

      {/* Modale de détails et graphique d'évolution de la cote (Recharts) */}
      <CardDetailsModal
        card={detailsCard}
        isAdmin={isAdmin}
        onClose={() => setDetailsCardId(null)}
        onEditCollection={(selectedCard) => setEditingCard(selectedCard)}
        onAddManualSaleForCard={(selectedCard) => {
          setManualSaleCard(selectedCard);
          setIsSalesModalOpen(true);
        }}
        onHistoryChanged={async () => {
          await refreshCardsAndHistory();
        }}
      />

      {/* Modale Admin : Sas de validation eBay & Pondération des lots */}
      <SalesValidationModal
        isOpen={isSalesModalOpen}
        onClose={() => {
          setIsSalesModalOpen(false);
          setManualSaleCard(null);
        }}
        cards={cards}
        initialManualCard={manualSaleCard}
        onSalesUpdated={refreshCardsAndHistory}
      />
    </div>
  );
}