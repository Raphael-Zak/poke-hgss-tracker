import * as dotenv from 'dotenv';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { chromium, Page } from 'playwright';

// Charge .env.local en développement local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

const INIT_SALE_DATE = '2026-11-15';
const PROGRESS_FILE_PATH = path.join(os.tmpdir(), 'poke-hgss-cardmarket-progress.json');

type SetKey = 'hgss1' | 'hgss2' | 'hgss3' | 'hgss4' | 'hsp' | 'swshp' | 'cel25c' | 'cel30c';

interface CardmarketTarget {
  setKey: SetKey;
  setCode: string; // Code d'extension Cardmarket (HS, UL, UD, TM, HGSS, SWSH, CEL, 30C)
  frName: string;
  enName: string;
  numToken: string;
}

interface ScrapeProgressState {
  date: string; // YYYY-MM-DD
  completedCards: Record<string, number>;
}

const SET_LABELS: Record<SetKey, string> = {
  hgss1: 'HeartGold & SoulSilver (HS)',
  hgss2: 'Déchaînement / Unleashed (UL)',
  hgss3: 'Indomptable / Undaunted (UD)',
  hgss4: 'Triomphe / Triumphant (TM)',
  hsp: 'HGSS Black Star Promos (HGSS)',
  swshp: 'SWSH Black Star Promos (SWSH)',
  cel25c: 'Célébrations : Collection Classique (CEL)',
  cel30c: '30th Celebration (30C)',
};

