import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Card } from '@/types/database';
import { getServiceSupabase } from '@/lib/supabase';

export type ScrapeHealthStatus = 'OK' | 'CAPTCHA' | 'ERREUR';

export interface ScrapeHealthSnapshot {
  completedAt: string;
  status: ScrapeHealthStatus;
  cardsScanned: number;
  rawListingsFound: number;
  filteredOutCount: number;
  alreadyExistingCount: number;
  insertedCount: number;
  captchaDetected: boolean;
  errorCount: number;
  errors?: string[];
}

interface ScraperHealthRow {
  id: string;
  status: string;
  captcha_detected: boolean;
  cards_scanned: number;
  raw_listings_found: number;
  filtered_out_count: number;
  already_existing_count: number;
  inserted_count: number;
  errors: string[] | null;
  completed_at: string;
}

export async function readLastScrapeHealth(
  client?: SupabaseClient
): Promise<ScrapeHealthSnapshot | null> {
  try {
    const supabase = client ?? getServiceSupabase();
    const { data, error } = await supabase
      .from('scraper_health')
      .select('*')
      .eq('id', 'ebay')
      .maybeSingle();

    if (error || !data) return null;
    const row = data as ScraperHealthRow;
    const errors = Array.isArray(row.errors) ? row.errors : [];

    return {
      completedAt: row.completed_at,
      status: (row.status as ScrapeHealthStatus) || 'OK',
      cardsScanned: row.cards_scanned ?? 0,
      rawListingsFound: row.raw_listings_found ?? 0,
      filteredOutCount: row.filtered_out_count ?? 0,
      alreadyExistingCount: row.already_existing_count ?? 0,
      insertedCount: row.inserted_count ?? 0,
      captchaDetected: Boolean(row.captcha_detected),
      errorCount: errors.length,
      errors,
    };
  } catch {
    return null;
  }
}

export async function writeLastScrapeHealth(
  snapshot: ScrapeHealthSnapshot,
  client?: SupabaseClient
): Promise<void> {
  try {
    const supabase = client ?? getServiceSupabase();
    const { error } = await supabase.from('scraper_health').upsert(
      {
        id: 'ebay',
        status: snapshot.status,
        captcha_detected: snapshot.captchaDetected,
        cards_scanned: snapshot.cardsScanned,
        raw_listings_found: snapshot.rawListingsFound,
        filtered_out_count: snapshot.filteredOutCount,
        already_existing_count: snapshot.alreadyExistingCount,
        inserted_count: snapshot.insertedCount,
        errors: snapshot.errors ?? [],
        completed_at: snapshot.completedAt,
      },
      { onConflict: 'id' }
    );

    if (error) {
      console.warn('⚠️ Impossible d’enregistrer scraper_health dans Supabase :', error.message);
    }
  } catch (err) {
    console.warn('⚠️ Erreur écriture scraper_health :', err);
  }
}

