import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { Card } from '@/types/database';
import { getServiceSupabase } from '@/lib/supabase';
import {
  buildEbaySoldSearchUrl,
  buildSearchQueryForCard,
  evaluateListingForCard,
  parseFrenchEbayDate,
  parseFrenchEbayPrice,
  writeLastScrapeHealth,
  type RawEbayScrapedItem,
  type ScrapeHealthStatus,
} from '@/lib/ebay-filtering';

export {
  buildEbaySoldSearchUrl,
  buildSearchQueryForCard,
  detectConditionLabel,
  evaluateListingForCard,
  extractEbayItemId,
  normalizeText,
  parseFrenchEbayDate,
  parseFrenchEbayPrice,
  processAndImportCardListings,
  readLastScrapeHealth,
  writeLastScrapeHealth,
  type RawEbayScrapedItem,
  type RawScrapedListingInput,
  type ScrapeHealthSnapshot,
  type ScrapeHealthStatus,
} from '@/lib/ebay-filtering';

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

/**
 * Exécute le scraping Playwright sur eBay FR pour une liste de cartes (CLI legacy).
 * En production, le flux principal passe désormais par l'extension Brave MV3 + `/api/extension/*`.
 */
export async function runEbayScraperForCards(
  cardsToScrape: Card[],
  allCards: Card[],
  options?: { maxItemsPerCard?: number; delayMsBetweenCards?: number }
): Promise<ScrapeResultSummary> {
  const maxItemsPerCard = options?.maxItemsPerCard ?? 8;
  const delayMs = options?.delayMsBetweenCards ?? 1200;

  const supabase = getServiceSupabase();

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

      const searchQuery = buildSearchQueryForCard(card);
      const url = buildEbaySoldSearchUrl(searchQuery);

      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await page
          .waitForSelector('ul.srp-results, .s-card, .s-item, .srp-river-results', {
            timeout: 8000,
          })
          .catch(() => null);

        const pageDiagnostics = await page.evaluate(() => {
          const href = window.location.href.toLowerCase();
          const pageTitle = (document.title || '').trim();
          const bodyText = (document.body?.innerText || '').slice(0, 1500);
          const snippet = `${pageTitle} ${bodyText}`;

          const isCaptcha =
            href.includes('/splashui/captcha') ||
            href.includes('/captcha') ||
            Boolean(
              document.querySelector(
                '#captcha-form, iframe[src*="captcha"], .g-recaptcha, #px-captcha'
              )
            ) ||
            /pardon our interruption|verify you are human|v[eé]rifier que vous [eê]tes humain|security measure/i.test(
              snippet
            );

          const isBlockedErrorPage =
            /error page\s*\|\s*ebay|something went wrong on our end|access denied|service unavailable|une erreur s['’]est produite/i.test(
              snippet
            );

          const hasResultsContainer = Boolean(
            document.querySelector('ul.srp-results, .srp-river-results')
          );

          const hasLegitZeroResults =
            /0\s+r[eé]sultat|aucun\s+r[eé]sultat|no exact matches found|0 results/i.test(
              bodyText
            );

          return {
            pageTitle,
            isCaptcha,
            isBlockedErrorPage,
            hasResultsContainer,
            hasLegitZeroResults,
          };
        });

        if (pageDiagnostics.isCaptcha || pageDiagnostics.isBlockedErrorPage) {
          summary.captchaDetected = true;
          summary.status = 'CAPTCHA';
          const reasonPrefix = pageDiagnostics.isCaptcha
            ? '[CAPTCHA] Blocage anti-bot eBay détecté'
            : '[BLOQUÉ PAR EBAY] Page d’erreur anti-bot renvoyée par eBay';
          summary.errors.push(
            `${reasonPrefix} sur ${card.id} (${card.name}) — titre: "${pageDiagnostics.pageTitle}".`
          );
          break;
        }

        if (!pageDiagnostics.hasResultsContainer && !pageDiagnostics.hasLegitZeroResults) {
          summary.errors.push(
            `[ERREUR SÉLECTEUR] Conteneur de résultats eBay absent sur ${card.id} (${card.name}) — titre: "${pageDiagnostics.pageTitle}".`
          );
          continue;
        }

        const rawItems: RawEbayScrapedItem[] = await page.evaluate((limit: number) => {
          const results: RawEbayScrapedItem[] = [];
          const listElements = Array.from(document.querySelectorAll('ul.srp-results > li'));
          const candidateElements =
            listElements.length > 0
              ? listElements
              : Array.from(
                  document.querySelectorAll(
                    '.srp-river-results li.s-card, .srp-river-results li.s-item'
                  )
                );

          for (const el of candidateElements) {
            if (
              el.classList.contains('srp-river-answer--REWRITE_START') ||
              el.textContent?.includes('Résultats correspondant à moins de mots') ||
              el.textContent?.includes('Results matching fewer words')
            ) {
              break;
            }

            const isCardLayout =
              el.classList.contains('s-card') || Boolean(el.querySelector('.s-card__title'));
            const isLegacyItemLayout = el.classList.contains('s-item');
            if (!isCardLayout && !isLegacyItemLayout) continue;

            const linkEl = (el.querySelector('a.s-card__link') ||
              el.querySelector('a.s-item__link') ||
              el.querySelector('a[href*="/itm/"]')) as HTMLAnchorElement | null;
            const titleEl =
              el.querySelector('.s-card__title') || el.querySelector('.s-item__title');
            const priceEl =
              el.querySelector('.s-card__price') || el.querySelector('.s-item__price');
            const dateEl =
              el.querySelector('.s-card__caption') ||
              el.querySelector('.s-item__caption--signal') ||
              el.querySelector('.s-item__title--tag') ||
              el.querySelector('.s-item__endedDate') ||
              el.querySelector('.POSITIVE');
            const condEl =
              el.querySelector('.s-card__subtitle') || el.querySelector('.SECONDARY_INFO');
            const imgEl = (el.querySelector('img.s-card__image') ||
              el.querySelector('.s-item__image-img') ||
              el.querySelector('img')) as HTMLImageElement | null;

            if (!linkEl || !titleEl || !priceEl) continue;

            const href = linkEl.href || '';
            const idMatch =
              href.match(/\/itm\/(\d+)/) ||
              el.getAttribute('data-listingid')?.match(/^(\d+)$/) ||
              el.getAttribute('data-view')?.match(/iid:(\d+)/);
            const ebayItemId = idMatch ? idMatch[1] : '';
            if (!ebayItemId) continue;

            const titleClone = titleEl.cloneNode(true) as HTMLElement;
            titleClone.querySelectorAll('.clipped').forEach((n) => n.remove());
            const title = (titleClone.textContent || '')
              .replace(/^Nouvelle annonce\s*/i, '')
              .replace(/La page s['’]ouvre dans une nouvelle fen[eê]tre.*$/i, '')
              .replace(/\s+/g, ' ')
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
              itemUrl: `https://www.ebay.fr/itm/${ebayItemId}?nordt=true&orig_cvip=true`,
              imageUrl,
            });

            if (results.length >= limit) break;
          }

          return results;
        }, maxItemsPerCard);

        summary.rawListingsFound += rawItems.length;

        for (const raw of rawItems) {
          if (knownEbayIds.has(raw.ebayItemId)) {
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
  } else if (summary.errors.length > 0 && summary.rawListingsFound === 0) {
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