const CARDMARKET_TARGETS: Record<string, CardmarketTarget> = {
  // 1. HeartGold & SoulSilver (hgss1 — code HS)
  'hgss1-105': { setKey: 'hgss1', setCode: 'HS', frName: 'Pharamp', enName: 'Ampharos', numToken: '105' },
  'hgss1-106': { setKey: 'hgss1', setCode: 'HS', frName: 'Leuphorie', enName: 'Blissey', numToken: '106' },
  'hgss1-107': { setKey: 'hgss1', setCode: 'HS', frName: 'Donphan', enName: 'Donphan', numToken: '107' },
  'hgss1-108': { setKey: 'hgss1', setCode: 'HS', frName: 'Aligatueur', enName: 'Feraligatr', numToken: '108' },
  'hgss1-109': { setKey: 'hgss1', setCode: 'HS', frName: 'Meganium', enName: 'Meganium', numToken: '109' },
  'hgss1-110': { setKey: 'hgss1', setCode: 'HS', frName: 'Typhlosion', enName: 'Typhlosion', numToken: '110' },
  'hgss1-111': { setKey: 'hgss1', setCode: 'HS', frName: 'Ho-Oh', enName: 'Ho-Oh', numToken: '111' },
  'hgss1-112': { setKey: 'hgss1', setCode: 'HS', frName: 'Ho-Oh', enName: 'Ho-Oh', numToken: '112' },
  'hgss1-113': { setKey: 'hgss1', setCode: 'HS', frName: 'Lugia', enName: 'Lugia', numToken: '113' },
  'hgss1-114': { setKey: 'hgss1', setCode: 'HS', frName: 'Lugia', enName: 'Lugia', numToken: '114' },

  // 2. Déchaînement (hgss2 — code UL)
  'hgss2-84': { setKey: 'hgss2', setCode: 'UL', frName: 'Nostenfer', enName: 'Crobat', numToken: '84' },
  'hgss2-85': { setKey: 'hgss2', setCode: 'UL', frName: 'Hyporoi', enName: 'Kingdra', numToken: '85' },
  'hgss2-86': { setKey: 'hgss2', setCode: 'UL', frName: 'Lanturn', enName: 'Lanturn', numToken: '86' },
  'hgss2-87': { setKey: 'hgss2', setCode: 'UL', frName: 'Steelix', enName: 'Steelix', numToken: '87' },
  'hgss2-88': { setKey: 'hgss2', setCode: 'UL', frName: 'Tyranocif', enName: 'Tyranitar', numToken: '88' },
  'hgss2-89': { setKey: 'hgss2', setCode: 'UL', frName: 'Ursaring', enName: 'Ursaring', numToken: '89' },
  'hgss2-90': { setKey: 'hgss2', setCode: 'UL', frName: 'Entei Raikou', enName: 'Entei Raikou', numToken: '90' },
  'hgss2-91': { setKey: 'hgss2', setCode: 'UL', frName: 'Entei Raikou', enName: 'Entei Raikou', numToken: '91' },
  'hgss2-92': { setKey: 'hgss2', setCode: 'UL', frName: 'Raikou Suicune', enName: 'Raikou Suicune', numToken: '92' },
  'hgss2-93': { setKey: 'hgss2', setCode: 'UL', frName: 'Raikou Suicune', enName: 'Raikou Suicune', numToken: '93' },
  'hgss2-94': { setKey: 'hgss2', setCode: 'UL', frName: 'Suicune Entei', enName: 'Suicune Entei', numToken: '94' },
  'hgss2-95': { setKey: 'hgss2', setCode: 'UL', frName: 'Suicune Entei', enName: 'Suicune Entei', numToken: '95' },

  // 3. Indomptable (hgss3 — code UD)
  'hgss3-81': { setKey: 'hgss3', setCode: 'UD', frName: 'Mentali', enName: 'Espeon', numToken: '81' },
  'hgss3-82': { setKey: 'hgss3', setCode: 'UD', frName: 'Demolosse', enName: 'Houndoom', numToken: '82' },
  'hgss3-83': { setKey: 'hgss3', setCode: 'UD', frName: 'Raichu', enName: 'Raichu', numToken: '83' },
  'hgss3-84': { setKey: 'hgss3', setCode: 'UD', frName: 'Cizayox', enName: 'Scizor', numToken: '84' },
  'hgss3-85': { setKey: 'hgss3', setCode: 'UD', frName: 'Roigada', enName: 'Slowking', numToken: '85' },
  'hgss3-86': { setKey: 'hgss3', setCode: 'UD', frName: 'Noctali', enName: 'Umbreon', numToken: '86' },
  'hgss3-87': { setKey: 'hgss3', setCode: 'UD', frName: 'Kyogre Groudon', enName: 'Kyogre Groudon', numToken: '87' },
  'hgss3-88': { setKey: 'hgss3', setCode: 'UD', frName: 'Kyogre Groudon', enName: 'Kyogre Groudon', numToken: '88' },
  'hgss3-89': { setKey: 'hgss3', setCode: 'UD', frName: 'Rayquaza Deoxys', enName: 'Rayquaza Deoxys', numToken: '89' },
  'hgss3-90': { setKey: 'hgss3', setCode: 'UD', frName: 'Rayquaza Deoxys', enName: 'Rayquaza Deoxys', numToken: '90' },

  // 4. Triomphe (hgss4 — code TM)
  'hgss4-91': { setKey: 'hgss4', setCode: 'TM', frName: 'Absol', enName: 'Absol', numToken: '91' },
  'hgss4-92': { setKey: 'hgss4', setCode: 'TM', frName: 'Celebi', enName: 'Celebi', numToken: '92' },
  'hgss4-93': { setKey: 'hgss4', setCode: 'TM', frName: 'Electrode', enName: 'Electrode', numToken: '93' },
  'hgss4-94': { setKey: 'hgss4', setCode: 'TM', frName: 'Ectoplasma', enName: 'Gengar', numToken: '94' },
  'hgss4-95': { setKey: 'hgss4', setCode: 'TM', frName: 'Mackogneur', enName: 'Machamp', numToken: '95' },
  'hgss4-96': { setKey: 'hgss4', setCode: 'TM', frName: 'Magnezone', enName: 'Magnezone', numToken: '96' },
  'hgss4-97': { setKey: 'hgss4', setCode: 'TM', frName: 'Mew', enName: 'Mew', numToken: '97' },
  'hgss4-98': { setKey: 'hgss4', setCode: 'TM', frName: 'Yanmega', enName: 'Yanmega', numToken: '98' },
  'hgss4-99': { setKey: 'hgss4', setCode: 'TM', frName: 'Darkrai Cresselia', enName: 'Darkrai Cresselia', numToken: '99' },
  'hgss4-100': { setKey: 'hgss4', setCode: 'TM', frName: 'Darkrai Cresselia', enName: 'Darkrai Cresselia', numToken: '100' },
  'hgss4-101': { setKey: 'hgss4', setCode: 'TM', frName: 'Palkia Dialga', enName: 'Palkia Dialga', numToken: '101' },
  'hgss4-102': { setKey: 'hgss4', setCode: 'TM', frName: 'Palkia Dialga', enName: 'Palkia Dialga', numToken: '102' },

  // 5. Promos Black Star HGSS & 25 ans
  'hsp-hgss07': { setKey: 'hsp', setCode: 'HGSS', frName: 'Aligatueur', enName: 'Feraligatr', numToken: 'HGSS07' },
  'hsp-hgss08': { setKey: 'hsp', setCode: 'HGSS', frName: 'Meganium', enName: 'Meganium', numToken: 'HGSS08' },
  'hsp-hgss09': { setKey: 'hsp', setCode: 'HGSS', frName: 'Typhlosion', enName: 'Typhlosion', numToken: 'HGSS09' },
  'swshp-swsh132': { setKey: 'swshp', setCode: 'SWSH', frName: 'Lanssorien', enName: 'Dragapult', numToken: 'SWSH132' },
  'cel25c-107': { setKey: 'cel25c', setCode: 'CEL', frName: 'Donphan', enName: 'Donphan', numToken: '107' },

  // 6. 30e Anniversaire (cel30c — code 30C)
  'cel30c-94': { setKey: 'cel30c', setCode: '30C', frName: 'Ectoplasma', enName: 'Gengar', numToken: '94' },
  'cel30c-99': { setKey: 'cel30c', setCode: '30C', frName: 'Darkrai Cresselia', enName: 'Darkrai Cresselia', numToken: '99' },
  'cel30c-100': { setKey: 'cel30c', setCode: '30C', frName: 'Darkrai Cresselia', enName: 'Darkrai Cresselia', numToken: '100' },
};

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadTodayProgress(): ScrapeProgressState {
  const today = getTodayIsoDate();
  try {
    if (fs.existsSync(PROGRESS_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PROGRESS_FILE_PATH, 'utf-8')) as ScrapeProgressState;
      if (parsed && parsed.date === today && parsed.completedCards) {
        return parsed;
      }
    }
  } catch {
    // Ignore fichier corrompu
  }
  return { date: today, completedCards: {} };
}

function saveTodayProgress(state: ScrapeProgressState): void {
  fs.writeFileSync(PROGRESS_FILE_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

function resetTodayProgress(): ScrapeProgressState {
  const fresh: ScrapeProgressState = { date: getTodayIsoDate(), completedCards: {} };
  saveTodayProgress(fresh);
  return fresh;
}

function waitForEnter(promptMessage: string): Promise<void> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(promptMessage, () => {
      rl.close();
      resolve();
    });
  });
}

function randomGentleDelayMs(): number {
  // Cadence douce : 4000 à 6000 ms entre chaque navigation
  return Math.floor(Math.random() * 2001) + 4000;
}