function findLocalWindowsBrowserExecutable(): string | undefined {
  if (process.platform !== 'win32') return undefined;
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    ...(localAppData
      ? [path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')]
      : []),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((c) => fs.existsSync(c));
}

export interface RawEbayScrapedItem {
  ebayItemId: string;
  title: string;
  priceText: string;
  dateText: string;
  conditionText: string | null;
  itemUrl: string;
  imageUrl: string | null;
}

export interface ScrapeResultSummary {
  status: ScrapeHealthStatus;
  captchaDetected: boolean;
  completedAt: string;
  cardsScanned: number;
  rawListingsFound: number;
  filteredOutCount: number;
  alreadyExistingCount: number;
  insertedCount: number;
  insertedItems: {
    ebay_item_id: string;
    title: string;
    total_price: number;
    sale_date: string;
    is_lot_suspected: boolean;
    matched_card_ids: string[];
  }[];
  errors: string[];
}

// Exclusions strictes : cartes gradées / boîtiers
const GRADED_REGEX =
  /\b(pca|psa|bgs|beckett|cgc|sgc|sfg|ccc|ace|collect\s*aura|grad[eé]e?s?|graded|slab|bo[iî]tier|grade\s*\d+)\b/i;

// Exclusions strictes : langues étrangères
const FOREIGN_LANG_REGEX =
  /\b(us|usa|en|eng|english|anglais|anglaise|jap|jp|jpn|japonais|japonaise|japanese|ita|italien|italiano|de|deutsch|allemand|esp|espagnol|spanish|korean|cor[eé]en|1st\s*edition)\b/i;

// Exclusions strictes : états Poor/Played, faux produits, accessoires
const EXCLUDED_ITEMS_REGEX =
  /\b(poor|heavy\s*played|\bhp\b|\bmp\b|damaged|ab[iî]m[eé]e?s?|mauvais\s*[eé]tat|pli[eé]e?|d[eé]chir[eé]e?|proxy|custom|fake|fausse|repro|vide|empty|booster\s*vide|box\s*vide|jumbo|oversize|classeur|portfolio|deck\s*box|sleeve|prot[eè]ge|code\s*online|tcg\s*live)\b/i;

// Marqueurs spécifiques aux rééditions 30 ans (Collection Classique)
const ANNIVERSARY_30_REGEX =
  /\b(30\s*ans|30e|30ème|30eme|30th|collection\s*classique|celebrations\s*30)\b/i;

// Détection de lots dans le titre
const LOT_KEYWORDS_REGEX =
  /\b(lot|bundle|duo|complet|paire|haut\s*(\+|&|et)\s*bas|top\s*(&|and)\s*bottom|x\s*2|2\s*cartes|3\s*cartes|4\s*cartes|plusieurs\s*cartes|set\s*complet)\b/i;

const FRENCH_MONTHS: Record<string, string> = {
  janv: '01',
  janvier: '01',
  févr: '02',
  fevr: '02',
  février: '02',
  fevrier: '02',
  mars: '03',
  avr: '04',
  avril: '04',
  mai: '05',
  juin: '06',
  juil: '07',
  juillet: '07',
  août: '08',
  aout: '08',
  sept: '09',
  septembre: '09',
  oct: '10',
  octobre: '10',
  nov: '11',
  novembre: '11',
  déc: '12',
  dec: '12',
  décembre: '12',
  decembre: '12',
};

export function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function buildEbaySoldSearchUrl(query: string): string {
  const cleanQuery = query.trim();
  const params = new URLSearchParams({
    _nkw: cleanQuery,
    LH_Sold: '1',
    LH_Complete: '1',
    _sop: '13', // Tri : ventes les plus récentes
  });
  return `https://www.ebay.fr/sch/i.html?${params.toString()}`;
}

export function parseFrenchEbayPrice(priceText: string): number | null {
  if (!priceText) return null;
  // Ignorer les fourchettes de prix ("15,00 EUR à 45,00 EUR")
  if (/\b(à|a|to)\b/i.test(priceText)) return null;

  const cleaned = priceText
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[^0-9.]/g, '');

  const parsed = parseFloat(cleaned);
  if (isNaN(parsed) || parsed <= 0) return null;
  return Number(parsed.toFixed(2));
}

