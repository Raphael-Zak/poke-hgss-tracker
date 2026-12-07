'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { supabase } from '@/lib/supabase';
import { invalidateGlobalPriceHistoryCache } from '@/lib/globalHistory';
import {
  Card,
  CardWithCollection,
  CollectionItem,
  PriceHistoryItem,
} from '@/types/database';
import CardItem from './CardItem';
import DashboardStats from './DashboardStats';
import FilterSelect from './FilterSelect';
import { ThemeToggle } from './ThemeToggle';

const AdminLoginModal = dynamic(() => import('./AdminLoginModal'), { ssr: false });
const EditCollectionModal = dynamic(() => import('./EditCollectionModal'), { ssr: false });
const CardDetailsModal = dynamic(() => import('./CardDetailsModal'), { ssr: false });
const SalesValidationModal = dynamic(() => import('./SalesValidationModal'), { ssr: false });
const GlobalMarketModal = dynamic(() => import('./GlobalMarketModal'), { ssr: false });
import {
  Search,
  Filter,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Layers,
  Sparkles,
  BookOpen,
  Lock,
  LogOut,
  Calculator,
  PanelLeftOpen,
  SlidersHorizontal,
  X,
  RotateCcw,
  LayoutGrid,
  Clock,
  Contrast,
} from 'lucide-react';

interface CatalogClientProps {
  initialCards: CardWithCollection[];
}

type CategoryFilter = 'ALL' | 'PRIME' | 'LEGENDE' | 'LEGENDE_HAUT' | 'LEGENDE_BAS';
type OwnershipFilter = 'ALL' | 'OWNED' | 'MISSING';
type SortOption =
  | 'SORT_ORDER'
  | 'PURCHASE_DATE_DESC'
  | 'PRICE_DESC'
  | 'PRICE_ASC'
  | 'NAME_ASC'
  | 'SALE_DATE_DESC'
  | 'SALE_DATE_ASC';

type DesktopCols = 5 | 6 | 7 | 8;
type EffectiveCols = 2 | 3 | 4 | 5 | 6 | 7 | 8;

const VALID_CATEGORY_FILTERS = new Set<CategoryFilter>([
  'ALL',
  'PRIME',
  'LEGENDE',
  'LEGENDE_HAUT',
  'LEGENDE_BAS',
]);
const VALID_OWNERSHIP_FILTERS = new Set<OwnershipFilter>(['ALL', 'OWNED', 'MISSING']);
const VALID_SORT_OPTIONS = new Set<SortOption>([
  'SORT_ORDER',
  'PURCHASE_DATE_DESC',
  'PRICE_DESC',
  'PRICE_ASC',
  'NAME_ASC',
  'SALE_DATE_DESC',
  'SALE_DATE_ASC',
]);

const DESKTOP_COLS_STORAGE_KEY = 'poke-hgss-desktop-cols';
const DIM_MISSING_STORAGE_KEY = 'poke-hgss-dim-missing';
const MIN_CARD_WIDTH_PX = 180;
const GRID_GAP_X_PX = 28;

const EFFECTIVE_GRID_COLS_CLASSES: Record<EffectiveCols, string> = {
  2: 'grid-cols-3 mobile-landscape:grid-cols-5',
  3: 'grid-cols-3 sm:grid-cols-3 mobile-landscape:grid-cols-5',
  4: 'grid-cols-3 sm:grid-cols-3 md:grid-cols-4 mobile-landscape:grid-cols-5',
  5: 'grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 mobile-landscape:grid-cols-5',
  6: 'grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 mobile-landscape:grid-cols-5',
  7: 'grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 mobile-landscape:grid-cols-5',
  8: 'grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 mobile-landscape:grid-cols-5',
};

/**
 * Calcule le nombre maximal de colonnes pouvant tenir dans la largeur actuelle de la galerie
 * sans jamais faire descendre une carte sous ~180px de large.
 */
function computeMaxAllowedCols(galleryWidth: number): EffectiveCols {
  if (galleryWidth <= 0) return 6;
  const rawMax = Math.floor((galleryWidth + GRID_GAP_X_PX) / (MIN_CARD_WIDTH_PX + GRID_GAP_X_PX));
  const clamped = Math.max(2, Math.min(8, rawMax));
  return clamped as EffectiveCols;
}

function normalizeSearchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getLatestValidatedSaleTimestamp(card: CardWithCollection): number | null {
  const history = card.price_history || [];
  if (history.length === 0) return null;
  let maxTime = -Infinity;
  for (const item of history) {
    const t = new Date(item.sale_date).getTime();
    if (!isNaN(t) && t > maxTime) {
      maxTime = t;
    }
  }
  return maxTime === -Infinity ? null : maxTime;
}

function getPurchaseDateTimestamp(card: CardWithCollection): number | null {
  const raw = card.collection?.purchase_date;
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  const time = match
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(raw).getTime();
  return isNaN(time) ? null : time;
}