async function waitForUserIfCloudflare(page: Page) {
  let warned = false;
  while (true) {
    const title = await page.title().catch(() => '');
    const isChallenge =
      title.includes('Just a moment') ||
      title.includes('Un instant') ||
      title.includes('Attention Required') ||
      (await page
        .locator('iframe[src*="challenges.cloudflare.com"], #challenge-running, #challenge-stage')
        .count()
        .catch(() => 0)) > 0;

    if (!isChallenge) {
      if (warned) {
        await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(2000);
        console.log('   ✅ Vérification Cloudflare validée et cookie cf_clearance enregistré !');
      }
      break;
    }

    if (!warned) {
      console.log(
        '   ⏳ Protection Cloudflare détectée dans Brave : valide la case une fois, le cookie de session sera conservé...'
      );
      warned = true;
    }
    await page.waitForTimeout(1500);
  }
}

async function isRateLimitedPage(page: Page, statusCode?: number): Promise<boolean> {
  if (statusCode === 429) return true;
  const bodyText = await page
    .evaluate(() => (document.body?.innerText || document.documentElement?.innerText || '').trim())
    .catch(() => '');
  const lower = bodyText.toLowerCase();
  return (
    lower.includes('please login and retry') ||
    lower.includes('too many requests') ||
    lower.includes('rate limit')
  );
}

async function gotoWithRateLimitGuard(
  page: Page,
  url: string,
  applyGentleDelayBefore = true
): Promise<void> {
  if (applyGentleDelayBefore) {
    await page.waitForTimeout(randomGentleDelayMs());
  }

  let response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitForUserIfCloudflare(page);

  while (await isRateLimitedPage(page, response?.status())) {
    console.log('\n   🛑 BLOCAGE RATE-LIMIT CARDMARKET DÉTECTÉ ("Please login and retry." / HTTP 429)');
    console.log(`   🔗 URL bloquée : ${url}`);
    console.log(
      '   💡 Action requise : Connecte-toi à ton compte Cardmarket dans la fenêtre Brave ouverte (ou attends 1 à 2 minutes).'
    );
    await waitForEnter(
      '   ⌨️  Appuie sur [Entrée] dans ce terminal dès que tu es prêt pour relancer cette même page... '
    );

    response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitForUserIfCloudflare(page);
    await page.waitForTimeout(1000);
  }
}

async function checkCardmarketLoginAndPromptIfNeeded(page: Page): Promise<void> {
  const isGuest = await page
    .evaluate(() => {
      // Si un lien/formulaire de Login est présent ou qu'aucun lien de déconnexion/compte n'existe
      const hasLogout =
        !!document.querySelector('a[href*="/Logout"]') ||
        !!document.querySelector('#user-account, .avatar-account');
      if (hasLogout) return false;

      const hasLoginInput =
        !!document.querySelector('input[name="username"]') ||
        !!document.querySelector('form[action*="/Login"]');
      const links = Array.from(document.querySelectorAll('a, button, span'));
      const hasLoginText = links.some((el) => {
        const t = (el.textContent || '').trim().toLowerCase();
        return t === 'connexion' || t === 'se connecter' || t === 'login' || t === 'log in';
      });
      return hasLoginInput || hasLoginText;
    })
    .catch(() => true);

  if (isGuest) {
    console.log(
      '\n🔐 Session Cardmarket en mode INVITÉ détectée (le mode invité subit un rate-limit strict après quelques cartes).'
    );
    await waitForEnter(
      '👉 Connecte-toi d’abord à Cardmarket dans la fenêtre Brave puis appuie sur [Entrée] (ou appuie sur [Entrée] pour continuer en invité) : '
    );
  } else {
    console.log('   ✅ Session utilisateur Cardmarket connectée détectée !');
  }
}

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

async function fetchExpansionIdMap(page: Page): Promise<Record<SetKey, string>> {
  console.log('\n📂 Chargement de /fr/Pokemon/Products/Singles pour extraire les idExpansion...');
  await gotoWithRateLimitGuard(
    page,
    'https://www.cardmarket.com/fr/Pokemon/Products/Singles',
    false
  );
  await page.waitForSelector('select[name="idExpansion"]', { timeout: 15000 }).catch(() => null);

  const options = await page.evaluate(() => {
    const select = document.querySelector<HTMLSelectElement>('select[name="idExpansion"]');
    if (!select) return [];
    return Array.from(select.options)
      .map((opt) => ({
        value: opt.value.trim(),
        text: (opt.textContent || '').replace(/\s+/g, ' ').trim(),
      }))
      .filter((opt) => /^\d+$/.test(opt.value) && Number(opt.value) > 0);
  });

  if (options.length === 0) {
    throw new Error(
      'Impossible de lire les <option> de <select name="idExpansion"> sur /fr/Pokemon/Products/Singles'
    );
  }

  const pickBestOption = (
    predicate: (normText: string, rawText: string) => boolean
  ): { value: string; text: string } | undefined => {
    const matches = options.filter((o) => predicate(normalizeText(o.text), o.text));
    // En cas de correspondances multiples (ex: extension principale vs kit/deck), privilégie le libellé le plus court
    matches.sort((a, b) => a.text.length - b.text.length);
    return matches[0];
  };

  const matchers: Record<SetKey, (norm: string) => boolean> = {
    hgss1: (norm) =>
      norm.includes('heartgold') &&
      norm.includes('soulsilver') &&
      !norm.includes('promo') &&
      !norm.includes('trainer') &&
      !norm.includes('kit'),
    hgss2: (norm) => norm.includes('dechainement') || norm.includes('unleashed'),
    hgss3: (norm) => norm.includes('indomptable') || norm.includes('undaunted'),
    hgss4: (norm) => norm.includes('triomphe') || norm.includes('triumphant'),
    hsp: (norm) =>
      (norm.includes('hgss') || (norm.includes('heartgold') && norm.includes('soulsilver'))) &&
      norm.includes('promo'),
    swshp: (norm) =>
      (norm.includes('swsh') ||
        (norm.includes('epee') && norm.includes('bouclier')) ||
        (norm.includes('sword') && norm.includes('shield'))) &&
      norm.includes('promo'),
    cel25c: (norm) =>
      norm.includes('celebration') &&
      !norm.includes('30') &&
      !norm.includes('chinese') &&
      !norm.includes('chinois') &&
      !norm.includes('promo'),
    cel30c: (norm) =>
      (norm.includes('30th') || norm.includes('30e') || /\b30\b/.test(norm)) &&
      (norm.includes('celebration') ||
        norm.includes('anniversaire') ||
        norm.includes('anniversary')) &&
      !norm.includes('chinese') &&
      !norm.includes('chinois') &&
      !norm.includes('promo'),
  };

  const result = {} as Record<SetKey, string>;
  console.log('🗺️  Mapping set -> idExpansion détecté sur Cardmarket :');

  for (const setKey of Object.keys(matchers) as SetKey[]) {
    const found = pickBestOption((norm) => matchers[setKey](norm));
    if (!found) {
      if (setKey === 'cel30c') {
        const candidates30 = options
          .filter((o) => o.text.toLowerCase().includes('30'))
          .map((o) => `${o.value}="${o.text}"`)
          .join(', ');
        console.warn(
          `   ⚠️ ${setKey.padEnd(6)} => Aucune extension "30th Celebration" (hors Chinese/Promo) trouvée. Options contenant "30": [${candidates30 || 'aucune'}]`
        );
        result[setKey] = '';
        continue;
      }
      throw new Error(
        `idExpansion introuvable pour "${setKey}" (${SET_LABELS[setKey]}) parmi ${options.length} options.`
      );
    }
    result[setKey] = found.value;
    console.log(`   • ${setKey.padEnd(6)} => idExpansion=${found.value.padEnd(6)} ("${found.text}")`);
  }

  return result;
}

