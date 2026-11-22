'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  CardWithCollection,
  PendingScrapedSale,
  SaleType,
} from '@/types/database';
import DatePicker from './DatePicker';
import FilterSelect, { type FilterSelectOption } from './FilterSelect';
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
  FlaskConical,
  Inbox,
  PlusCircle,
  RefreshCw,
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
  const [loadingPending, setLoadingPending] = useState(true);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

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

  // Feedback UI & Scraper live
  const [submitting, setSubmitting] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [scrapeScope, setScrapeScope] = useState<string>('SAMPLE_3');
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

  const fetchPendingSales = useCallback(
    async (syncFormWithFirst = true) => {
      setLoadingPending(true);
      const { data, error: fetchErr } = await supabase
        .from('pending_scraped_sales')
        .select('*')
        .eq('status', 'PENDING')
        .order('sale_date', { ascending: false })
        .order('created_at', { ascending: false });

      setLoadingPending(false);

      if (fetchErr) {
        setError(`Erreur lors du chargement du sas : ${fetchErr.message}`);
        return;
      }

      const list = (data || []) as PendingScrapedSale[];
      setPendingSales(list);

      if (list.length > 0) {
        const nextSale = list[0];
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
    [applyPendingSaleToForm]
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Synchroniser avec le dernier bilan de santé du scraper côté API locale si plus récent
    let localTime = 0;
    try {
      const saved = window.localStorage.getItem(LAST_SCRAPE_HEALTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ScrapeHealthSnapshot;
        localTime = new Date(parsed.completedAt).getTime() || 0;
      }
    } catch {
      // Ignore storage errors
    }

    fetch('/api/scrape')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { lastRun?: ScrapeHealthSnapshot | null } | null) => {
        const apiRun = data?.lastRun;
        if (!apiRun) return;
        const apiTime = new Date(apiRun.completedAt).getTime();
        if (apiTime >= localTime) {
          setLastScrapeHealth(apiRun);
          try {
            window.localStorage.setItem(LAST_SCRAPE_HEALTH_STORAGE_KEY, JSON.stringify(apiRun));
          } catch {
            // Ignore storage errors
          }
        }
      })
      .catch(() => null);

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    supabase
      .from('pending_scraped_sales')
      .select('*')
      .eq('status', 'PENDING')
      .order('sale_date', { ascending: false })
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchErr }) => {
        if (!isMounted) return;
        setLoadingPending(false);
        if (fetchErr) {
          setError(`Erreur lors du chargement du sas : ${fetchErr.message}`);
          return;
        }
        const list = (data || []) as PendingScrapedSale[];
        setPendingSales(list);
        if (list.length > 0) {
          setSelectedSaleId(list[0].id);
          if (!initialManualCard) {
            applyPendingSaleToForm(list[0]);
          }
        }
      });

    return () => {
      isMounted = false;
    };
  }, [initialManualCard, applyPendingSaleToForm]);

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

  // Génération de ventes de démonstration dans pending_scraped_sales pour tester le sas avant l'Étape 8
  const handleSeedDemoPendingSales = async () => {
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    const nowDate = new Date().toISOString().split('T')[0];
    const demoRows = [
      {
        ebay_item_id: `demo-single-${Date.now()}-1`,
        title: 'Carte Pokémon Ectoplasma Prime 94/102 Triomphe FR Très Bon État',
        total_price: 68.5,
        sale_date: nowDate,
        condition_label: 'Très bon état',
        item_url: 'https://www.ebay.fr/itm/demo-ectoplasma-prime',
        image_url:
          cardsMap.get('hgss4-94')?.image_url ||
          'https://images.pokemontcg.io/hgss4/94_hires.png',
        is_lot_suspected: false,
        matched_card_ids: ['hgss4-94'],
        status: 'PENDING',
      },
      {
        ebay_item_id: `demo-lot-duo-${Date.now()}-2`,
        title: 'Duo complet Lugia LÉGENDE Haut + Bas 113/123 & 114/123 HGSS FR Excellent',
        total_price: 165.0,
        sale_date: nowDate,
        condition_label: 'Excellent',
        item_url: 'https://www.ebay.fr/itm/demo-lugia-legende-duo',
        image_url:
          cardsMap.get('hgss1-113')?.image_url ||
          'https://images.pokemontcg.io/hgss1/113_hires.png',
        is_lot_suspected: true,
        matched_card_ids: ['hgss1-113', 'hgss1-114'],
        status: 'PENDING',
      },
      {
        ebay_item_id: `demo-lot-prime-${Date.now()}-3`,
        title: 'Lot 3 Cartes Prime FR : Aligatueur 108, Pharamp 105 & Typhlosion 110 HGSS',
        total_price: 54.0,
        sale_date: nowDate,
        condition_label: 'Bon état',
        item_url: 'https://www.ebay.fr/itm/demo-lot-3-prime',
        image_url:
          cardsMap.get('hgss1-108')?.image_url ||
          'https://images.pokemontcg.io/hgss1/108_hires.png',
        is_lot_suspected: true,
        matched_card_ids: ['hgss1-108', 'hgss1-105', 'hgss1-110'],
        status: 'PENDING',
      },
    ];

    const { error: insertErr } = await supabase
      .from('pending_scraped_sales')
      .insert(demoRows);

    setSubmitting(false);

    if (insertErr) {
      setError(`Erreur création ventes de test : ${insertErr.message}`);
      return;
    }

    setSuccessMsg('3 ventes de test (1 unitaire + 2 lots) ajoutées dans le sas !');
    await fetchPendingSales(true);
    await onSalesUpdated();
  };

  // Déclenchement en direct du scraper Playwright eBay FR via /api/scrape
  const handleRunLiveScrape = async () => {
    setScraping(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const payload =
        scrapeScope === 'SAMPLE_3'
          ? { limit: 3 }
          : scrapeScope === 'ALL_51'
          ? {}
          : { cardId: scrapeScope };

      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      setScraping(false);

      if (!res.ok || !data.success) {
        setError(data.error || 'Erreur lors du scraping eBay FR.');
        return;
      }

      const s = data.summary;
      const snapshot: ScrapeHealthSnapshot = {
        completedAt: s.completedAt || new Date().toISOString(),
        status: s.status || 'OK',
        cardsScanned: s.cardsScanned ?? 0,
        rawListingsFound: s.rawListingsFound ?? 0,
        filteredOutCount: s.filteredOutCount ?? 0,
        alreadyExistingCount: s.alreadyExistingCount ?? 0,
        insertedCount: s.insertedCount ?? 0,
        captchaDetected: Boolean(s.captchaDetected),
        errorCount: Array.isArray(s.errors) ? s.errors.length : 0,
      };
      setLastScrapeHealth(snapshot);
      try {
        window.localStorage.setItem(LAST_SCRAPE_HEALTH_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore storage errors
      }

      if (snapshot.status === 'CAPTCHA') {
        setError(
          `Blocage anti-bot / CAPTCHA eBay détecté après ${snapshot.cardsScanned} carte(s) (${snapshot.rawListingsFound} annonces lues avant blocage).`
        );
      } else {
        setSuccessMsg(
          `Scan eBay terminé (${snapshot.cardsScanned} carte(s)) : ${snapshot.insertedCount} nouvelle(s) vente(s) ajoutée(s) au sas (${snapshot.rawListingsFound} analysées, ${snapshot.filteredOutCount} exclues, ${snapshot.alreadyExistingCount} déjà connues).`
        );
      }
      await fetchPendingSales(true);
      await onSalesUpdated();
    } catch (err: unknown) {
      setScraping(false);
      setError(
        err instanceof Error ? err.message : 'Erreur réseau lors du lancement du scraper.'
      );
    }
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
      source_url: sourceUrl.trim() !== '' ? sourceUrl.trim() : null,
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

      await fetchPendingSales(true);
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
    await fetchPendingSales(true);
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
        className="modal-panel-enter glass-panel relative w-full max-w-6xl rounded-3xl border border-border/60 my-auto h-[92vh] lg:h-[92vh] max-h-[1050px] flex flex-col overflow-hidden"
      >
        {/* Barre supérieure de la modale */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6 border-b border-border/50 bg-surface/40">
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
        <div className="p-5 overflow-y-auto overscroll-contain lg:overflow-hidden space-y-5 flex-1 flex flex-col min-h-0">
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
                  <strong className="text-foreground">Scraper eBay FR (Playwright)</strong> — Exclut
                  automatiquement les cartes gradées (PCA/PSA/BGS), les mauvais états et isole les
                  rééditions 30 ans.
                </div>
                {lastScrapeHealth && (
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
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[230px]">
                  <FilterSelect
                    value={scrapeScope}
                    options={[
                      { value: 'SAMPLE_3', label: 'Scan rapide (3 premières cartes)' },
                      { value: 'ALL_51', label: 'Scan complet (Les 51 cartes)' },
                      ...cards.map(
                        (c): FilterSelectOption<string> => ({
                          value: c.id,
                          label: `${c.name} (${c.card_number})`,
                          group: 'Scanner une carte spécifique',
                        })
                      ),
                    ]}
                    onChange={setScrapeScope}
                    disabled={scraping}
                    ariaLabel="Cible du scraper eBay"
                    buttonClassName="py-1.5 rounded-xl bg-surface text-xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunLiveScrape}
                  disabled={scraping || submitting}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-accent-tertiary hover:bg-accent-tertiary/90 active:scale-[0.97] text-accent-foreground transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scraping ? 'animate-spin' : ''}`} />
                  {scraping ? 'Scan eBay en cours...' : 'Lancer le scraper eBay'}
                </button>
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
                  Aucune vente en attente dans le sas (`pending_scraped_sales`)
                </h3>
                <p className="text-xs text-muted">
                  Le scraper automatisé eBay FR sera connecté à l&apos;Étape 8. En attendant, tu peux
                  générer des ventes de démonstration (unitaires et lots) pour tester le moteur de
                  pondération, ou utiliser l&apos;onglet Ajout Manuel.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSeedDemoPendingSales}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-accent/15 hover:bg-accent active:scale-[0.97] text-accent hover:text-accent-foreground border border-accent/30 transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FlaskConical className="w-4 h-4" />
                  Simuler 3 ventes eBay dans le sas (Test)
                </button>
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
                  <div className="flex items-center justify-between shrink-0">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                      Annonces à vérifier ({pendingSales.length})
                    </h3>
                    <button
                      type="button"
                      onClick={handleSeedDemoPendingSales}
                      disabled={submitting}
                      className="text-[11px] text-accent hover:underline active:scale-[0.97] transition-transform flex items-center gap-1"
                    >
                      <FlaskConical className="w-3 h-3" />
                      + Simuler test
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[60vh] lg:max-h-none lg:flex-1 overflow-y-auto overscroll-contain min-h-0 pr-1">
                    {pendingSales.map((sale) => {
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
                            <span>{new Date(sale.sale_date).toLocaleDateString('fr-FR')}</span>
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
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Titre / Description de l&apos;annonce
                      </label>
                      <input
                        type="text"
                        required
                        value={saleTitle}
                        onChange={(e) => setSaleTitle(e.target.value)}
                        placeholder="Ex: Lot Lugia Légende Haut + Bas 113 & 114/123 FR..."
                        className="w-full px-3.5 py-2 rounded-xl bg-surface border border-border text-xs sm:text-sm text-foreground focus:outline-none focus:border-accent"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Prix Total Vendu (€)
                      </label>
                      <div className="relative">
                        <Euro className="w-3.5 h-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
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
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Date de vente
                      </label>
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
                      <label className="block text-xs font-medium text-foreground mb-1">
                        État détecté
                      </label>
                      <FilterSelect
                        value={conditionLabel}
                        options={CONDITIONS_LIST.map((c) => ({ value: c, label: c }))}
                        onChange={setConditionLabel}
                        ariaLabel="État détecté"
                        buttonClassName="py-2 rounded-xl bg-surface"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Plateforme
                      </label>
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
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Lien URL de l&apos;annonce (optionnel)
                        </label>
                        <input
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
                                <label className="block text-[10px] text-muted">
                                  Prix attribué (€)
                                </label>
                                <input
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
                            Ce lot contient-il d&apos;autres cartes hors des 51 cartes suivies ?
                          </p>
                          <p className="text-[11px] text-muted">
                            Indique la valeur marchande estimée des cartes hors-tracker pour qu&apos;elles
                            absorbent leur part proportionnelle du prix du lot.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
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
