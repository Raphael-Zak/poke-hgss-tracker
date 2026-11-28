'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { normalizeEbayItemUrl } from '@/lib/ebay-url';
import {
  CardWithCollection,
  PendingScrapedSale,
  SaleType,
} from '@/types/database';
import DatePicker from './DatePicker';
import FilterSelect from './FilterSelect';
import {
  X,
  CheckCircle2,
  XCircle,
  Layers,
  Tag,
  ExternalLink,
  Plus,
  Trash2,
  Sparkles,
  Calculator,
  Search,
  Euro,
  AlertCircle,
  Inbox,
  PlusCircle,
  ArrowUpDown,
} from 'lucide-react';

interface SalesValidationModalProps {
  isOpen: boolean;
  onClose: () => void;
  cards: CardWithCollection[];
  initialManualCard?: CardWithCollection | null;
  onSalesUpdated: () => Promise<void>;
}

type ActiveTab = 'PENDING_QUEUE' | 'MANUAL_ENTRY';
type ScrapeHealthStatus = 'OK' | 'CAPTCHA' | 'ERREUR';
type PendingSaleSortMode = 'DATE_ASC' | 'DATE_DESC' | 'CARD_ASC';

const PENDING_SORT_OPTIONS: { value: PendingSaleSortMode; label: string }[] = [
  { value: 'DATE_ASC', label: 'Plus ancienne → Plus récente' },
  { value: 'DATE_DESC', label: 'Plus récente → Plus ancienne' },
  { value: 'CARD_ASC', label: 'Par carte (puis plus ancienne)' },
];

function parseTimestamp(value?: string | null): number | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ts = Date.parse(trimmed);
  return Number.isNaN(ts) ? null : ts;
}

function compareNullableTimestamps(
  a: number | null,
  b: number | null,
  direction: 'asc' | 'desc'
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return direction === 'asc' ? a - b : b - a;
}

function comparePendingSalesByDate(
  a: PendingScrapedSale,
  b: PendingScrapedSale,
  direction: 'asc' | 'desc'
): number {
  const aCreated = parseTimestamp(a.created_at);
  const bCreated = parseTimestamp(b.created_at);
  const aPrimary = parseTimestamp(a.sale_date) ?? aCreated;
  const bPrimary = parseTimestamp(b.sale_date) ?? bCreated;

  const primaryDiff = compareNullableTimestamps(aPrimary, bPrimary, direction);
  if (primaryDiff !== 0) return primaryDiff;

  const createdDiff = compareNullableTimestamps(aCreated, bCreated, direction);
  if (createdDiff !== 0) return createdDiff;

  return a.id.localeCompare(b.id);
}

function getSaleCatalogSortOrder(
  sale: PendingScrapedSale,
  cardsMap: Map<string, CardWithCollection>
): number {
  const matchedIds = sale.matched_card_ids || [];
  let minSortOrder = Number.POSITIVE_INFINITY;
  for (const id of matchedIds) {
    const card = cardsMap.get(id);
    if (card && typeof card.sort_order === 'number' && card.sort_order < minSortOrder) {
      minSortOrder = card.sort_order;
    }
  }
  return minSortOrder;
}

function sortPendingSales(
  sales: PendingScrapedSale[],
  sortMode: PendingSaleSortMode,
  cardsMap: Map<string, CardWithCollection>
): PendingScrapedSale[] {
  return [...sales].sort((a, b) => {
    if (sortMode === 'DATE_ASC') {
      return comparePendingSalesByDate(a, b, 'asc');
    }
    if (sortMode === 'DATE_DESC') {
      return comparePendingSalesByDate(a, b, 'desc');
    }
    const aOrder = getSaleCatalogSortOrder(a, cardsMap);
    const bOrder = getSaleCatalogSortOrder(b, cardsMap);
    if (aOrder !== bOrder) return aOrder - bOrder;
    return comparePendingSalesByDate(a, b, 'asc');
  });
}

function formatPendingSaleDate(sale: PendingScrapedSale): string {
  const saleTs = parseTimestamp(sale.sale_date);
  if (saleTs !== null) {
    return new Date(saleTs).toLocaleDateString('fr-FR');
  }
  const createdTs = parseTimestamp(sale.created_at);
  if (createdTs !== null) {
    return new Date(createdTs).toLocaleDateString('fr-FR');
  }
  return 'Date inconnue';
}