function computeReliableAverage(rawPrices: number[]): {
  average: number | null;
  retainedPrices: number[];
  excludedOutlier: number | null;
} {
  const valid = rawPrices.filter((p) => !isNaN(p) && p > 0);
  if (valid.length === 0) {
    return { average: null, retainedPrices: [], excludedOutlier: null };
  }

  let startIndex = 0;
  let excludedOutlier: number | null = null;

  // Si la 1re offre est aberrante (< 50% de la 2e offre), on l'exclut
  if (valid.length >= 2 && valid[0] < valid[1] * 0.5) {
    excludedOutlier = valid[0];
    startIndex = 1;
  }

  // On retient les 3 à 5 premières offres valides
  const windowPrices = valid.slice(startIndex, startIndex + 5);
  if (windowPrices.length === 0) {
    return { average: valid[0], retainedPrices: [valid[0]], excludedOutlier: null };
  }

  const sum = windowPrices.reduce((acc, p) => acc + p, 0);
  const avg = Number((sum / windowPrices.length).toFixed(2));
  return { average: avg, retainedPrices: windowPrices, excludedOutlier };
}

async function extractOfferPricesFromProductPage(
  page: Page
): Promise<{ prices: number[]; rawFirstThree: string[]; rowCount: number }> {
  await page
    .waitForSelector('div[id^="articleRow"], .table-body .article-row, .article-table', {
      timeout: 8000,
    })
    .catch(() => null);

  return page.evaluate(() => {
    const prices: number[] = [];
    const rawFirstThree: string[] = [];

    const rowNodes = Array.from(
      document.querySelectorAll(
        'div[id^="articleRow"], .table-body .article-row, .article-table .article-row, .table-body > .row'
      )
    );

    for (const row of rowNodes) {
      const priceContainer =
        row.querySelector('.price-container') ||
        row.querySelector('.col-offer') ||
        row.querySelector('.color-primary.fw-bold') ||
        row;

      const containerText = (priceContainer?.textContent || '').replace(/\s+/g, ' ').trim();
      const euroMatches = containerText.match(/\d{1,3}(?:\.\d{3})*,\d{2}\s*€/g);

      if (euroMatches && euroMatches.length > 0) {
        const rawPriceText = euroMatches[0].trim();
        const normalized = rawPriceText
          .replace(/[^\d,.-]/g, '')
          .replace(/\./g, '')
          .replace(',', '.');
        const val = parseFloat(normalized);

        if (!isNaN(val) && val > 0) {
          prices.push(val);
          if (rawFirstThree.length < 3) {
            const condBadge =
              row.querySelector('.article-condition .badge, .badge')?.textContent?.trim() || '?';
            const sellerName =
              row.querySelector('.seller-name a, .seller-info a')?.textContent?.trim() || '';
            rawFirstThree.push(
              `#${rawFirstThree.length + 1} [État: ${condBadge}${
                sellerName ? ` | Vendeur: ${sellerName}` : ''
              }] Texte brut prix: "${rawPriceText}" => ${val.toFixed(2)} €`
            );
          }
        }
      }
    }

    return {
      prices,
      rawFirstThree,
      rowCount: rowNodes.length,
    };
  });
}