export function parseFrenchEbayDate(dateText: string): string {
  if (!dateText) return new Date().toISOString().split('T')[0];

  // Ex: "Vendu le 10 nov. 2026" ou "10 novembre 2026"
  const match = dateText
    .toLowerCase()
    .match(/(\d{1,2})\s+([a-zéû.]+)\s+(\d{4})/i);

  if (match) {
    const day = match[1].padStart(2, '0');
    const rawMonth = match[2].replace(/\./g, '');
    const year = match[3];
    const month = FRENCH_MONTHS[rawMonth];
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  return new Date().toISOString().split('T')[0];
}

export function detectConditionLabel(
  title: string,
  rawCondition: string | null
): string | null {
  const combined = `${title} ${rawCondition || ''}`;

  if (EXCLUDE_CONDITION_CHECK(combined)) {
    return 'EXCLUDED';
  }

  if (/\b(mint|neuf|gem\s*mint|parfait\s*[eé]tat)\b/i.test(combined) && !/\bnear\s*mint\b/i.test(combined)) {
    return 'Mint';
  }
  if (/\b(near\s*mint|\bnm\b|proche\s*du\s*neuf|quasi\s*neuf)\b/i.test(combined)) {
    return 'Near Mint';
  }
  if (/\b(excellent|\bexc\b|\bex\b)\b/i.test(combined)) {
    return 'Excellent';
  }
  if (/\b(tr[eè]s\s*bon\s*[eé]tat|\btbe\b|very\s*good)\b/i.test(combined)) {
    return 'Très bon état';
  }
  if (/\b(bon\s*[eé]tat|\bbe\b|good|correct)\b/i.test(combined)) {
    return 'Bon état';
  }

  return rawCondition ? rawCondition.trim() : 'Très bon état';
}

function EXCLUDE_CONDITION_CHECK(text: string): boolean {
  return /\b(poor|played|light\s*played|heavy\s*played|damaged|ab[iî]m[eé]e?s?|mauvais\s*[eé]tat|pour\s*pi[eè]ces)\b/i.test(
    text
  );
}

/**
 * Vérifie si une annonce eBay est valide pour la carte ciblée et détecte les lots éventuels
 */
export function evaluateListingForCard(
  title: string,
  conditionText: string | null,
  targetCard: Card,
  allCards: Card[]
): {
  isValid: boolean;
  reason?: string;
  conditionLabel: string | null;
  isLotSuspected: boolean;
  matchedCardIds: string[];
} {
  if (!title || title.toLowerCase().includes('shop on ebay')) {
    return {
      isValid: false,
      reason: 'Titre invalide ou placeholder eBay',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  // 1. Exclusion stricte des cartes gradées (PCA, PSA, BGS, CGC...)
  if (GRADED_REGEX.test(title)) {
    return {
      isValid: false,
      reason: 'Carte gradée exclue (PCA/PSA/BGS/CGC)',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  // 2. Exclusion des langues étrangères
  if (FOREIGN_LANG_REGEX.test(title)) {
    return {
      isValid: false,
      reason: 'Langue étrangère détectée',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  // 3. Exclusion des mauvais états (Poor/Played) et faux produits
  if (EXCLUDED_ITEMS_REGEX.test(title)) {
    return {
      isValid: false,
      reason: 'État Poor/Played ou article exclu',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  const conditionLabel = detectConditionLabel(title, conditionText);
  if (conditionLabel === 'EXCLUDED') {
    return {
      isValid: false,
      reason: 'État Poor/Played détecté dans le badge condition',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  // 4. Isolation stricte des rééditions 30 ans vs cartes originales du bloc Triomphe
  const isTarget30Ans = targetCard.id.startsWith('cel30c-');
  const has30AnsKeyword = ANNIVERSARY_30_REGEX.test(title);

  if (isTarget30Ans && !has30AnsKeyword) {
    return {
      isValid: false,
      reason: 'Carte 30 ans ciblée mais annonce sans mention "30 ans / Classique"',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  if (!isTarget30Ans && has30AnsKeyword) {
    return {
      isValid: false,
      reason: 'Mention "30 ans" exclue pour ne pas polluer la carte originale HGSS',
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  // 5. Vérification de la présence du nom du Pokémon de base dans le titre
  const basePokemonName = normalizeText(
    targetCard.name
      .replace(/\(.*\)/g, '')
      .replace(/l[eé]gende/gi, '')
      .replace(/prime/gi, '')
      .split(/\s+et\s+|\s*&\s*/i)[0]
      .trim()
  );

  const normalizedTitle = normalizeText(title);
  if (basePokemonName && !normalizedTitle.includes(basePokemonName)) {
    return {
      isValid: false,
      reason: `Nom du Pokémon (${basePokemonName}) absent du titre`,
      conditionLabel: null,
      isLotSuspected: false,
      matchedCardIds: [],
    };
  }

  // 6. Détection intelligente des cartes associées et des lots
  const matchedSet = new Set<string>([targetCard.id]);
  let isLotSuspected = LOT_KEYWORDS_REGEX.test(title);

  // Si c'est une moitié de Légende, vérifier si l'autre moitié est incluse dans la vente (Duo complet)
  if (targetCard.category === 'LEGENDE' && targetCard.legend_pair_id) {
    const pairCard = allCards.find((c) => c.id === targetCard.legend_pair_id);
    if (pairCard) {
      const pairNumPrefix = pairCard.card_number.split('/')[0].trim();
      const targetNumPrefix = targetCard.card_number.split('/')[0].trim();

      const hasBothNumbers =
        normalizedTitle.includes(targetNumPrefix) &&
        normalizedTitle.includes(pairNumPrefix);
      const hasDuoKeywords =
        /\b(duo|complet|compl[eè]te|paire|haut\s*(\+|&|et)\s*bas|2\s*cartes)\b/i.test(
          title
        );

      if (hasBothNumbers || hasDuoKeywords) {
        matchedSet.add(pairCard.id);
        isLotSuspected = true;
      } else if (targetCard.legend_half === 'HAUT') {
        // Si on cherche uniquement le HAUT mais que l'annonce indique explicitement BAS seul
        const mentionsBasOnly =
          (/\b(bas|bottom)\b/i.test(title) && !/\b(haut|top)\b/i.test(title)) ||
          (normalizedTitle.includes(pairCard.card_number.toLowerCase()) &&
            !normalizedTitle.includes(targetCard.card_number.toLowerCase()));
        if (mentionsBasOnly) {
          return {
            isValid: false,
            reason: 'Annonce concernant uniquement la moitié BAS',
            conditionLabel: null,
            isLotSuspected: false,
            matchedCardIds: [],
          };
        }
      } else if (targetCard.legend_half === 'BAS') {
        const mentionsHautOnly =
          (/\b(haut|top)\b/i.test(title) && !/\b(bas|bottom)\b/i.test(title)) ||
          (normalizedTitle.includes(pairCard.card_number.toLowerCase()) &&
            !normalizedTitle.includes(targetCard.card_number.toLowerCase()));
        if (mentionsHautOnly) {
          return {
            isValid: false,
            reason: 'Annonce concernant uniquement la moitié HAUT',
            conditionLabel: null,
            isLotSuspected: false,
            matchedCardIds: [],
          };
        }
      }
    }
  }

  // Recherche d'autres cartes des 51 présentes dans le titre (cas de lots multi-Prime ou multi-Légende)
  for (const otherCard of allCards) {
    if (otherCard.id === targetCard.id) continue;
    const otherIs30Ans = otherCard.id.startsWith('cel30c-');
    if (otherIs30Ans !== has30AnsKeyword) continue;

    const cleanOtherNumber = otherCard.card_number
      .replace(/\(30 ans\)/i, '')
      .trim()
      .toLowerCase();

    if (cleanOtherNumber && normalizedTitle.includes(cleanOtherNumber)) {
      matchedSet.add(otherCard.id);
      isLotSuspected = true;
    }
  }

  if (matchedSet.size > 1) {
    isLotSuspected = true;
  }

  return {
    isValid: true,
    conditionLabel,
    isLotSuspected,
    matchedCardIds: Array.from(matchedSet),
  };
}

/**
 * Exécute le scraping Playwright sur eBay FR pour une liste de cartes et insère les nouvelles ventes dans pending_scraped_sales
 */
export async function runEbayScraperForCards(
  cardsToScrape: Card[],
  allCards: Card[],
  options?: { maxItemsPerCard?: number; delayMsBetweenCards?: number }
): Promise<ScrapeResultSummary> {
  const maxItemsPerCard = options?.maxItemsPerCard ?? 8;
  const delayMs = options?.delayMsBetweenCards ?? 1200;

  const supabase = getServiceSupabase();

  // Récupération de tous les ebay_item_id déjà connus pour éviter tout doublon
  const { data: existingRows, error: existingErr } = await supabase
    .from('pending_scraped_sales')
    .select('ebay_item_id');

  if (existingErr) {
    throw new Error(`Erreur lecture pending_scraped_sales: ${existingErr.message}`);
  }

  const knownEbayIds = new Set<string>(
    (existingRows || []).map((r: { ebay_item_id: string }) => r.ebay_item_id)
  );

  const summary: ScrapeResultSummary = {
    status: 'OK',
    captchaDetected: false,
    completedAt: new Date().toISOString(),
    cardsScanned: 0,
    rawListingsFound: 0,
    filteredOutCount: 0,
    alreadyExistingCount: 0,
    insertedCount: 0,
    insertedItems: [],
    errors: [],
  };

  const pendingToInsertMap = new Map<
    string,
    {
      ebay_item_id: string;
      title: string;
      total_price: number;
      sale_date: string;
      condition_label: string | null;
      item_url: string;
      image_url: string | null;
      is_lot_suspected: boolean;
      matched_card_ids: string[];
      status: 'PENDING';
    }
  >();

  const localExec = findLocalWindowsBrowserExecutable();
  const browser = await chromium.launch({
    ...(localExec ? { executablePath: localExec } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled'],
  });

  try {
    const context = await browser.newContext({
      locale: 'fr-FR',
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      viewport: { width: 1366, height: 768 },
    });

    const page = await context.newPage();

    for (let i = 0; i < cardsToScrape.length; i++) {
      const card = cardsToScrape[i];
      summary.cardsScanned++;

      const url = buildEbaySoldSearchUrl(card.ebay_search_query);

      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await page.waitForSelector('ul.srp-results, .s-item, .srp-river-results', {
          timeout: 8000,
        }).catch(() => null);

        // Détection explicite d'un blocage / CAPTCHA anti-bot eBay
        const isCaptchaPage = await page.evaluate(() => {
          const href = window.location.href.toLowerCase();
          if (href.includes('/splashui/captcha') || href.includes('/captcha')) {
            return true;
          }
          if (
            document.querySelector(
              '#captcha-form, iframe[src*="captcha"], .g-recaptcha, #px-captcha'
            )
          ) {
            return true;
          }
          const snippet = `${document.title} ${document.body?.innerText?.slice(0, 1200) || ''}`;
          return /pardon our interruption|verify you are human|v[eé]rifier que vous [eê]tes humain|security measure/i.test(
            snippet
          );
        });

        if (isCaptchaPage) {
          summary.captchaDetected = true;
          summary.status = 'CAPTCHA';
          summary.errors.push(
            `[CAPTCHA] Blocage anti-bot eBay détecté sur ${card.id} (${card.name}).`
          );
          break;
        }

        // Extraction DOM des annonces situées avant toute section " Résultats correspondant à moins de mots "
        const rawItems: RawEbayScrapedItem[] = await page.evaluate((limit: number) => {
          const results: RawEbayScrapedItem[] = [];
          const listElements = Array.from(
            document.querySelectorAll('ul.srp-results > li')
          );

          for (const el of listElements) {
            // Arrêter dès qu'eBay affiche le séparateur de résultats approximatifs ("moins de mots")
            if (
              el.classList.contains('srp-river-answer--REWRITE_START') ||
              el.textContent?.includes('Résultats correspondant à moins de mots') ||
              el.textContent?.includes('Results matching fewer words')
            ) {
              break;
            }

            if (!el.classList.contains('s-item')) continue;

            const linkEl = el.querySelector('a.s-item__link') as HTMLAnchorElement | null;
            const titleEl = el.querySelector('.s-item__title');
            const priceEl = el.querySelector('.s-item__price');
            const dateEl =
              el.querySelector('.s-item__caption--signal') ||
              el.querySelector('.s-item__title--tag') ||
              el.querySelector('.s-item__endedDate');
            const condEl = el.querySelector('.SECONDARY_INFO');
            const imgEl = el.querySelector('.s-item__image-img') as HTMLImageElement | null;

            if (!linkEl || !titleEl || !priceEl) continue;

            const href = linkEl.href || '';
            const idMatch = href.match(/\/itm\/(\d+)/) || el.getAttribute('data-view')?.match(/iid:(\d+)/);
            const ebayItemId = idMatch ? idMatch[1] : '';
            if (!ebayItemId) continue;

            const title = (titleEl.textContent || '')
              .replace(/^Nouvelle annonce\s*/i, '')
              .trim();
            const priceText = (priceEl.textContent || '').trim();
            const dateText = (dateEl?.textContent || '').trim();
            const conditionText = condEl ? (condEl.textContent || '').trim() : null;
            const imageUrl =
              imgEl?.getAttribute('src') || imgEl?.getAttribute('data-src') || null;

            results.push({
              ebayItemId,
              title,
              priceText,
              dateText,
              conditionText,
              itemUrl: `https://www.ebay.fr/itm/${ebayItemId}`,
              imageUrl,
            });

            if (results.length >= limit) break;
          }

          return results;
        }, maxItemsPerCard);

        summary.rawListingsFound += rawItems.length;

        for (const raw of rawItems) {
          if (knownEbayIds.has(raw.ebayItemId)) {
            // Si déjà vu lors de cette session sur une autre carte, fusionner matched_card_ids
            const existingInBatch = pendingToInsertMap.get(raw.ebayItemId);
            if (existingInBatch && !existingInBatch.matched_card_ids.includes(card.id)) {
              existingInBatch.matched_card_ids.push(card.id);
              existingInBatch.is_lot_suspected = true;
            } else {
              summary.alreadyExistingCount++;
            }
            continue;
          }

          const price = parseFrenchEbayPrice(raw.priceText);
          if (price === null) {
            summary.filteredOutCount++;
            continue;
          }

          const evaluation = evaluateListingForCard(
            raw.title,
            raw.conditionText,
            card,
            allCards
          );

          if (!evaluation.isValid) {
            summary.filteredOutCount++;
            continue;
          }

          const saleDate = parseFrenchEbayDate(raw.dateText);

          knownEbayIds.add(raw.ebayItemId);
          pendingToInsertMap.set(raw.ebayItemId, {
            ebay_item_id: raw.ebayItemId,
            title: raw.title,
            total_price: price,
            sale_date: saleDate,
            condition_label: evaluation.conditionLabel,
            item_url: raw.itemUrl,
            image_url: raw.imageUrl,
            is_lot_suspected: evaluation.isLotSuspected,
            matched_card_ids: evaluation.matchedCardIds,
            status: 'PENDING',
          });
        }
      } catch (cardErr: unknown) {
        const msg = cardErr instanceof Error ? cardErr.message : String(cardErr);
        summary.errors.push(`[${card.id}] ${msg}`);
      }

      if (i < cardsToScrape.length - 1 && delayMs > 0) {
        await new Promise((res) => setTimeout(res, delayMs));
      }
    }
  } finally {
    await browser.close();
  }

  const rowsToInsert = Array.from(pendingToInsertMap.values());
  if (rowsToInsert.length > 0) {
    const { error: insertErr } = await supabase
      .from('pending_scraped_sales')
      .upsert(rowsToInsert, { onConflict: 'ebay_item_id', ignoreDuplicates: true });

    if (insertErr) {
      throw new Error(`Erreur insertion pending_scraped_sales: ${insertErr.message}`);
    }

    summary.insertedCount = rowsToInsert.length;
    summary.insertedItems = rowsToInsert.map((r) => ({
      ebay_item_id: r.ebay_item_id,
      title: r.title,
      total_price: r.total_price,
      sale_date: r.sale_date,
      is_lot_suspected: r.is_lot_suspected,
      matched_card_ids: r.matched_card_ids,
    }));
  }

  summary.completedAt = new Date().toISOString();
  if (summary.captchaDetected) {
    summary.status = 'CAPTCHA';
  } else if (
    summary.errors.length > 0 &&
    summary.rawListingsFound === 0 &&
    summary.errors.length >= summary.cardsScanned
  ) {
    summary.status = 'ERREUR';
  } else {
    summary.status = 'OK';
  }

  await writeLastScrapeHealth(
    {
      completedAt: summary.completedAt,
      status: summary.status,
      cardsScanned: summary.cardsScanned,
      rawListingsFound: summary.rawListingsFound,
      filteredOutCount: summary.filteredOutCount,
      alreadyExistingCount: summary.alreadyExistingCount,
      insertedCount: summary.insertedCount,
      captchaDetected: summary.captchaDetected,
      errorCount: summary.errors.length,
      errors: summary.errors,
    },
    supabase
  );

  return summary;
}