function formatPurchaseDateFr(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function CatalogClient({ initialCards }: CatalogClientProps) {
  // État local des cartes (permet une mise à jour instantanée sans recharger la page)
  const [cards, setCards] = useState<CardWithCollection[]>(initialCards);

  // États des filtres (synchronisés avec l'URL via searchParams)
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('ALL');
  const [selectedSet, setSelectedSet] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('SORT_ORDER');
  const [isUrlHydrated, setIsUrlHydrated] = useState(false);

  // États Administrateur & Modales
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CardWithCollection | null>(null);
  const [detailsCardId, setDetailsCardId] = useState<string | null>(null);
  const [isSalesModalOpen, setIsSalesModalOpen] = useState(false);
  const [isGlobalHistoryOpen, setIsGlobalHistoryOpen] = useState(false);
  const [manualSaleCard, setManualSaleCard] = useState<CardWithCollection | null>(null);
  const [pendingSalesCount, setPendingSalesCount] = useState<number>(0);

  // Initialisation hydratation-safe des filtres et de la carte ouverte depuis l'URL (?q=&ext=&cat=&owned=&sort=&card=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const validSetNames = new Set(initialCards.map((c) => c.set_name));

    const qParam = params.get('q') ?? '';
    const extParam = params.get('ext');
    const catParam = params.get('cat') as CategoryFilter | null;
    const ownedParam = params.get('owned') as OwnershipFilter | null;
    const sortParam = params.get('sort') as SortOption | null;
    const cardParam = params.get('card');

    const nextExt = extParam && validSetNames.has(extParam) ? extParam : 'ALL';
    const nextCat = catParam && VALID_CATEGORY_FILTERS.has(catParam) ? catParam : 'ALL';
    const nextOwned = ownedParam && VALID_OWNERSHIP_FILTERS.has(ownedParam) ? ownedParam : 'ALL';
    const nextSort = sortParam && VALID_SORT_OPTIONS.has(sortParam) ? sortParam : 'SORT_ORDER';
    const matchedCard = cardParam ? initialCards.find((c) => c.id === cardParam) : null;

    const rafId = requestAnimationFrame(() => {
      if (qParam) setSearchQuery(qParam);
      if (nextExt !== 'ALL') setSelectedSet(nextExt);
      if (nextCat !== 'ALL') setCategoryFilter(nextCat);
      if (nextOwned !== 'ALL') setOwnershipFilter(nextOwned);
      if (nextSort !== 'SORT_ORDER') setSortBy(nextSort);
      if (matchedCard) setDetailsCardId(matchedCard.id);
      setIsUrlHydrated(true);
    });

    return () => cancelAnimationFrame(rafId);
  }, [initialCards]);

  // Synchronisation silencieuse de l'URL (omission des valeurs par défaut, sans polluer l'historique)
  useEffect(() => {
    if (!isUrlHydrated) return;

    const params = new URLSearchParams();
    const trimmedQ = searchQuery.trim();
    if (trimmedQ) params.set('q', trimmedQ);
    if (selectedSet !== 'ALL') params.set('ext', selectedSet);
    if (categoryFilter !== 'ALL') params.set('cat', categoryFilter);
    if (ownershipFilter !== 'ALL') params.set('owned', ownershipFilter);
    if (sortBy !== 'SORT_ORDER') params.set('sort', sortBy);
    if (detailsCardId) params.set('card', detailsCardId);

    const query = params.toString();
    const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [isUrlHydrated, searchQuery, selectedSet, categoryFilter, ownershipFilter, sortBy, detailsCardId]);

  // États Layout : Sidebar rétractable Desktop, Tiroir Mobile & Densité de colonnes Desktop (6 par défaut)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isSidebarOverflowVisible, setIsSidebarOverflowVisible] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [desktopCols, setDesktopCols] = useState<DesktopCols>(6);
  const [dimMissingCards, setDimMissingCards] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [sidebarHeight, setSidebarHeight] = useState<number>(0);
  const [galleryWidth, setGalleryWidth] = useState<number>(0);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY >= 350);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleScrollToTop = useCallback(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, []);

  const handleCollapseSidebar = useCallback(() => {
    setIsSidebarOverflowVisible(false);
    setIsSidebarCollapsed(true);
  }, []);

  const handleExpandSidebar = useCallback(() => {
    setIsSidebarOverflowVisible(false);
    setIsSidebarCollapsed(false);
  }, []);

  const detailsCard = useMemo(
    () => (detailsCardId ? cards.find((c) => c.id === detailsCardId) || null : null),
    [cards, detailsCardId]
  );

  const detailsPartnerCard = useMemo(() => {
    if (!detailsCard || detailsCard.category !== 'LEGENDE' || !detailsCard.legend_pair_id) {
      return null;
    }
    return (
      cards.find(
        (c) => c.id === detailsCard.legend_pair_id && c.set_name === detailsCard.set_name
      ) || null
    );
  }, [cards, detailsCard]);

  // Lecture hydratation-safe de la densité de colonnes sauvegardée dans localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DESKTOP_COLS_STORAGE_KEY);
      if (saved === '5' || saved === '6' || saved === '7' || saved === '8') {
        const parsed = Number(saved) as DesktopCols;
        const rafId = requestAnimationFrame(() => setDesktopCols(parsed));
        return () => cancelAnimationFrame(rafId);
      } else if (saved !== null) {
        // Ancienne valeur '4' ou hors plage : bascule automatique sur 6 colonnes
        window.localStorage.setItem(DESKTOP_COLS_STORAGE_KEY, '6');
        const rafId = requestAnimationFrame(() => setDesktopCols(6));
        return () => cancelAnimationFrame(rafId);
      }
    } catch {
      // Ignore les erreurs d'accès localStorage
    }
  }, []);

  // Lecture hydratation-safe du toggle « Avancement » (désactivé par défaut)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DIM_MISSING_STORAGE_KEY);
      if (saved === 'true') {
        const rafId = requestAnimationFrame(() => setDimMissingCards(true));
        return () => cancelAnimationFrame(rafId);
      }
    } catch {
      // Ignore les erreurs d'accès localStorage
    }
  }, []);

  // Mesure dynamique de la hauteur de la sidebar Desktop via ResizeObserver pour centrage vertical sticky
  useEffect(() => {
    const el = sidebarRef.current;
    if (!el) return;

    const updateHeight = () => {
      const h = el.offsetHeight;
      if (h > 0) setSidebarHeight(h);
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateHeight());
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  // Filet de sécurité pour réactiver overflow-visible après les 300ms d'ouverture (ex: prefers-reduced-motion)
  useEffect(() => {
    if (isSidebarCollapsed || isSidebarOverflowVisible) return;
    const timeoutId = window.setTimeout(() => {
      setIsSidebarOverflowVisible(true);
    }, 320);
    return () => window.clearTimeout(timeoutId);
  }, [isSidebarCollapsed, isSidebarOverflowVisible]);

  // Mesure dynamique de la largeur réelle de la galerie (debouncée à 120ms pour éviter les saccades durant la transition de la sidebar)
  useEffect(() => {
    const el = galleryRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setGalleryWidth(w);
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      let debounceId: number | null = null;
      const observer = new ResizeObserver(() => {
        if (debounceId !== null) window.clearTimeout(debounceId);
        debounceId = window.setTimeout(() => {
          updateWidth();
          debounceId = null;
        }, 120);
      });
      observer.observe(el);
      return () => {
        if (debounceId !== null) window.clearTimeout(debounceId);
        observer.disconnect();
      };
    }
  }, []);

  const maxAllowedCols = useMemo(() => computeMaxAllowedCols(galleryWidth), [galleryWidth]);

  const effectiveCols: EffectiveCols = useMemo(() => {
    if (galleryWidth <= 0) return desktopCols;
    return Math.min(desktopCols, maxAllowedCols) as EffectiveCols;
  }, [desktopCols, galleryWidth, maxAllowedCols]);

  const handleSelectDesktopCols = (cols: DesktopCols) => {
    setDesktopCols(cols);
    try {
      window.localStorage.setItem(DESKTOP_COLS_STORAGE_KEY, String(cols));
    } catch {
      // Ignore les erreurs d'écriture localStorage
    }
  };

  const handleToggleDimMissing = () => {
    setDimMissingCards((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(DIM_MISSING_STORAGE_KEY, String(next));
      } catch {
        // Ignore les erreurs d'écriture localStorage
      }
      return next;
    });
  };

  // Fermeture du tiroir mobile via la touche Escape
  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen]);

  // Verrouillage du scroll de la page en arrière-plan lorsque le tiroir mobile est ouvert
  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isMobileDrawerOpen]);

  // Rechargement des cotes, de l'historique et du compteur du sas depuis Supabase
  const refreshCardsAndHistory = useCallback(async () => {
    invalidateGlobalPriceHistoryCache();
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
    setEditingCard(null);
    setIsSalesModalOpen(false);
    setManualSaleCard(null);
    setPendingSalesCount(0);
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

  const avgMasterSetPrice = useMemo(() => {
    const pricedCards = cards.filter((c) => Number(c.current_market_price) > 0);
    if (pricedCards.length === 0) return null;
    const total = pricedCards.reduce((sum, c) => sum + Number(c.current_market_price), 0);
    return total / pricedCards.length;
  }, [cards]);

  const latestAcquisition = useMemo(() => {
    let latest: { card: CardWithCollection; timestamp: number; formattedDate: string } | null = null;
    for (const card of cards) {
      if (!card.collection?.is_owned || !card.collection.purchase_date) continue;
      const timestamp = getPurchaseDateTimestamp(card);
      if (timestamp === null) continue;
      if (
        !latest ||
        timestamp > latest.timestamp ||
        (timestamp === latest.timestamp && card.sort_order < latest.card.sort_order)
      ) {
        latest = {
          card,
          timestamp,
          formattedDate: formatPurchaseDateFr(card.collection.purchase_date),
        };
      }
    }
    return latest;
  }, [cards]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim() !== '') count += 1;
    if (categoryFilter !== 'ALL') count += 1;
    if (ownershipFilter !== 'ALL') count += 1;
    if (selectedSet !== 'ALL') count += 1;
    if (sortBy !== 'SORT_ORDER') count += 1;
    return count;
  }, [searchQuery, categoryFilter, ownershipFilter, selectedSet, sortBy]);

  const hasFilterCriteria =
    searchQuery.trim() !== '' ||
    categoryFilter !== 'ALL' ||
    ownershipFilter !== 'ALL' ||
    selectedSet !== 'ALL';

  const resetAllFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setOwnershipFilter('ALL');
    setSelectedSet('ALL');
    setSortBy('SORT_ORDER');
  };

  const filteredCards = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);
    return cards
      .filter((card) => {
        if (normalizedQuery !== '') {
          const matchName = normalizeSearchText(card.name).includes(normalizedQuery);
          const matchNumber = normalizeSearchText(card.card_number).includes(normalizedQuery);
          const matchSet = normalizeSearchText(card.set_name).includes(normalizedQuery);
          const matchCode = normalizeSearchText(card.set_code).includes(normalizedQuery);
          const matchId = normalizeSearchText(card.id).includes(normalizedQuery);
          if (!matchName && !matchNumber && !matchSet && !matchCode && !matchId) return false;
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
        if (sortBy === 'PURCHASE_DATE_DESC') {
          const ownedA = a.collection?.is_owned ?? false;
          const ownedB = b.collection?.is_owned ?? false;
          if (ownedA !== ownedB) return ownedA ? -1 : 1;
          if (ownedA && ownedB) {
            const timeA = getPurchaseDateTimestamp(a);
            const timeB = getPurchaseDateTimestamp(b);
            if (timeA === null && timeB === null) return a.sort_order - b.sort_order;
            if (timeA === null) return 1;
            if (timeB === null) return -1;
            if (timeA !== timeB) return timeB - timeA;
          }
          return a.sort_order - b.sort_order;
        }
        if (sortBy === 'PRICE_DESC')
          return Number(b.current_market_price) - Number(a.current_market_price);
        if (sortBy === 'PRICE_ASC')
          return Number(a.current_market_price) - Number(b.current_market_price);
        if (sortBy === 'NAME_ASC') return a.name.localeCompare(b.name, 'fr');
        if (sortBy === 'SALE_DATE_DESC' || sortBy === 'SALE_DATE_ASC') {
          const timeA = getLatestValidatedSaleTimestamp(a);
          const timeB = getLatestValidatedSaleTimestamp(b);
          if (timeA === null && timeB === null) return a.sort_order - b.sort_order;
          if (timeA === null) return 1;
          if (timeB === null) return -1;
          if (timeA !== timeB) {
            return sortBy === 'SALE_DATE_DESC' ? timeB - timeA : timeA - timeB;
          }
          return a.sort_order - b.sort_order;
        }
        return 0;
      });
  }, [cards, searchQuery, categoryFilter, ownershipFilter, selectedSet, sortBy]);

  const setOptions = useMemo(
    () => [
      { value: 'ALL', label: `Toutes les extensions (${availableSets.length})` },
      ...availableSets.map((setName) => ({ value: setName, label: setName })),
    ],
    [availableSets]
  );

  const sortOptions: { value: SortOption; label: string }[] = useMemo(
    () => [
      { value: 'SORT_ORDER', label: 'Tri : Ordre officiel du bloc' },
      { value: 'PURCHASE_DATE_DESC', label: 'Tri : Dernières acquisitions' },
      { value: 'PRICE_DESC', label: 'Tri : Cote la plus élevée' },
      { value: 'PRICE_ASC', label: 'Tri : Cote la plus basse' },
      { value: 'SALE_DATE_DESC', label: 'Tri : Dernière vente (Plus récente)' },
      { value: 'SALE_DATE_ASC', label: 'Tri : Dernière vente (Plus ancienne)' },
      { value: 'NAME_ASC', label: 'Tri : Ordre alphabétique (A-Z)' },
    ],
    []
  );

  // Contenu partagé entre la Sidebar verticale (Desktop) et le Tiroir coulissant (Mobile/Tablette)
  const renderFiltersPanelContent = (isMobile = false) => (
    <div className="space-y-3">
      {/* En-tête du panneau de filtres */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/60">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-accent" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
            Filtres & Tri
          </h2>
          {activeFiltersCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-accent text-accent-foreground">
              {activeFiltersCount}
            </span>
          )}
        </div>

        {isMobile && (
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-label="Fermer le tiroir de filtres"
            className="p-1.5 rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Recherche textuelle */}
      <div className="space-y-1">
        <label
          htmlFor={isMobile ? 'card-search-mobile' : 'card-search'}
          className="block text-[10px] font-bold uppercase tracking-wider text-muted"
        >
          Recherche
        </label>
        <div className="relative">
          <Search
            className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={isMobile ? 'card-search-mobile' : 'card-search'}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pokémon, n° (ex: Lugia, 113/123)..."
            className="w-full pl-10 pr-8 py-2 bg-background/50 hover:bg-background/75 border border-border/70 rounded-2xl text-xs sm:text-sm text-foreground placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-muted hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Menus déroulants custom FilterSelect (z-index géré dynamiquement à l'ouverture) */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
            Extension
          </span>
          <FilterSelect
            ariaLabel="Filtrer par extension"
            value={selectedSet}
            onChange={setSelectedSet}
            icon={<Filter className="w-4 h-4" />}
            options={setOptions}
          />
        </div>

        <div className="space-y-1">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
            Ordre d&apos;affichage
          </span>
          <FilterSelect<SortOption>
            ariaLabel="Trier les cartes"
            value={sortBy}
            onChange={setSortBy}
            icon={<ArrowUpDown className="w-4 h-4" />}
            options={sortOptions}
          />
        </div>
      </div>

      {/* Filtres Catégories en 3 états : neutre au repos (icône colorée), bordure colorée au survol, fond translucide teinté si actif */}
      <div className="space-y-1.5 pt-2.5 border-t border-border/60">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
          Catégorie
        </span>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`w-full px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all flex items-center justify-center gap-1 ${
              categoryFilter === 'ALL'
                ? 'bg-accent/15 text-accent border-accent/60'
                : 'bg-transparent border-border/70 text-foreground/80 hover:border-accent'
            }`}
          >
            <Layers
              className={`w-3 h-3 shrink-0 ${
                categoryFilter === 'ALL' ? 'text-current' : 'text-accent'
              }`}
            />
            <span>Toutes</span>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter((prev) => (prev === 'PRIME' ? 'ALL' : 'PRIME'))}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all flex items-center justify-center gap-1 ${
                categoryFilter === 'PRIME'
                  ? 'bg-prime/15 text-prime border-prime/60'
                  : 'bg-transparent border-border/70 text-foreground/80 hover:border-prime'
              }`}
            >
              <Sparkles
                className={`w-3 h-3 shrink-0 ${
                  categoryFilter === 'PRIME' ? 'text-current' : 'text-prime'
                }`}
              />
              <span>Prime</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter((prev) => (prev === 'LEGENDE' ? 'ALL' : 'LEGENDE'))}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all flex items-center justify-center gap-1 ${
                categoryFilter === 'LEGENDE'
                  ? 'bg-legend/15 text-legend border-legend/60'
                  : 'bg-transparent border-border/70 text-foreground/80 hover:border-legend'
              }`}
            >
              <BookOpen
                className={`w-3 h-3 shrink-0 ${
                  categoryFilter === 'LEGENDE' ? 'text-current' : 'text-legend'
                }`}
              />
              <span>Légende</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                setCategoryFilter((prev) => (prev === 'LEGENDE_HAUT' ? 'ALL' : 'LEGENDE_HAUT'))
              }
              className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all flex items-center justify-center gap-1 ${
                categoryFilter === 'LEGENDE_HAUT'
                  ? 'bg-accent-tertiary/15 text-accent-tertiary border-accent-tertiary/60'
                  : 'bg-transparent border-border/70 text-foreground/80 hover:border-accent-tertiary'
              }`}
            >
              <ArrowUp
                className={`w-3 h-3 shrink-0 ${
                  categoryFilter === 'LEGENDE_HAUT' ? 'text-current' : 'text-accent-tertiary'
                }`}
              />
              <span>Moitié Haut</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setCategoryFilter((prev) => (prev === 'LEGENDE_BAS' ? 'ALL' : 'LEGENDE_BAS'))
              }
              className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all flex items-center justify-center gap-1 ${
                categoryFilter === 'LEGENDE_BAS'
                  ? 'bg-accent-secondary/15 text-accent-secondary border-accent-secondary/60'
                  : 'bg-transparent border-border/70 text-foreground/80 hover:border-accent-secondary'
              }`}
            >
              <ArrowDown
                className={`w-3 h-3 shrink-0 ${
                  categoryFilter === 'LEGENDE_BAS' ? 'text-current' : 'text-accent-secondary'
                }`}
              />
              <span>Moitié Bas</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filtre de Possession en 3 états (visible en Public & Admin) */}
      <div className="space-y-1.5 pt-2.5 border-t border-border/60">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
          Possession
        </span>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setOwnershipFilter('ALL')}
            className={`w-full px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all text-center ${
              ownershipFilter === 'ALL'
                ? 'bg-foreground/20 text-foreground border-foreground/60'
                : 'bg-transparent border-border/70 text-foreground/80 hover:border-foreground'
            }`}
          >
            Toutes
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setOwnershipFilter((prev) => (prev === 'OWNED' ? 'ALL' : 'OWNED'))}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all text-center ${
                ownershipFilter === 'OWNED'
                  ? 'bg-accent/15 text-accent border-accent/60'
                  : 'bg-transparent border-border/70 text-foreground/80 hover:border-accent'
              }`}
            >
              Possédées
            </button>
            <button
              type="button"
              onClick={() => setOwnershipFilter((prev) => (prev === 'MISSING' ? 'ALL' : 'MISSING'))}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap active:scale-[0.97] transition-all text-center ${
                ownershipFilter === 'MISSING'
                  ? 'bg-negative/15 text-negative border-negative/60'
                  : 'bg-transparent border-border/70 text-foreground/80 hover:border-negative'
              }`}
            >
              Manquantes
            </button>
          </div>
        </div>
      </div>

      {/* Réinitialisation des filtres (affiché uniquement si au moins un filtre est actif) */}
      {activeFiltersCount > 0 && (
        <div className="pt-2.5 border-t border-border/60">
          <button
            type="button"
            onClick={resetAllFilters}
            className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold bg-transparent hover:bg-accent/15 text-muted hover:text-accent border border-border hover:border-accent/50 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Réinitialiser les filtres
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Navbar sticky vraie pleine largeur */}
      <header className="sticky top-0 z-30 w-full max-w-none border-b border-border/60 bg-surface/65 backdrop-blur-xl">
        <div className="w-full max-w-none px-4 sm:px-6 lg:px-8 xl:px-10 h-16 mobile-landscape:h-12 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 mobile-landscape:w-7 mobile-landscape:h-7 rounded-xl bg-gradient-to-br from-accent to-accent-secondary flex items-center justify-center text-accent-foreground font-black shadow-lg shadow-accent/20 shrink-0">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 mobile-landscape:w-4 mobile-landscape:h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm sm:text-lg mobile-landscape:text-sm tracking-tight text-foreground truncate">
                PokéHGSS <span className="text-accent">Tracker</span>
              </h1>
              <p className="text-[11px] text-muted hidden sm:block mobile-landscape:hidden truncate">
                Collection & Cotes FR •{' '}
                {cards.filter((c) => c.category === 'PRIME').length} Prime &{' '}
                {cards.filter((c) => c.category === 'LEGENDE').length} Moitiés Légende
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {isAdmin ? (
              <>
                <button
                  onClick={() => {
                    setManualSaleCard(null);
                    setIsSalesModalOpen(true);
                  }}
                  className="px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold bg-accent hover:bg-accent/85 cursor-pointer active:scale-[0.97] text-accent-foreground transition-all flex items-center gap-1.5 shadow-md shadow-accent/10"
                >
                  <Calculator className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Sas de Validation & Cotes</span>
                  <span className="sm:hidden">Sas</span>
                  {pendingSalesCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-accent-foreground text-accent">
                      {pendingSalesCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={handleLogout}
                  title={adminEmail ? `Connecté en tant que ${adminEmail}` : undefined}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold bg-foreground/5 hover:bg-negative/15 hover:text-negative cursor-pointer active:scale-[0.97] text-foreground/80 border border-border/70 transition-all flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Déconnexion</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => setIsLoginModalOpen(true)}
                className="px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold bg-accent/15 hover:bg-accent cursor-pointer active:scale-[0.97] text-accent hover:text-accent-foreground border border-accent/30 transition-all flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Connexion Admin</span>
                <span className="sm:hidden">Admin</span>
              </button>
            )}

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Conteneur principal Vraie Pleine Largeur (1080p & 1440p) */}
      <div className="w-full max-w-none px-3 sm:px-6 lg:px-8 xl:px-10 pt-5 sm:pt-6 mobile-landscape:pt-2.5 pb-24 sm:pb-28 mobile-landscape:pb-14 space-y-6 mobile-landscape:space-y-3">
        {/* Bandeau organique Tableau de bord financier & Jauges Master Set */}
        <DashboardStats
          cards={cards}
          onOpenGlobalHistory={() => setIsGlobalHistoryOpen(true)}
        />

        {/* Layout Principal : Sidebar verticale sticky centrée à gauche (Desktop) + Galerie Vitrine */}
        <div className="relative flex items-start">
          {/* Sidebar Desktop (lg:) toujours montée avec transition fluide de largeur, marge et opacité */}
          <aside
            ref={sidebarRef}
            aria-label="Filtres et tri du catalogue"
            aria-hidden={isSidebarCollapsed}
            onTransitionEnd={(e) => {
              if (e.target === e.currentTarget && e.propertyName === 'width' && !isSidebarCollapsed) {
                setIsSidebarOverflowVisible(true);
              }
            }}
            style={{
              top:
                sidebarHeight > 0
                  ? `max(5.25rem, calc(50vh - ${Math.round(sidebarHeight / 2)}px))`
                  : '5.25rem',
            }}
            className={`hidden lg:block sticky self-start shrink-0 transition-[width,margin,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSidebarCollapsed
                ? 'w-0 mr-0 opacity-0 pointer-events-none overflow-hidden'
                : `w-76 xl:w-80 mr-6 xl:mr-8 opacity-100 pointer-events-auto z-20 ${
                    isSidebarOverflowVisible ? 'overflow-visible' : 'overflow-hidden'
                  }`
            }`}
          >
            <div
              className={`relative w-76 xl:w-80 rounded-3xl bg-surface/50 backdrop-blur-xl border border-border/60 p-4 overflow-visible transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isSidebarCollapsed ? '-translate-x-4' : 'translate-x-0'
              }`}
            >
              {renderFiltersPanelContent(false)}

              <button
                type="button"
                onClick={handleCollapseSidebar}
                aria-label="Replier les filtres"
                title="Replier les filtres"
                tabIndex={isSidebarCollapsed ? -1 : 0}
                className={`absolute inset-y-4 -right-4 w-4 z-20 flex items-center justify-center group cursor-pointer transition-opacity duration-200 ${
                  isSidebarCollapsed
                    ? 'opacity-0 pointer-events-none'
                    : 'opacity-100 pointer-events-auto'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-[3px] h-[35%] rounded-full bg-border/80 transition-all duration-200 group-hover:h-[60%] group-hover:bg-accent"
                />
              </button>
            </div>
          </aside>

          {/* Languette verticale Desktop centrée à gauche pour rouvrir la sidebar repliée */}
          <button
            type="button"
            onClick={handleExpandSidebar}
            title="Afficher le panneau latéral de filtres"
            aria-label="Afficher le panneau latéral de filtres"
            tabIndex={isSidebarCollapsed ? 0 : -1}
            className={`hidden lg:flex fixed lg:left-[34px] xl:left-[38px] top-1/2 -translate-y-1/2 z-30 glass-panel flex-col items-center gap-2 px-2.5 py-3.5 rounded-2xl border border-border/70 text-foreground hover:border-accent hover:text-accent shadow-lg active:scale-95 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSidebarCollapsed
                ? 'opacity-100 -translate-x-1/2 pointer-events-auto'
                : 'opacity-0 -translate-x-[calc(50%+1.5rem)] pointer-events-none'
            }`}
          >
            <PanelLeftOpen className="w-4 h-4 text-accent shrink-0" />
            <span className="[writing-mode:vertical-rl] rotate-180 text-[11px] font-bold tracking-wider uppercase select-none">
              Filtres
            </span>
            {activeFiltersCount > 0 && (
              <span className="min-w-5 h-5 px-1 rounded-full text-[10px] font-black bg-accent text-accent-foreground flex items-center justify-center">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {/* Zone Galerie Vitrine (observée par ResizeObserver debouncé à 120ms pour garantir >= 180px par carte) */}
          <div
            ref={galleryRef}
            className={`flex-1 min-w-0 space-y-4 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSidebarCollapsed ? 'lg:pl-9' : 'lg:pl-0'
            }`}
          >
            <h2 className="sr-only">Catalogue des cartes</h2>
            {/* Barre d'outils Mobile (< sm) : dernière prise + toggle Avancement */}
            <div className="flex sm:hidden items-center justify-between gap-2">
              {latestAcquisition ? (
                <button
                  type="button"
                  onClick={() => setDetailsCardId(latestAcquisition.card.id)}
                  title={`Ouvrir la fiche de ${latestAcquisition.card.name}`}
                  className="flex-1 min-w-0 inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-surface/50 hover:bg-surface/80 backdrop-blur-md border border-border/60 hover:border-accent/50 text-xs transition-all active:scale-[0.98]"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="font-semibold text-foreground truncate">
                      {latestAcquisition.card.name}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-muted tabular-nums whitespace-nowrap shrink-0">
                    {latestAcquisition.formattedDate}
                  </span>
                </button>
              ) : (
                <span className="flex-1" aria-hidden="true" />
              )}

              <button
                type="button"
                onClick={handleToggleDimMissing}
                aria-pressed={dimMissingCards}
                title={
                  dimMissingCards
                    ? 'Désactiver l’atténuation des cartes manquantes'
                    : 'Atténuer les cartes manquantes pour visualiser l’avancement'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap shrink-0 active:scale-[0.97] transition-all ${
                  dimMissingCards
                    ? 'bg-accent/15 text-accent border-accent/60'
                    : 'bg-surface/50 text-muted hover:text-foreground border-border/60 hover:border-accent/50'
                }`}
              >
                <Contrast className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Avancement</span>
              </button>
            </div>

            {/* Barre d'outils Desktop (sm: et plus) : Dernière prise + Moy. / carte (à gauche) + Avancement & Sélecteur de colonnes (à droite) */}
            <div className="hidden sm:flex flex-wrap items-center justify-end gap-2.5">
              {(latestAcquisition || avgMasterSetPrice !== null) && (
                <div className="mr-auto flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                  {latestAcquisition && (
                    <button
                      type="button"
                      onClick={() => setDetailsCardId(latestAcquisition.card.id)}
                      title={`Ouvrir la fiche de ${latestAcquisition.card.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-surface/50 hover:bg-surface/80 backdrop-blur-md border border-border/60 hover:border-accent/50 text-xs transition-all active:scale-[0.98] max-w-full group"
                    >
                      <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span className="text-muted whitespace-nowrap">Dernière prise :</span>
                      <span className="font-semibold text-foreground group-hover:text-accent transition-colors truncate">
                        {latestAcquisition.card.name}
                      </span>
                      <span className="text-border">·</span>
                      <span className="font-mono text-muted tabular-nums whitespace-nowrap shrink-0">
                        {latestAcquisition.formattedDate}
                      </span>
                    </button>
                  )}

                  {latestAcquisition && avgMasterSetPrice !== null && (
                    <span className="text-border select-none" aria-hidden="true">
                      ·
                    </span>
                  )}

                  {avgMasterSetPrice !== null && (
                    <span className="text-xs font-mono tabular-nums text-muted whitespace-nowrap">
                      Moy.{' '}
                      <strong className="font-semibold text-foreground/85">
                        {avgMasterSetPrice.toFixed(2).replace('.', ',')}&nbsp;€
                      </strong>{' '}
                      / carte
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleToggleDimMissing}
                aria-pressed={dimMissingCards}
                title={
                  dimMissingCards
                    ? 'Désactiver l’atténuation des cartes manquantes'
                    : 'Atténuer les cartes manquantes pour visualiser l’avancement'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold backdrop-blur-md border whitespace-nowrap active:scale-[0.97] transition-all ${
                  dimMissingCards
                    ? 'bg-accent/15 text-accent border-accent/60'
                    : 'bg-surface/50 text-muted hover:text-foreground border-border/60 hover:border-accent/50'
                }`}
              >
                <Contrast className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Avancement</span>
              </button>

              {galleryWidth > 0 && maxAllowedCols >= 5 && (
                <div
                  role="group"
                  aria-label="Nombre de cartes par ligne"
                  className="hidden lg:inline-flex items-center gap-1 p-1 rounded-2xl bg-surface/50 backdrop-blur-md border border-border/60"
                >
                  <span className="px-2 text-[11px] font-semibold text-muted flex items-center gap-1.5 select-none">
                    <LayoutGrid className="w-3.5 h-3.5 text-accent" />
                    Colonnes
                  </span>
                  {([5, 6, 7, 8] as DesktopCols[]).map((cols) => {
                    const isImpossibleAtCurrentWidth = galleryWidth > 0 && cols > maxAllowedCols;
                    const isActive = effectiveCols === cols;
                    return (
                      <button
                        key={cols}
                        type="button"
                        disabled={isImpossibleAtCurrentWidth}
                        onClick={() => handleSelectDesktopCols(cols)}
                        title={
                          isImpossibleAtCurrentWidth
                            ? `Largeur insuffisante pour ${cols} colonnes (replie la sidebar ou agrandis la fenêtre)`
                            : `Afficher ${cols} cartes par ligne`
                        }
                        aria-pressed={isActive}
                        className={`min-w-7 px-2 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                          isImpossibleAtCurrentWidth
                            ? 'opacity-30 cursor-not-allowed text-muted'
                            : isActive
                              ? 'bg-accent text-accent-foreground shadow-sm active:scale-95'
                              : 'text-muted hover:text-foreground hover:bg-foreground/5 active:scale-95'
                        }`}
                      >
                        {cols}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Grille fluide haute densité (regroupée par extension si tri officiel sans filtre d'extension) */}
            {filteredCards.length === 0 ? (
              <div className="p-12 text-center rounded-3xl bg-surface/40 backdrop-blur-md border border-border/60 text-muted space-y-3">
                <p className="text-sm">Aucune carte ne correspond à tes critères de recherche.</p>
                {hasFilterCriteria && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-accent/15 text-accent border border-accent/30 hover:bg-accent hover:text-accent-foreground transition-all"
                  >
                    Réinitialiser tous les filtres
                  </button>
                )}
              </div>
            ) : sortBy === 'SORT_ORDER' || selectedSet !== 'ALL' ? (
              <div className="space-y-8 sm:space-y-10">
                {(() => {
                  const setGroups: {
                    setName: string;
                    cards: CardWithCollection[];
                    startIndex: number;
                  }[] = [];
                  const groupIndexMap = new Map<string, number>();

                  filteredCards.forEach((card, idx) => {
                    const existingIdx = groupIndexMap.get(card.set_name);
                    if (existingIdx === undefined) {
                      groupIndexMap.set(card.set_name, setGroups.length);
                      setGroups.push({
                        setName: card.set_name,
                        cards: [card],
                        startIndex: idx,
                      });
                    } else {
                      setGroups[existingIdx].cards.push(card);
                    }
                  });

                  return setGroups.map((group) => {
                    const allInSet = cards.filter((c) => c.set_name === group.setName);
                    const ownedInSet = allInSet.filter((c) => c.collection?.is_owned).length;
                    const ownedPercent =
                      allInSet.length > 0 ? Math.round((ownedInSet / allInSet.length) * 100) : 0;
                    const countLabel =
                      group.cards.length !== allInSet.length
                        ? `${group.cards.length} carte${group.cards.length > 1 ? 's' : ''} · ${ownedInSet}/${allInSet.length}`
                        : `${ownedInSet}/${allInSet.length}`;

                    const remainingCost = allInSet.reduce(
                      (sum, c) =>
                        c.collection?.is_owned ? sum : sum + Number(c.current_market_price || 0),
                      0
                    );
                    const remainingLabel = `Reste ${remainingCost.toLocaleString('fr-FR', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}\u00A0€`;

                    return (
                      <section key={group.setName} className="space-y-3.5 sm:space-y-4">
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1.5 sm:gap-3 min-w-0">
                          <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-foreground sm:whitespace-nowrap">
                            {group.setName}
                          </h2>
                          <span className="text-[11px] font-mono font-semibold tabular-nums text-muted px-2 py-0.5 rounded-full bg-surface/60 border border-border/60 shrink-0 whitespace-nowrap">
                            {countLabel}
                          </span>
                          {ownedInSet < allInSet.length && (
                            <span className="text-[11px] font-mono tabular-nums text-muted shrink-0 whitespace-nowrap">
                              · {remainingLabel}
                            </span>
                          )}
                          <div
                            className="h-[2px] flex-1 min-w-[32px] rounded-full bg-border/50 overflow-hidden"
                            aria-hidden="true"
                          >
                            <div
                              className="h-full rounded-full bg-accent transition-[width] duration-500"
                              style={{ width: `${ownedPercent}%` }}
                            />
                          </div>
                        </div>

                        <div
                          className={`grid ${EFFECTIVE_GRID_COLS_CLASSES[effectiveCols]} gap-x-2.5 gap-y-4 sm:gap-x-6 sm:gap-y-7 lg:gap-x-7 lg:gap-y-8 xl:gap-x-8 xl:gap-y-9 mobile-landscape:gap-x-3 mobile-landscape:gap-y-4 items-start transition-all duration-300`}
                        >
                          {group.cards.map((card, localIdx) => (
                            <CardItem
                              key={card.id}
                              card={card}
                              priority={group.startIndex + localIdx < 6}
                              isAdmin={isAdmin}
                              dimMissing={dimMissingCards}
                              onEdit={
                                isAdmin ? (selectedCard) => setEditingCard(selectedCard) : undefined
                              }
                              onViewDetails={(selectedCard) => setDetailsCardId(selectedCard.id)}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  });
                })()}
              </div>
            ) : (
              <div
                className={`grid ${EFFECTIVE_GRID_COLS_CLASSES[effectiveCols]} gap-x-2.5 gap-y-4 sm:gap-x-6 sm:gap-y-7 lg:gap-x-7 lg:gap-y-8 xl:gap-x-8 xl:gap-y-9 mobile-landscape:gap-x-3 mobile-landscape:gap-y-4 items-start transition-all duration-300`}
              >
                {filteredCards.map((card, index) => (
                  <CardItem
                    key={card.id}
                    card={card}
                    priority={index < 6}
                    isAdmin={isAdmin}
                    dimMissing={dimMissingCards}
                    onEdit={isAdmin ? (selectedCard) => setEditingCard(selectedCard) : undefined}
                    onViewDetails={(selectedCard) => setDetailsCardId(selectedCard.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Tiroir coulissant (Drawer) Mobile / Tablette */}
        {isMobileDrawerOpen && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsMobileDrawerOpen(false);
            }}
            className="modal-backdrop-enter lg:hidden fixed inset-0 z-50 bg-background/70 backdrop-blur-md flex overscroll-contain"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Filtres et tri"
              className="drawer-panel-enter glass-panel w-[88vw] max-w-sm h-full border-r border-border/70 p-5 flex flex-col justify-between overflow-y-auto overscroll-contain"
            >
              {renderFiltersPanelContent(true)}

              <div className="pt-4 mt-6 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="w-full py-2.5 px-4 rounded-2xl text-xs font-bold bg-accent text-accent-foreground active:scale-[0.98] transition-all"
                >
                  Voir les {filteredCards.length} carte(s)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modale de connexion Admin (chargée dynamiquement à l'ouverture) */}
        {isLoginModalOpen && (
          <AdminLoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            onSuccess={() => setIsAdmin(true)}
          />
        )}

        {/* Modale d'édition d'une carte de la collection (Admin uniquement, chargée à l'ouverture) */}
        {isAdmin && editingCard && (
          <EditCollectionModal
            card={editingCard}
            onClose={() => setEditingCard(null)}
            onSaved={handleCollectionSaved}
          />
        )}

        {/* Modale de détails et graphique d'évolution de la cote (Recharts, chargée à l'ouverture) */}
        {detailsCard && (
          <CardDetailsModal
            card={detailsCard}
            partnerCard={detailsPartnerCard}
            isPartnerOwned={detailsPartnerCard?.collection?.is_owned ?? false}
            visibleCards={filteredCards}
            isAdmin={isAdmin}
            onClose={() => setDetailsCardId(null)}
            onSelectCard={(cardId) => setDetailsCardId(cardId)}
            onEditCollection={isAdmin ? (selectedCard) => setEditingCard(selectedCard) : undefined}
            onAddManualSaleForCard={
              isAdmin
                ? (selectedCard) => {
                    setManualSaleCard(selectedCard);
                    setIsSalesModalOpen(true);
                  }
                : undefined
            }
            onHistoryChanged={async () => {
              await refreshCardsAndHistory();
            }}
          />
        )}

        {/* Modale d'évolution de la valeur globale du Master Set (chargée à l'ouverture) */}
        {isGlobalHistoryOpen && (
          <GlobalMarketModal
            cards={cards}
            onClose={() => setIsGlobalHistoryOpen(false)}
          />
        )}

        {/* Modale Admin : Sas de validation eBay & Pondération des lots (chargée à l'ouverture) */}
        {isAdmin && isSalesModalOpen && (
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
        )}
      </div>

      {/* Bouton rond flottant Mobile / Tablette en bas à gauche (frère direct à la racine, hors space-y-6) */}
      <button
        type="button"
        onClick={() => setIsMobileDrawerOpen(true)}
        aria-label="Ouvrir le tiroir des filtres"
        title="Filtres et tri"
        className="lg:hidden fixed bottom-5 md:bottom-6 left-4 z-30 flex h-11 w-11 items-center justify-center rounded-full glass-panel border border-border/60 text-foreground hover:border-accent hover:text-accent active:scale-95 transition-all"
      >
        <SlidersHorizontal className="w-4 h-4 shrink-0" />
        {activeFiltersCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full text-[9px] font-black bg-accent text-accent-foreground flex items-center justify-center leading-none">
            {activeFiltersCount}
          </span>
        )}
      </button>

      {/* Bouton discret « Retour en haut » : coin inférieur droit sur mobile, centré en bas sur desktop */}
      <button
        type="button"
        onClick={handleScrollToTop}
        aria-label="Remonter en haut de la page"
        title="Remonter en haut de la page"
        tabIndex={showScrollTop ? 0 : -1}
        aria-hidden={!showScrollTop}
        className={`fixed bottom-5 right-4 md:bottom-6 md:right-auto md:left-1/2 md:-translate-x-1/2 z-30 flex h-11 w-11 items-center justify-center rounded-full glass-panel border border-border/60 text-foreground hover:border-accent hover:text-accent active:scale-95 transition-all duration-300 ${
          showScrollTop
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4 shrink-0" />
      </button>
    </>
  );
}