async function findMatchingSingleLinkOnExpansionPage(
  page: Page,
  target: CardmarketTarget
): Promise<{ matchedHref: string | null; firstFiveLinks: string[]; totalLinks: number }> {
  return page.evaluate(
    ({ setCode, numToken }) => {
      const anchors = Array.from(
        document.querySelectorAll<HTMLAnchorElement>('a[href*="/Products/Singles/"]')
      );

      const uniqueMap = new Map<string, { text: string; rowText: string }>();
      for (const a of anchors) {
        const cleanHref = a.href.split('?')[0];
        // Ignore les liens qui pointent simplement vers l'index /Products/Singles sans slug de carte
        const afterSingles = cleanHref.split('/Products/Singles/')[1] || '';
        if (!afterSingles.includes('/')) continue;

        const txt = (a.textContent || '').replace(/\s+/g, ' ').trim();
        const rowEl = a.closest('div[id^="productRow"], .table-body .row, tr');
        const rowText = (rowEl?.textContent || '').replace(/\s+/g, ' ').trim();

        const existing = uniqueMap.get(cleanHref);
        if (!existing || (!existing.text && txt)) {
          uniqueMap.set(cleanHref, {
            text: txt,
            rowText: rowText || existing?.rowText || '',
          });
        }
      }

      const allLinks = Array.from(uniqueMap.entries()).map(([href, meta]) => ({
        href,
        text: meta.text,
        rowText: meta.rowText,
      }));

      const firstFiveLinks = allLinks
        .slice(0, 5)
        .map((item) => (item.text ? `${item.href} ("${item.text}")` : item.href));

      if (allLinks.length === 0) {
        return { matchedHref: null, firstFiveLinks, totalLinks: 0 };
      }

      const numDigits = numToken.replace(/^[a-z]+/i, '');
      const codeAndNumRegex = new RegExp(
        `(?:^|[^a-z0-9])${setCode}[\\s-]*0*${numDigits}(?:$|[^0-9])`,
        'i'
      );
      const exactTokenRegex = new RegExp(`(?:^|[^a-z0-9])${numToken}(?:$|[^0-9])`, 'i');
      const digitsOnlyRegex = new RegExp(`(?:^|[^0-9])0*${numDigits}(?:$|[^0-9])`, 'i');

      // 1. Priorité au lien dont le href ou le texte contient le code + numéro ou le token exact (ex: 94, HGSS07, SWSH132)
      const directMatch = allLinks.find(
        ({ href, text }) =>
          codeAndNumRegex.test(href) ||
          codeAndNumRegex.test(text) ||
          exactTokenRegex.test(href) ||
          exactTokenRegex.test(text) ||
          digitsOnlyRegex.test(href) ||
          digitsOnlyRegex.test(text)
      );
      if (directMatch) {
        return { matchedHref: directMatch.href, firstFiveLinks, totalLinks: allLinks.length };
      }

      // 2. Vérifie dans le texte de la ligne du tableau (colonne numéro de carte sur /Products/Singles)
      const rowMatch = allLinks.find(
        ({ rowText }) =>
          codeAndNumRegex.test(rowText) ||
          exactTokenRegex.test(rowText) ||
          digitsOnlyRegex.test(rowText)
      );
      if (rowMatch) {
        return { matchedHref: rowMatch.href, firstFiveLinks, totalLinks: allLinks.length };
      }

      return { matchedHref: null, firstFiveLinks, totalLinks: allLinks.length };
    },
    {
      setCode: target.setCode,
      numToken: target.numToken,
    }
  );
}

function buildNameSearchQueries(target: CardmarketTarget): string[] {
  const queries: string[] = [target.frName];
  if (target.enName.toLowerCase() !== target.frName.toLowerCase()) {
    queries.push(target.enName);
  }
  // Pour les cartes LEGEND à double nom (ex: "Darkrai Cresselia"), ajoute le 1er Pokémon en repli si la recherche combinée donne 0 résultat
  if (target.frName.includes(' ')) {
    const firstWord = target.frName.split(' ')[0];
    if (firstWord && !queries.includes(firstWord)) {
      queries.push(firstWord);
    }
  }
  return queries;
}

async function resolveProductUrlForCard(
  page: Page,
  target: CardmarketTarget,
  expansionIdMap: Record<SetKey, string>
): Promise<string | null> {
  const idExpansion = expansionIdMap[target.setKey];
  if (!idExpansion) {
    console.log(
      `   ⚠️ Aucun idExpansion valide trouvé pour ${target.setKey} -> recherche ignorée pour éviter toute confusion d'extension.`
    );
    return null;
  }
  const nameQueries = buildNameSearchQueries(target);

  let lastFirstFiveLinks: string[] = [];
  let lastSearchUrl = '';

  for (const nameQuery of nameQueries) {
    const searchUrl = `https://www.cardmarket.com/fr/Pokemon/Products/Singles?idExpansion=${encodeURIComponent(
      idExpansion
    )}&searchString=${encodeURIComponent(nameQuery)}`;
    lastSearchUrl = searchUrl;

    await gotoWithRateLimitGuard(page, searchUrl, true);
    await page.waitForTimeout(800);

    // Cas où Cardmarket redirige directement vers la fiche unique du produit
    const currentUrl = page.url();
    const afterSingles = currentUrl.split('?')[0].split('/Products/Singles/')[1] || '';
    if (afterSingles.includes('/')) {
      return currentUrl.split('?')[0].replace('/en/Pokemon/', '/fr/Pokemon/');
    }

    const { matchedHref, firstFiveLinks, totalLinks } =
      await findMatchingSingleLinkOnExpansionPage(page, target);

    if (firstFiveLinks.length > 0) {
      lastFirstFiveLinks = firstFiveLinks;
    }

    if (matchedHref) {
      return matchedHref.split('?')[0].replace('/en/Pokemon/', '/fr/Pokemon/');
    }

    // Si on a déjà des résultats dans cette extension mais qu'aucun ne porte le numéro, inutile de tester d'autres langues sauf si 0 résultat
    if (totalLinks > 0 && nameQuery === target.enName) {
      break;
    }
  }

  // Repli global par code promo / numéro (notamment pour swshp-swsh132 -> searchString=SWSH132)
  const fallbackGlobalQueries =
    target.setKey === 'swshp' || target.setKey === 'hsp'
      ? [target.numToken, `${target.enName} ${target.numToken}`, `${target.frName} ${target.numToken}`]
      : [`${target.enName} ${target.numToken}`];

  for (const globalQuery of fallbackGlobalQueries) {
    const globalSearchUrl = `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(
      globalQuery
    )}`;
    lastSearchUrl = globalSearchUrl;
    console.log(
      `   🔄 Repli recherche globale Cardmarket : ${globalSearchUrl}`
    );

    await gotoWithRateLimitGuard(page, globalSearchUrl, true);
    await page.waitForTimeout(800);

    const currentUrl = page.url();
    const afterSingles = currentUrl.split('?')[0].split('/Products/Singles/')[1] || '';
    if (afterSingles.includes('/')) {
      return currentUrl.split('?')[0].replace('/en/Pokemon/', '/fr/Pokemon/');
    }

    const { matchedHref, firstFiveLinks } = await findMatchingSingleLinkOnExpansionPage(
      page,
      target
    );
    if (firstFiveLinks.length > 0) {
      lastFirstFiveLinks = firstFiveLinks;
    }
    if (matchedHref) {
      return matchedHref.split('?')[0].replace('/en/Pokemon/', '/fr/Pokemon/');
    }
  }

  console.log(
    `   ❌ Debug recherche (${lastSearchUrl}) — Aucun lien ne correspond au numéro "${target.numToken}" dans l'extension ${target.setKey} (idExpansion=${idExpansion}).`
  );
  if (lastFirstFiveLinks.length > 0) {
    console.log('   📋 5 premiers liens trouvés sur la page de l’extension :');
    lastFirstFiveLinks.forEach((link, idx) => console.log(`      ${idx + 1}. ${link}`));
  } else {
    console.log(
      `   📋 Aucun lien a[href*="/Products/Singles/"] trouvé sur la page (URL actuelle: ${page.url()})`
    );
  }

  return null;
}