interface ScrapeHealthSnapshot {
  completedAt: string;
  status: ScrapeHealthStatus;
  cardsScanned: number;
  rawListingsFound: number;
  filteredOutCount: number;
  alreadyExistingCount: number;
  insertedCount: number;
  captchaDetected?: boolean;
  errorCount?: number;
}

const LAST_SCRAPE_HEALTH_STORAGE_KEY = 'poke-hgss-last-scrape-health';

function formatScrapeDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month} à ${hours}:${mins}`;
}

const CONDITIONS_LIST = [
  'Bon état',
  'Très bon état',
  'Excellent',
  'Near Mint',
  'Mint',
];

const PLATFORMS_LIST = [
  'eBay FR',
  'Cardmarket',
  'Vinted',
  'Leboncoin',
  'Autre',
];

export default function SalesValidationModal({
  isOpen,
  onClose,
  cards,
  initialManualCard,
  onSalesUpdated,
}: SalesValidationModalProps) {
  if (!isOpen) return null;

  return (
    <SalesValidationContent
      key={initialManualCard?.id || 'pending-queue'}
      onClose={onClose}
      cards={cards}
      initialManualCard={initialManualCard}
      onSalesUpdated={onSalesUpdated}
    />
  );
}

interface SalesValidationContentProps {
  onClose: () => void;
  cards: CardWithCollection[];
  initialManualCard?: CardWithCollection | null;
  onSalesUpdated: () => Promise<void>;
}

function SalesValidationContent({
  onClose,
  cards,
  initialManualCard,
  onSalesUpdated,
}: SalesValidationContentProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    initialManualCard ? 'MANUAL_ENTRY' : 'PENDING_QUEUE'
  );

  // États du sas pending_scraped_sales
  const [pendingSales, setPendingSales] = useState<PendingScrapedSale[]>([]);
  const [pendingSort, setPendingSort] = useState<PendingSaleSortMode>('DATE_ASC');
  const [loadingPending, setLoadingPending] = useState(true);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const hasLoadedInitialRef = useRef(false);

  // États d'édition de la vente sélectionnée (ou manuelle)
  const [saleTitle, setSaleTitle] = useState(() =>
    initialManualCard
      ? `${initialManualCard.name} (${initialManualCard.card_number})`
      : ''
  );
  const [totalPriceStr, setTotalPriceStr] = useState(() =>
    initialManualCard ? String(initialManualCard.current_market_price) : ''
  );
  const [saleDate, setSaleDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [conditionLabel, setConditionLabel] = useState('Très bon état');
  const [platform, setPlatform] = useState('eBay FR');
  const [sourceUrl, setSourceUrl] = useState('');
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>(() =>
    initialManualCard ? [initialManualCard.id] : []
  );
  const [externalCardsRefValueStr, setExternalCardsRefValueStr] = useState('0');
  const [customOverrides, setCustomOverrides] = useState<Record<string, string>>({});
  const [cardSearchQuery, setCardSearchQuery] = useState('');

  // Feedback UI & état de synchronisation extension Brave
  const [submitting, setSubmitting] = useState(false);
  const [lastScrapeHealth, setLastScrapeHealth] = useState<ScrapeHealthSnapshot | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.localStorage.getItem(LAST_SCRAPE_HEALTH_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as ScrapeHealthSnapshot) : null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const cardsMap = useMemo(() => {
    const map = new Map<string, CardWithCollection>();
    cards.forEach((c) => map.set(c.id, c));
    return map;
  }, [cards]);

  const applyPendingSaleToForm = useCallback(
    (sale: PendingScrapedSale | null) => {
      if (!sale) {
        setSaleTitle('');
        setTotalPriceStr('');
        setSelectedCardIds([]);
        setExternalCardsRefValueStr('0');
        setCustomOverrides({});
        return;
      }
      setSaleTitle(sale.title);
      setTotalPriceStr(String(sale.total_price));
      setSaleDate(sale.sale_date || new Date().toISOString().split('T')[0]);
      setConditionLabel(sale.condition_label || 'Très bon état');
      setPlatform('eBay FR');
      setSourceUrl(sale.item_url || '');
      setSelectedCardIds(
        (sale.matched_card_ids || []).filter((id) => cardsMap.has(id))
      );
      setExternalCardsRefValueStr('0');
      setCustomOverrides({});
    },
    [cardsMap]
  );

  const sortedPendingSales = useMemo(
    () => sortPendingSales(pendingSales, pendingSort, cardsMap),
    [pendingSales, pendingSort, cardsMap]
  );

  const fetchPendingSales = useCallback(
    async (syncFormWithFirst = true, removedSaleId?: string) => {
      const previousIndex = removedSaleId
        ? sortedPendingSales.findIndex((s) => s.id === removedSaleId)
        : -1;

      setLoadingPending(true);
      const { data, error: fetchErr } = await supabase
        .from('pending_scraped_sales')
        .select('*')
        .eq('status', 'PENDING')
        .order('sale_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true, nullsFirst: false });

      setLoadingPending(false);

      if (fetchErr) {
        setError(`Erreur lors du chargement du sas : ${fetchErr.message}`);
        return;
      }

      const list = (data || []) as PendingScrapedSale[];
      const nextSorted = sortPendingSales(list, pendingSort, cardsMap);
      setPendingSales(list);

      if (nextSorted.length > 0) {
        const nextIndex =
          previousIndex >= 0
            ? Math.min(previousIndex, nextSorted.length - 1)
            : 0;
        const nextSale = nextSorted[nextIndex];
        setSelectedSaleId(nextSale.id);
        if (syncFormWithFirst) {
          applyPendingSaleToForm(nextSale);
        }
      } else {
        setSelectedSaleId(null);
        if (syncFormWithFirst) {
          applyPendingSaleToForm(null);
        }
      }
    },
    [applyPendingSaleToForm, cardsMap, pendingSort, sortedPendingSales]
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Priorité à la source de vérité Supabase (GET /api/scrape) par rapport au cache localStorage
    fetch('/api/scrape')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { lastRun?: ScrapeHealthSnapshot | null } | null) => {
        const apiRun = data?.lastRun;
        if (!apiRun) return;
        setLastScrapeHealth(apiRun);
        try {
          window.localStorage.setItem(LAST_SCRAPE_HEALTH_STORAGE_KEY, JSON.stringify(apiRun));
        } catch {
          // Ignore storage errors
        }
      })
      .catch(() => null);

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (hasLoadedInitialRef.current) return;

    let isMounted = true;
    supabase
      .from('pending_scraped_sales')
      .select('*')
      .eq('status', 'PENDING')
      .order('sale_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true, nullsFirst: false })
      .then(({ data, error: fetchErr }) => {
        if (!isMounted) return;
        hasLoadedInitialRef.current = true;
        setLoadingPending(false);
        if (fetchErr) {
          setError(`Erreur lors du chargement du sas : ${fetchErr.message}`);
          return;
        }
        const list = (data || []) as PendingScrapedSale[];
        const initialSorted = sortPendingSales(list, 'DATE_ASC', cardsMap);
        setPendingSales(list);
        if (initialSorted.length > 0) {
          setSelectedSaleId(initialSorted[0].id);
          if (!initialManualCard) {
            applyPendingSaleToForm(initialSorted[0]);
          }
        }
      });

    return () => {
      isMounted = false;
    };
  }, [initialManualCard, applyPendingSaleToForm, cardsMap]);

  const selectedPendingSale = useMemo(
    () => pendingSales.find((s) => s.id === selectedSaleId) || null,
    [pendingSales, selectedSaleId]
  );

  const handleSelectPendingSale = (sale: PendingScrapedSale) => {
    setSelectedSaleId(sale.id);
    setError(null);
    setSuccessMsg(null);
    applyPendingSaleToForm(sale);
  };

  const handleSwitchToPendingQueue = () => {
    setActiveTab('PENDING_QUEUE');
    setError(null);
    setSuccessMsg(null);
    applyPendingSaleToForm(selectedPendingSale);
  };

  const handleSwitchToManual = () => {
    setActiveTab('MANUAL_ENTRY');
    setError(null);
    setSuccessMsg(null);
    if (!initialManualCard) {
      setSaleTitle('');
      setTotalPriceStr('');
      setSaleDate(new Date().toISOString().split('T')[0]);
      setConditionLabel('Très bon état');
      setPlatform('eBay FR');
      setSourceUrl('');
      setSelectedCardIds([]);
      setExternalCardsRefValueStr('0');
      setCustomOverrides({});
    }
  };

  // Algorithme de pondération des lots au prorata des cotes actuelles
  const weightingBreakdown = useMemo(() => {
    const totalLotPrice = Math.max(
      0,
      parseFloat(totalPriceStr.replace(',', '.')) || 0
    );
    const externalRefValue = Math.max(
      0,
      parseFloat(externalCardsRefValueStr.replace(',', '.')) || 0
    );

    const selectedCards = selectedCardIds
      .map((id) => cardsMap.get(id))
      .filter((c): c is CardWithCollection => !!c);

    const trackedRefSum = selectedCards.reduce(
      (sum, c) => sum + Number(c.current_market_price || 0),
      0
    );

    const totalReferenceValue = trackedRefSum + externalRefValue;
    const isLot =
      selectedCards.length > 1 ||
      externalRefValue > 0 ||
      (activeTab === 'PENDING_QUEUE' && !!selectedPendingSale?.is_lot_suspected);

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
    const externalAllocatedPrice = Number(
      (totalLotPrice * externalWeight).toFixed(2)
    );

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
  }, [
    totalPriceStr,
    externalCardsRefValueStr,
    selectedCardIds,
    cardsMap,
    customOverrides,
    activeTab,
    selectedPendingSale,
  ]);

  const filteredSearchCards = useMemo(() => {
    const q = cardSearchQuery.trim().toLowerCase();
    return cards
      .filter((c) => !selectedCardIds.includes(c.id))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.card_number.toLowerCase().includes(q) ||
          c.set_name.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [cards, selectedCardIds, cardSearchQuery]);

  const handleToggleCard = (cardId: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  // Validation d'une vente (depuis le sas OU depuis l'ajout manuel)
  const handleValidateAndInsert = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (weightingBreakdown.items.length === 0) {
      setError('Sélectionne au moins une carte du tracker pour attribuer cette vente.');
      return;
    }

    if (weightingBreakdown.totalLotPrice <= 0) {
      setError('Le prix total de la vente doit être supérieur à 0 €.');
      return;
    }

    setSubmitting(true);

    const saleType: SaleType = weightingBreakdown.isLot ? 'LOT_WEIGHTED' : 'SINGLE';

    const historyPayloads = weightingBreakdown.items.map((item) => ({
      card_id: item.card.id,
      price: item.finalPrice,
      sale_date: saleDate,
      sale_type: saleType,
      platform: platform.trim() || 'eBay FR',
      condition_detected: conditionLabel || null,
      source_title:
        saleTitle.trim() ||
        (weightingBreakdown.isLot
          ? `Lot de ${weightingBreakdown.items.length} carte(s) pondéré`
          : `Vente ${item.card.name}`),
      source_url: normalizeEbayItemUrl(sourceUrl),
      lot_total_price: weightingBreakdown.isLot
        ? weightingBreakdown.totalLotPrice
        : null,
    }));

    // 1. Insertion dans price_history (déclenche le trigger SQL recalculate_card_market_price)
    const { error: historyErr } = await supabase
      .from('price_history')
      .insert(historyPayloads);

    if (historyErr) {
      setSubmitting(false);
      setError(`Erreur d'insertion dans price_history : ${historyErr.message}`);
      return;
    }

    // 2. Si on est dans le sas, marquer la vente comme VALIDATED
    if (activeTab === 'PENDING_QUEUE' && selectedPendingSale) {
      const { error: updatePendingErr } = await supabase
        .from('pending_scraped_sales')
        .update({
          status: 'VALIDATED',
          matched_card_ids: selectedCardIds,
          total_price: weightingBreakdown.totalLotPrice,
        })
        .eq('id', selectedPendingSale.id);

      if (updatePendingErr) {
        setSubmitting(false);
        setError(
          `Vente enregistrée dans l'historique mais erreur de mise à jour du sas : ${updatePendingErr.message}`
        );
        return;
      }

      await fetchPendingSales(true, selectedPendingSale.id);
    } else {
      // Réinitialisation du formulaire manuel
      setSaleTitle('');
      setTotalPriceStr('');
      setSourceUrl('');
      setSelectedCardIds([]);
      setExternalCardsRefValueStr('0');
      setCustomOverrides({});
    }

    await onSalesUpdated();
    setSubmitting(false);
    setSuccessMsg(
      `Vente validée ! ${historyPayloads.length} entrée(s) ajoutée(s) à l'historique et cote(s) recalculée(s).`
    );
  };

  // Rejet d'une annonce du sas
  const handleRejectPendingSale = async (saleId: string) => {
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    const { error: rejectErr } = await supabase
      .from('pending_scraped_sales')
      .update({ status: 'REJECTED' })
      .eq('id', saleId);

    setSubmitting(false);

    if (rejectErr) {
      setError(`Erreur lors du rejet : ${rejectErr.message}`);
      return;
    }

    setSuccessMsg('Annonce rejetée et retirée du sas.');
    await fetchPendingSales(true, saleId);
    await onSalesUpdated();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-background/70 backdrop-blur-md overflow-y-auto overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="modal-panel-enter glass-panel relative w-full max-w-6xl rounded-3xl border border-border/60 my-auto h-auto max-h-[min(92vh,1050px)] flex flex-col overflow-hidden"
      >
        {/* Barre supérieure de la modale */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6 border-b border-border/50 bg-surface/40 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
                Moteur de Validation des Prix & Pondération des Lots
              </h2>
              <p className="text-xs text-muted">
                Valide les ventes du sas eBay ou saisis une vente (unitaire / lot au prorata des cotes).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Onglets */}
            <div className="flex items-center bg-background/50 p-1 rounded-2xl border border-border/70">
              <button
                type="button"
                onClick={handleSwitchToPendingQueue}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold active:scale-[0.97] transition-all flex items-center gap-1.5 ${
                  activeTab === 'PENDING_QUEUE'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <Inbox className="w-3.5 h-3.5" />
                Sas eBay ({pendingSales.length})
              </button>
              <button
                type="button"
                onClick={handleSwitchToManual}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold active:scale-[0.97] transition-all flex items-center gap-1.5 ${
                  activeTab === 'MANUAL_ENTRY'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Ajout Manuel
              </button>
            </div>

            <button
              onClick={onClose}
              aria-label="Fermer"
              className="p-2 rounded-2xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Contenu principal scrollable */}
        <div className="p-5 overflow-y-auto overscroll-contain space-y-5 flex-1 flex flex-col min-h-0">
          {error && (
            <div className="p-3.5 rounded-xl bg-negative/15 border border-negative/40 text-xs text-negative flex items-center gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 text-negative shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-accent/15 border border-accent/40 text-xs text-accent flex items-center gap-2 shrink-0">
              <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeTab === 'PENDING_QUEUE' && (
            <div className="p-3.5 rounded-xl bg-foreground/5 border border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-foreground space-y-1">
                <div>
                  <strong className="text-foreground">
                    Synchronisation eBay FR (Extension Brave)
                  </strong>{' '}
                  — Le scan tourne automatiquement 1×/jour en arrière-plan depuis l&apos;extension
                  Brave (ou à la demande depuis sa popup) et exclut les cartes gradées, les mauvais
                  états ainsi que les rééditions 30 ans mal classées.
                </div>
                {lastScrapeHealth ? (
                  <p className="text-[11px] text-muted font-mono flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span>
                      Dernier scan : {formatScrapeDate(lastScrapeHealth.completedAt)} ·{' '}
                      {lastScrapeHealth.cardsScanned} carte
                      {lastScrapeHealth.cardsScanned > 1 ? 's' : ''} ·{' '}
                      {lastScrapeHealth.rawListingsFound} annonce
                      {lastScrapeHealth.rawListingsFound > 1 ? 's' : ''} analysée
                      {lastScrapeHealth.rawListingsFound > 1 ? 's' : ''} ·
                    </span>
                    <span
                      className={`font-bold ${
                        lastScrapeHealth.status === 'OK'
                          ? 'text-accent'
                          : lastScrapeHealth.status === 'CAPTCHA'
                            ? 'text-lot'
                            : 'text-negative'
                      }`}
                    >
                      Statut {lastScrapeHealth.status}
                    </span>
                  </p>
                ) : (
                  <p className="text-[11px] text-muted font-mono">
                    Aucun scan enregistré pour le moment.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'PENDING_QUEUE' && pendingSales.length === 0 && !loadingPending ? (
            <div className="p-10 rounded-2xl bg-foreground/5 border border-border text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-surface border border-border flex items-center justify-center mx-auto text-muted">
                <Inbox className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-base font-bold text-foreground">
                  Aucune vente en attente dans le sas
                </h3>
                <p className="text-xs text-muted">
                  L&apos;extension Brave synchronise eBay FR automatiquement 1×/jour en arrière-plan
                  (ou à la demande depuis sa popup). Tu peux également enregistrer une transaction
                  via l&apos;onglet Ajout Manuel.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSwitchToManual}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-foreground/10 hover:bg-foreground/15 active:scale-[0.97] text-foreground border border-border transition-all inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  Saisir une vente manuellement
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:flex-1 lg:min-h-0">
              {/* Colonne gauche (uniquement visible pour le Sas eBay) : Liste des ventes en attente */}
              {activeTab === 'PENDING_QUEUE' && (
                <div className="lg:col-span-4 flex flex-col min-h-0 space-y-3">
                  <div className="space-y-2 shrink-0 pr-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                        Annonces à vérifier ({sortedPendingSales.length})
                      </h3>
                    </div>
                    <FilterSelect
                      value={pendingSort}
                      options={PENDING_SORT_OPTIONS}
                      onChange={setPendingSort}
                      icon={<ArrowUpDown className="w-3.5 h-3.5" />}
                      ariaLabel="Trier les annonces en attente"
                      buttonClassName="py-2 rounded-xl bg-surface text-xs"
                    />
                  </div>

                  <div className="space-y-2.5 max-h-[60vh] lg:max-h-none lg:flex-1 overflow-y-auto overscroll-contain min-h-0 pr-1">
                    {sortedPendingSales.map((sale) => {
                      const isSelected = sale.id === selectedSaleId;
                      return (
                        <div
                          key={sale.id}
                          onClick={() => handleSelectPendingSale(sale)}
                          className={`cursor-pointer p-3.5 rounded-xl border active:scale-[0.98] transition-all space-y-2 ${
                            isSelected
                              ? 'bg-accent/10 border-accent/60 shadow-lg'
                              : 'bg-foreground/5 border-border hover:border-accent/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                sale.is_lot_suspected ||
                                (sale.matched_card_ids && sale.matched_card_ids.length > 1)
                                  ? 'bg-lot/20 text-lot border border-lot/30'
                                  : 'bg-accent/20 text-accent border border-accent/30'
                              }`}
                            >
                              {sale.is_lot_suspected ||
                              (sale.matched_card_ids && sale.matched_card_ids.length > 1)
                                ? `LOT (${sale.matched_card_ids?.length || 0} cartes)`
                                : 'UNITAIRE'}
                            </span>
                            <span className="text-sm font-black text-accent">
                              {Number(sale.total_price).toFixed(2)} €
                            </span>
                          </div>

                          <p className="text-xs font-semibold text-foreground line-clamp-2">
                            {sale.title}
                          </p>

                          <div className="flex items-center justify-between text-[11px] text-muted">
                            <span>{formatPendingSaleDate(sale)}</span>
                            <span>{sale.condition_label || 'État non précisé'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Colonne droite : Configurateur de la vente & Algorithme de pondération des lots */}
              <form
                onSubmit={handleValidateAndInsert}
                className={`${
                  activeTab === 'PENDING_QUEUE' ? 'lg:col-span-8' : 'lg:col-span-12'
                } flex flex-col min-h-0`}
              >
                <div className="space-y-5 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:min-h-0 lg:pr-1">
                {/* Bloc 1 : Métadonnées de la vente */}
                <div className="p-4 sm:p-5 rounded-2xl bg-foreground/5 border border-border space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Tag className="w-4 h-4 text-accent" />
                      1. Informations de la transaction
                    </h3>
                    {sourceUrl && (
                      <a
                        href={sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-accent hover:underline inline-flex items-center gap-1"
                      >
                        Voir l&apos;annonce originale
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-8">
                      <label
                        htmlFor="sale-title"
                        className="block text-xs font-medium text-foreground mb-1"
                      >
                        Titre / Description de l&apos;annonce
                      </label>
                      <input
                        id="sale-title"
                        type="text"
                        required
                        value={saleTitle}
                        onChange={(e) => setSaleTitle(e.target.value)}
                        placeholder="Ex: Lot Lugia Légende Haut + Bas 113 & 114/123 FR..."
                        className="w-full px-3.5 py-2 rounded-xl bg-surface border border-border text-xs sm:text-sm text-foreground focus:outline-none focus:border-accent"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label
                        htmlFor="sale-total-price"
                        className="block text-xs font-medium text-foreground mb-1"
                      >
                        Prix Total Vendu (€)
                      </label>
                      <div className="relative">
                        <Euro
                          className="w-3.5 h-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          id="sale-total-price"
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={totalPriceStr}
                          onChange={(e) => setTotalPriceStr(e.target.value)}
                          placeholder="Ex: 140.00"
                          className="w-full pl-8 pr-3.5 py-2 rounded-xl bg-surface border border-border text-sm font-bold text-accent focus:outline-none focus:border-accent"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-4">
                      <span className="block text-xs font-medium text-foreground mb-1">
                        Date de vente
                      </span>
                      <DatePicker
                        value={saleDate}
                        onChange={(d) =>
                          setSaleDate(d || new Date().toISOString().split('T')[0])
                        }
                        ariaLabel="Sélectionner la date de vente"
                        allowClear={false}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <span className="block text-xs font-medium text-foreground mb-1">
                        État détecté
                      </span>
                      <FilterSelect
                        value={conditionLabel}
                        options={CONDITIONS_LIST.map((c) => ({ value: c, label: c }))}
                        onChange={setConditionLabel}
                        ariaLabel="État détecté"
                        buttonClassName="py-2 rounded-xl bg-surface"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <span className="block text-xs font-medium text-foreground mb-1">
                        Plateforme
                      </span>
                      <FilterSelect
                        value={platform}
                        options={PLATFORMS_LIST.map((p) => ({ value: p, label: p }))}
                        onChange={setPlatform}
                        ariaLabel="Plateforme"
                        buttonClassName="py-2 rounded-xl bg-surface"
                      />
                    </div>

                    {activeTab === 'MANUAL_ENTRY' && (
                      <div className="sm:col-span-12">
                        <label
                          htmlFor="sale-source-url"
                          className="block text-xs font-medium text-foreground mb-1"
                        >
                          Lien URL de l&apos;annonce (optionnel)
                        </label>
                        <input
                          id="sale-source-url"
                          type="url"
                          value={sourceUrl}
                          onChange={(e) => setSourceUrl(e.target.value)}
                          placeholder="https://www.ebay.fr/itm/..."
                          className="w-full px-3.5 py-2 rounded-xl bg-surface border border-border text-xs text-foreground focus:outline-none focus:border-accent"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Bloc 2 : Sélection des cartes & Algorithme de pondération des lots */}
                <div className="p-4 sm:p-5 rounded-2xl bg-foreground/5 border border-border space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Layers className="w-4 h-4 text-lot" />
                        2. Cartes incluses & Pondération au prorata des cotes
                      </h3>
                      <p className="text-xs text-muted">
                        Si plusieurs cartes sont sélectionnées, le prix total du lot est réparti
                        automatiquement au prorata de leur cote actuelle respective.
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        weightingBreakdown.isLot
                          ? 'bg-lot/20 text-lot border border-lot/30'
                          : 'bg-accent/20 text-accent border border-accent/30'
                      }`}
                    >
                      {weightingBreakdown.isLot ? 'Mode : LOT PONDÉRÉ' : 'Mode : VENTE UNITAIRE'}
                    </span>
                  </div>

                  {/* Barre d'ajout de cartes au lot */}
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        aria-label="Rechercher une carte à ajouter à cette vente"
                        value={cardSearchQuery}
                        onChange={(e) => setCardSearchQuery(e.target.value)}
                        placeholder="Rechercher une carte à ajouter à cette vente (ex: Lugia, 113/123, Ectoplasma...)"
                        className="w-full pl-10 pr-4 py-2 rounded-xl bg-surface border border-border text-xs text-foreground placeholder-muted focus:outline-none focus:border-accent"
                      />
                    </div>

                    {cardSearchQuery.trim() !== '' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-xl bg-surface border border-border max-h-44 overflow-y-auto">
                        {filteredSearchCards.length === 0 ? (
                          <p className="text-xs text-muted p-2 col-span-2">
                            Aucune autre carte trouvée.
                          </p>
                        ) : (
                          filteredSearchCards.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                handleToggleCard(c.id);
                                setCardSearchQuery('');
                              }}
                              className="flex items-center justify-between p-2 rounded-lg bg-foreground/5 hover:bg-foreground/10 active:scale-[0.98] text-left border border-border transition-all"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="text-xs font-bold text-foreground truncate">{c.name}</p>
                                <p className="text-[10px] text-muted">
                                  {c.set_name} • {c.card_number}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-xs font-semibold text-accent">
                                  {Number(c.current_market_price).toFixed(2)} €
                                </span>
                                <Plus className="w-3.5 h-3.5 text-accent" />
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Tableau de répartition prorata */}
                  {weightingBreakdown.items.length === 0 ? (
                    <div className="p-6 rounded-xl bg-surface border border-dashed border-border text-center text-xs text-muted">
                      Aucune carte sélectionnée. Utilise la barre de recherche ci-dessus pour lier
                      une ou plusieurs cartes à cette vente.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="divide-y divide-border rounded-xl border border-border bg-surface overflow-hidden">
                        {weightingBreakdown.items.map((item) => (
                          <div
                            key={item.card.id}
                            className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-foreground truncate">
                                    {item.card.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-muted bg-foreground/10 px-1.5 py-0.5 rounded">
                                    {item.card.card_number}
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted">
                                  Cote de référence actuelle :{' '}
                                  <strong className="text-foreground">
                                    {item.refPrice.toFixed(2)} €
                                  </strong>{' '}
                                  • Poids dans le lot :{' '}
                                  <strong className="text-lot">
                                    {item.weightPercent}%
                                  </strong>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <div className="text-right">
                                <label
                                  htmlFor={`sale-card-price-${item.card.id}`}
                                  className="block text-[10px] text-muted"
                                >
                                  Prix attribué (€)
                                </label>
                                <input
                                  id={`sale-card-price-${item.card.id}`}
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={
                                    customOverrides[item.card.id] !== undefined
                                      ? customOverrides[item.card.id]
                                      : String(item.autoAllocatedPrice)
                                  }
                                  onChange={(e) =>
                                    setCustomOverrides((prev) => ({
                                      ...prev,
                                      [item.card.id]: e.target.value,
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1 rounded-lg bg-foreground/5 border border-border text-right text-xs font-extrabold text-accent focus:outline-none focus:border-accent"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleCard(item.card.id)}
                                className="p-1.5 rounded-lg text-muted hover:text-negative hover:bg-foreground/10 active:scale-95 transition-all"
                                title="Retirer cette carte de la vente"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Option : Part hors-tracker (si le lot contient d'autres cartes Pokémon non suivies) */}
                      <div className="p-3.5 rounded-xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            Ce lot contient-il d&apos;autres cartes hors des {cards.length} cartes suivies ?
                          </p>
                          <p className="text-[11px] text-muted">
                            Indique la valeur marchande estimée des cartes hors-tracker pour qu&apos;elles
                            absorbent leur part proportionnelle du prix du lot.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            aria-label="Cote hors-tracker en euros"
                            step="0.5"
                            min="0"
                            value={externalCardsRefValueStr}
                            onChange={(e) => setExternalCardsRefValueStr(e.target.value)}
                            className="w-24 px-2.5 py-1.5 rounded-lg bg-foreground/5 border border-border text-right text-xs font-bold text-foreground focus:outline-none focus:border-accent"
                          />
                          <span className="text-xs text-muted">€ (Cote hors-tracker)</span>
                        </div>
                      </div>

                      {/* Résumé mathématique de la pondération */}
                      <div className="p-3 rounded-xl bg-accent/5 border border-accent/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-foreground flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-accent" />
                          Valeur théorique totale du lot :{' '}
                          <strong className="text-foreground">
                            {weightingBreakdown.totalReferenceValue.toFixed(2)} €
                          </strong>
                        </span>
                        <span className="text-foreground">
                          Total attribué aux cartes suivies :{' '}
                          <strong className="text-accent">
                            {weightingBreakdown.sumFinalTracked.toFixed(2)} €
                          </strong>
                          {weightingBreakdown.externalRefValue > 0 && (
                            <span className="text-muted">
                              {' '}
                              (+ {weightingBreakdown.externalAllocatedPrice.toFixed(2)} € hors-tracker)
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                </div>

                {/* Boutons d'action */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-border/50">
                  {activeTab === 'PENDING_QUEUE' && selectedPendingSale ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleRejectPendingSale(selectedPendingSale.id)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold bg-negative/15 hover:bg-negative/25 active:scale-[0.97] text-negative border border-negative/40 transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      Rejeter cette annonce (Faux positif / Gradée)
                    </button>
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold text-foreground hover:bg-foreground/10 active:scale-[0.97] transition-all"
                    >
                      Fermer
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || weightingBreakdown.items.length === 0}
                      className="px-5 py-2.5 rounded-xl text-xs font-bold bg-accent hover:bg-accent/90 active:scale-[0.97] text-accent-foreground transition-all inline-flex items-center gap-1.5 shadow-lg shadow-accent/10 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {submitting
                        ? 'Validation en cours...'
                        : `Valider et mettre à jour ${weightingBreakdown.items.length} cote(s)`}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