async function scrapeCardmarketPriceForCard(
  page: Page,
  cardId: string,
  expansionIdMap: Record<SetKey, string>
): Promise<{ price: number | null; details: string }> {
  const target = CARDMARKET_TARGETS[cardId];
  if (!target) {
    return {
      price: null,
      details: 'Aucune configuration Cardmarket trouvée (cote conservée)',
    };
  }

  const baseProductUrl = await resolveProductUrlForCard(page, target, expansionIdMap);

  if (!baseProductUrl) {
    return {
      price: null,
      details: `Aucun produit #${target.numToken} trouvé dans ${target.setKey} (idExpansion=${expansionIdMap[target.setKey]}) pour "${target.frName}"`,
    };
  }

  const filteredUrlEx = `${baseProductUrl}?language=2&minCondition=3`;
  console.log(`   🔗 URL Fiche Cardmarket : ${filteredUrlEx}`);

  await gotoWithRateLimitGuard(page, filteredUrlEx, true);
  await page.waitForTimeout(1000);

  let extraction = await extractOfferPricesFromProductPage(page);
  let conditionUsed = 'FR / EX+ (minCondition=3)';

  console.log(
    `   📊 Lignes DOM détectées (${conditionUsed}) : ${extraction.rowCount} ligne(s), ${extraction.prices.length} prix extrait(s)`
  );
  if (extraction.rawFirstThree.length > 0) {
    console.log('   🔎 Aperçu brut des 3 premières annonces :');
    extraction.rawFirstThree.forEach((line) => console.log(`      • ${line}`));
  } else {
    console.log('   ⚠️ Aucune annonce brute trouvée en EX+ (language=2&minCondition=3).');
  }

  // Repli sur Good (minCondition=4) uniquement si 0 offre FR EX+ est disponible
  if (extraction.prices.length === 0) {
    const filteredUrlGd = `${baseProductUrl}?language=2&minCondition=4`;
    console.log(`   🔄 Repli sur Good FR : ${filteredUrlGd}`);
    await gotoWithRateLimitGuard(page, filteredUrlGd, true);
    await page.waitForTimeout(1000);
    extraction = await extractOfferPricesFromProductPage(page);
    conditionUsed = 'FR / GD+ (minCondition=4, 0 offre EX+)';
    if (extraction.rawFirstThree.length > 0) {
      console.log('   🔎 Aperçu brut des 3 premières annonces (GD+) :');
      extraction.rawFirstThree.forEach((line) => console.log(`      • ${line}`));
    }
  }

  const { average, retainedPrices, excludedOutlier } = computeReliableAverage(extraction.prices);
  if (average === null) {
    return {
      price: null,
      details: `0 offre FR disponible sur ${baseProductUrl}`,
    };
  }

  const outlierNote =
    excludedOutlier !== null ? ` [1re offre aberrante ${excludedOutlier}€ exclue]` : '';
  return {
    price: average,
    details: `${conditionUsed} -> moyenne sur ${retainedPrices.length} offre(s) [${retainedPrices
      .map((p) => `${p.toFixed(2)}€`)
      .join(', ')}]${outlierNote}`,
  };
}

function updateHgssCardsSeedFile(updatedPrices: Map<string, number>) {
  const seedFilePath = path.resolve(process.cwd(), 'src/data/hgss-cards.ts');
  let content = fs.readFileSync(seedFilePath, 'utf-8');

  for (const [cardId, newPrice] of updatedPrices.entries()) {
    const priceStr = newPrice.toFixed(2);
    const blockRegex = new RegExp(
      `(id:\\s*'${cardId}'[\\s\\S]*?initial_price:\\s*)\\d+(?:\\.\\d+)?(,\\s*\\r?\\n\\s*current_market_price:\\s*)\\d+(?:\\.\\d+)?`,
      'm'
    );
    content = content.replace(blockRegex, `$1${priceStr}$2${priceStr}`);
  }

  fs.writeFileSync(seedFilePath, content, 'utf-8');
}

function findLocalBrowserExecutable(): string | undefined {
  const localAppData = process.env.LOCALAPPDATA || 'C:\\Users\\rapha\\AppData\\Local';
  const candidates = [
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

async function main() {
  const { getServiceSupabase } = await import('../src/lib/supabase');
  const { HGSS_CARDS_SEED } = await import('../src/data/hgss-cards');

  const args = process.argv.slice(2);
  const cleanOnly = args.includes('--clean-only');
  const initOnly = args.includes('--init-only');
  const resumeMode = args.includes('--resume') || process.env.npm_config_resume === 'true';
  const cardArg = args.find((a) => a.startsWith('--card='));
  // Supporte à la fois `npx tsx ... --card=hgss4-94` et `npm run seed:cardmarket --card=hgss4-94`
  const singleCardId = cardArg
    ? cardArg.split('=')[1]
    : process.env.npm_config_card || null;

  const supabase = getServiceSupabase();

  let progressState = loadTodayProgress();

  if (!singleCardId && !resumeMode) {
    console.log('==================================================================');
    console.log('🧹 ÉTAPE 1 : Nettoyage de Supabase (Protection de collection_items)');
    console.log('==================================================================');

    const { count: ownedBeforeCount } = await supabase
      .from('collection_items')
      .select('card_id', { count: 'exact', head: true })
      .eq('is_owned', true);

    console.log(
      `🔒 Collection personnelle détectée : ${ownedBeforeCount ?? 0} carte(s) possédée(s) (PRÉSERVÉE INTACTE)`
    );

    const { error: delPendingErr, count: delPendingCount } = await supabase
      .from('pending_scraped_sales')
      .delete({ count: 'exact' })
      .neq('id', '00000000-0000-0000-0000-000000000000');

    if (delPendingErr) {
      throw new Error(`Erreur suppression pending_scraped_sales : ${delPendingErr.message}`);
    }
    console.log(
      `✅ Table pending_scraped_sales vidée (${delPendingCount ?? 0} ligne(s) supprimée(s)).`
    );

    const { error: delHistoryErr, count: delHistoryCount } = await supabase
      .from('price_history')
      .delete({ count: 'exact' })
      .neq('id', '00000000-0000-0000-0000-000000000000');

    if (delHistoryErr) {
      throw new Error(`Erreur suppression price_history : ${delHistoryErr.message}`);
    }
    console.log(`✅ Table price_history vidée (${delHistoryCount ?? 0} ligne(s) supprimée(s)).`);

    progressState = resetTodayProgress();

    if (cleanOnly) {
      console.log('✅ Nettoyage terminé (--clean-only).');
      return;
    }
  } else if (resumeMode && !singleCardId) {
    console.log('==================================================================');
    console.log('⏩ MODE --resume ACTIVÉ : Étape 1 (nettoyage) ignorée');
    console.log(
      `📋 Cartes déjà complétées aujourd’hui (${progressState.date}) : ${
        Object.keys(progressState.completedCards).length
      }/${HGSS_CARDS_SEED.length}`
    );
    console.log('==================================================================');
  }

  const updatedPrices = new Map<string, number>();
  for (const [doneId, donePrice] of Object.entries(progressState.completedCards)) {
    updatedPrices.set(doneId, donePrice);
  }

  const cardsToProcess = singleCardId
    ? HGSS_CARDS_SEED.filter((c) => c.id === singleCardId)
    : resumeMode
    ? HGSS_CARDS_SEED.filter((c) => !(c.id in progressState.completedCards))
    : HGSS_CARDS_SEED;

  if (!initOnly && cardsToProcess.length > 0) {
    console.log('\n==================================================================');
    console.log('🌐 ÉTAPE 2 : Scraping Cardmarket FR / EX+ (?language=2&minCondition=3)');
    console.log('==================================================================');

    const executablePath = findLocalBrowserExecutable();
    const userDataDir = path.join(os.tmpdir(), 'poke-hgss-cardmarket-profile');
    console.log(
      `🖥  Navigateur utilisé : ${executablePath || 'Canal Edge / Chrome par défaut'}`
    );
    console.log(`🍪 Profil persistant  : ${userDataDir}`);

    const context = await chromium.launchPersistentContext(userDataDir, {
      ...(executablePath ? { executablePath } : { channel: 'msedge' }),
      headless: false,
      locale: 'fr-FR',
      viewport: null,
      args: [
        '--start-maximized',
        '--window-position=0,0',
        '--disable-blink-features=AutomationControlled',
        '--disable-features=BraveShields',
      ],
    });

    // Ferme tous les onglets parasites restés ouverts des sessions précédentes pour ne garder qu'un seul onglet propre
    const existingPages = context.pages();
    const page = existingPages[0] || (await context.newPage());
    if (existingPages.length > 1) {
      console.log(`🧹 Fermeture de ${existingPages.length - 1} ancien(s) onglet(s) parasite(s)...`);
      for (const extraPage of existingPages.slice(1)) {
        await extraPage.close().catch(() => {});
      }
    }
    await page.bringToFront();

    try {
      console.log('\n🔑 Initialisation de la session Cardmarket FR...');
      await gotoWithRateLimitGuard(page, 'https://www.cardmarket.com/fr/Pokemon', false);
      await page.waitForTimeout(1000);

      await checkCardmarketLoginAndPromptIfNeeded(page);

      const expansionIdMap = await fetchExpansionIdMap(page);

      for (let i = 0; i < cardsToProcess.length; i++) {
        const card = cardsToProcess[i];
        console.log(
          `\n[${i + 1}/${cardsToProcess.length}] 🔍 ${card.name} (${
            card.card_number
          }) — Ancienne cote : ${card.initial_price.toFixed(2)} €`
        );

        try {
          const { price, details } = await scrapeCardmarketPriceForCard(
            page,
            card.id,
            expansionIdMap
          );

          const finalPrice = price !== null ? price : card.initial_price;
          updatedPrices.set(card.id, finalPrice);

          console.log(`   👉 Nouvelle cote retenue : ${finalPrice.toFixed(2)} € (${details})`);

          // Sauvegarde immédiate dès qu'une cote réelle a été trouvée (y compris en mode --card)
          if (price !== null) {
            progressState.completedCards[card.id] = finalPrice;
            saveTodayProgress(progressState);
            updateHgssCardsSeedFile(new Map([[card.id, finalPrice]]));

            const { error: upsertSingleErr } = await supabase.from('cards').upsert(
              {
                ...card,
                initial_price: finalPrice,
                current_market_price: finalPrice,
              },
              { onConflict: 'id' }
            );
            if (upsertSingleErr) {
              throw new Error(`Erreur upsert cards (${card.id}) : ${upsertSingleErr.message}`);
            }

            if (singleCardId) {
              await supabase
                .from('price_history')
                .delete()
                .eq('card_id', card.id)
                .eq('sale_type', 'MANUAL_INIT');

              const { error: insertSingleHistErr } = await supabase
                .from('price_history')
                .insert({
                  card_id: card.id,
                  price: finalPrice,
                  sale_date: INIT_SALE_DATE,
                  sale_type: 'MANUAL_INIT',
                  platform: 'Cardmarket FR (Moyenne EX+)',
                  condition_detected: 'Excellent (EX+)',
                  source_title: 'Cote initiale de référence Cardmarket (FR / EX+)',
                });

              if (insertSingleHistErr) {
                throw new Error(
                  `Erreur insertion price_history (${card.id}) : ${insertSingleHistErr.message}`
                );
              }

              console.log(
                `   💾 Sauvegarde unitaire effectuée pour ${card.id} (${finalPrice.toFixed(
                  2
                )} €) dans src/data/hgss-cards.ts, cards et price_history (${INIT_SALE_DATE}) sans toucher aux 50 autres cartes.`
              );
            }
          }
        } catch (cardErr: unknown) {
          const msg = cardErr instanceof Error ? cardErr.message : String(cardErr);
          console.warn(
            `   ⚠️ Erreur sur ${card.name} (${msg}) -> conservation de ${card.initial_price.toFixed(
              2
            )} €`
          );
          updatedPrices.set(card.id, card.initial_price);
        }
      }
    } finally {
      await context.close();
    }
  } else if (!initOnly && cardsToProcess.length === 0) {
    console.log('\n✅ Toutes les cartes ont déjà été scrapées aujourd’hui !');
  }

  if (singleCardId) {
    console.log('\n✅ Test unitaire sur la carte terminé.');
    return;
  }

  console.log('\n==================================================================');
  console.log(
    `💾 ÉTAPE 3 : Synchronisation finale de cards, hgss-cards.ts & price_history (${INIT_SALE_DATE})`
  );
  console.log('==================================================================');

  const updatedCardsRows = HGSS_CARDS_SEED.map((card) => {
    const newCote = updatedPrices.get(card.id) ?? card.initial_price;
    return {
      ...card,
      initial_price: newCote,
      current_market_price: newCote,
    };
  });

  const { error: upsertCardsErr } = await supabase
    .from('cards')
    .upsert(updatedCardsRows, { onConflict: 'id' });

  if (upsertCardsErr) {
    throw new Error(`Erreur upsert cards : ${upsertCardsErr.message}`);
  }
  console.log(
    '✅ Table cards mise à jour avec les nouvelles cotes (initial_price & current_market_price).'
  );

  updateHgssCardsSeedFile(updatedPrices);
  console.log('✅ Fichier src/data/hgss-cards.ts mis à jour avec les nouvelles cotes.');

  // En mode --resume, on remplace proprement les entrées MANUAL_INIT pour éviter tout doublon
  if (resumeMode) {
    await supabase.from('price_history').delete().eq('sale_type', 'MANUAL_INIT');
  }

  const initialHistoryRows = updatedCardsRows.map((card) => ({
    card_id: card.id,
    price: card.initial_price,
    sale_date: INIT_SALE_DATE,
    sale_type: 'MANUAL_INIT',
    platform: 'Cardmarket FR (Moyenne EX+)',
    condition_detected: 'Excellent (EX+)',
    source_title: 'Cote initiale de référence Cardmarket (FR / EX+)',
  }));

  const { error: insertHistoryErr } = await supabase
    .from('price_history')
    .insert(initialHistoryRows);

  if (insertHistoryErr) {
    throw new Error(`Erreur insertion price_history : ${insertHistoryErr.message}`);
  }
  console.log(
    `✅ ${initialHistoryRows.length} entrées MANUAL_INIT insérées dans price_history à la date du ${INIT_SALE_DATE}.`
  );

  const { count: ownedAfterCount } = await supabase
    .from('collection_items')
    .select('card_id', { count: 'exact', head: true })
    .eq('is_owned', true);

  console.log(
    `🔒 Vérification finale collection_items : ${ownedAfterCount ?? 0} carte(s) possédée(s) (100% intacte).`
  );
  console.log('🎉 Opération terminée avec succès !');
}

main().catch((err) => {
  console.error('❌ Erreur fatale :', err);
  process.exit(1);
});
