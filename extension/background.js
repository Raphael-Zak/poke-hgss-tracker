const ALARM_NAME = 'daily-ebay-sync';
const DEFAULT_CONFIG = {
  apiBaseUrl: 'https://cartes.raphael-zakrzewski.fr',
  apiToken: '',
  autoScanDaily: true,
};

const IDLE_STATE = {
  status: 'idle', // 'idle' | 'running' | 'paused' | 'paused_captcha' | 'done' | 'error'
  mode: 'full', // 'full' | 'sample'
  cards: [],
  currentIndex: 0,
  totalCards: 0,
  currentCardName: '',
  rawListingsFound: 0,
  insertedCount: 0,
  skippedCount: 0,
  tabId: null,
  startedAt: null,
  lastError: null,
};

let isLoopActive = false;
let shouldPause = false;
let shouldStop = false;

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeBaseUrl(url) {
  return String(url || DEFAULT_CONFIG.apiBaseUrl)
    .trim()
    .replace(/\/+$/, '');
}

async function getStoredData() {
  const res = await chrome.storage.local.get(['config', 'scanState', 'lastScan']);
  return {
    config: { ...DEFAULT_CONFIG, ...(res.config || {}) },
    scanState: { ...IDLE_STATE, ...(res.scanState || {}) },
    lastScan: res.lastScan || null,
  };
}

async function saveScanState(patch) {
  const { scanState } = await getStoredData();
  const next = { ...scanState, ...patch };
  await chrome.storage.local.set({ scanState: next });
  return next;
}

async function setBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    if (color) {
      await chrome.action.setBadgeBackgroundColor({ color });
    }
  } catch {
    // Ignore badge errors
  }
}

async function ensureDailyAlarm() {
  const existing = await chrome.alarms.get(ALARM_NAME);
  if (!existing) {
    chrome.alarms.create(ALARM_NAME, { periodInMinutes: 30 });
  }
}

async function maybeStartDailyAutoScan() {
  const { config, scanState, lastScan } = await getStoredData();
  if (!config.autoScanDaily || !config.apiToken) return;
  if (
    isLoopActive ||
    scanState.status === 'running' ||
    scanState.status === 'paused' ||
    scanState.status === 'paused_captcha'
  ) {
    return;
  }

  const today = getLocalDateKey();
  if (lastScan && lastScan.isFullScan && lastScan.status === 'OK' && lastScan.dateKey === today) {
    return;
  }

  await startScan({ mode: 'full' });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureDailyAlarm().then(() => maybeStartDailyAutoScan());
});

chrome.runtime.onStartup.addListener(() => {
  ensureDailyAlarm().then(() => maybeStartDailyAutoScan());
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    maybeStartDailyAutoScan();
  }
});

function sleepInterruptible(ms) {
  return new Promise((resolve) => {
    const start = Date.now();
    const interval = setInterval(() => {
      if (shouldStop || shouldPause || Date.now() - start >= ms) {
        clearInterval(interval);
        resolve();
      }
    }, 200);
  });
}

function randomDelayMs(minMs = 3000, maxMs = 5500) {
  return Math.floor(minMs + Math.random() * (maxMs - minMs));
}

function waitForTabLoad(tabId, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      resolve(); // Continue even if slow subresources didn't finish
    }, timeoutMs);

    function onUpdated(updatedTabId, changeInfo) {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        chrome.tabs.onRemoved.removeListener(onRemoved);
        resolve();
      }
    }

    function onRemoved(removedTabId) {
      if (removedTabId === tabId) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        chrome.tabs.onRemoved.removeListener(onRemoved);
        reject(new Error('L’onglet de scan a été fermé.'));
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });
}

/**
 * Fonction injectée dans l'onglet eBay FR via chrome.scripting.executeScript.
 * Supporte le layout actuel (.s-card) et le fallback (.s-item), et détecte les pages de blocage/captcha.
 */
function extractEbayPageData(maxItems) {
  const href = window.location.href.toLowerCase();
  const pageTitle = (document.title || '').trim();
  const bodyText = (document.body?.innerText || '').slice(0, 1600);
  const snippet = `${pageTitle} ${bodyText}`;

  const isCaptchaOrBlocked =
    href.includes('/splashui/captcha') ||
    href.includes('/captcha') ||
    Boolean(
      document.querySelector('#captcha-form, iframe[src*="captcha"], .g-recaptcha, #px-captcha')
    ) ||
    /pardon our interruption|verify you are human|v[eé]rifier que vous [eê]tes humain|security measure|error page\s*\|\s*ebay|something went wrong on our end|access denied/i.test(
      snippet
    );

  if (isCaptchaOrBlocked) {
    return {
      blocked: true,
      pageTitle,
      hasResultsContainer: false,
      listings: [],
    };
  }

  const hasResultsContainer = Boolean(
    document.querySelector('ul.srp-results, .srp-river-results')
  );

  const listElements = Array.from(document.querySelectorAll('ul.srp-results > li'));
  const candidates =
    listElements.length > 0
      ? listElements
      : Array.from(
          document.querySelectorAll('.srp-river-results li.s-card, .srp-river-results li.s-item')
        );

  const listings = [];

  for (const el of candidates) {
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

    // Privilégier toujours un lien /itm/<id> en ignorant les URLs catalogue /p/...
    const linkEl =
      el.querySelector('a.s-card__link[href*="/itm/"]') ||
      el.querySelector('a.s-item__link[href*="/itm/"]') ||
      el.querySelector('a[href*="/itm/"]') ||
      el.querySelector('a.s-card__link') ||
      el.querySelector('a.s-item__link');
    const titleEl = el.querySelector('.s-card__title') || el.querySelector('.s-item__title');
    const priceEl = el.querySelector('.s-card__price') || el.querySelector('.s-item__price');
    const shippingEl =
      el.querySelector('.s-card__shipping') ||
      el.querySelector('.s-item__shipping') ||
      el.querySelector('.s-item__logisticsCost');
    const dateEl =
      el.querySelector('.s-card__caption') ||
      el.querySelector('.s-item__caption--signal') ||
      el.querySelector('.s-item__title--tag') ||
      el.querySelector('.s-item__endedDate') ||
      el.querySelector('.POSITIVE');
    const condEl =
      el.querySelector('.s-card__subtitle') || el.querySelector('.SECONDARY_INFO');
    const imgEl =
      el.querySelector('img.s-card__image') ||
      el.querySelector('.s-item__image-img') ||
      el.querySelector('img');

    if (!linkEl || !titleEl || !priceEl) continue;

    const itemHref = linkEl.href || '';
    const isCatalogUrl = /\/p\//i.test(itemHref) && !/\/itm\//i.test(itemHref);
    const idMatch =
      (!isCatalogUrl ? itemHref.match(/\/itm\/(?:[^/?#]*\/)?(\d+)/i) : null) ||
      el.getAttribute('data-listingid')?.match(/^(\d+)$/) ||
      el.getAttribute('data-view')?.match(/iid:(\d+)/);
    const listingId = idMatch ? idMatch[1] : '';
    if (!listingId) continue;

    const titleClone = titleEl.cloneNode(true);
    titleClone.querySelectorAll('.clipped').forEach((n) => n.remove());
    const title = (titleClone.textContent || '')
      .replace(/^Nouvelle annonce\s*/i, '')
      .replace(/La page s['’]ouvre dans une nouvelle fen[eê]tre.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    const priceText = (priceEl.textContent || '').trim();
    const shippingText = shippingEl ? (shippingEl.textContent || '').trim() : null;
    const dateText = (dateEl?.textContent || '').trim();
    const conditionText = condEl ? (condEl.textContent || '').trim() : null;
    const imageCandidates = [
      imgEl?.getAttribute('data-src'),
      imgEl?.getAttribute('data-defer-load'),
      imgEl?.getAttribute('src'),
      imgEl?.currentSrc,
    ]
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(
        (u) =>
          /^https:\/\/[^\s"'<>]+$/i.test(u) &&
          !/s_1x2\.gif/i.test(u) &&
          !/ebaystatic\.com\/cr\/v\//i.test(u)
      );
    const imageUrl =
      imageCandidates.find((u) => /^https:\/\/[^/]*ebayimg\.com\//i.test(u)) ||
      imageCandidates[0] ||
      null;

    listings.push({
      listingId,
      ebayItemId: listingId,
      title,
      priceText,
      shippingText,
      dateText,
      conditionText,
      itemUrl: `https://www.ebay.fr/itm/${listingId}?nordt=true&orig_cvip=true`,
      imageUrl,
    });

    if (listings.length >= maxItems) break;
  }

  return {
    blocked: false,
    pageTitle,
    hasResultsContainer,
    listings,
  };
}

async function apiFetch(config, path, options = {}) {
  const baseUrl = normalizeBaseUrl(config.apiBaseUrl);
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiToken}`,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erreur HTTP ${res.status}`);
  }
  return data;
}

async function closeScanTab(tabId) {
  if (!tabId) return;
  try {
    await chrome.tabs.remove(tabId);
  } catch {
    // Tab already closed
  }
}

async function ensureScanTab(existingTabId) {
  if (existingTabId) {
    try {
      const existing = await chrome.tabs.get(existingTabId);
      if (existing && existing.id) return existing.id;
    } catch {
      // Tab no longer exists
    }
  }
  const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
  return tab.id;
}

async function startScan({ mode = 'full' } = {}) {
  if (isLoopActive) return;

  const { config } = await getStoredData();
  if (!config.apiToken) {
    await saveScanState({
      status: 'error',
      lastError: 'Token API manquant. Configure EXTENSION_API_SECRET dans la popup.',
    });
    await setBadge('ERR', '#dc2626');
    return;
  }

  shouldPause = false;
  shouldStop = false;

  try {
    await setBadge('...', '#166534');
    const { cards: allCards } = await apiFetch(config, '/api/extension/cards', {
      method: 'GET',
    });

    if (!Array.isArray(allCards) || allCards.length === 0) {
      throw new Error('Aucune carte retournée par /api/extension/cards.');
    }

    const cardsToScan = mode === 'sample' ? allCards.slice(0, 3) : allCards;

    await saveScanState({
      status: 'running',
      mode,
      cards: cardsToScan,
      currentIndex: 0,
      totalCards: cardsToScan.length,
      currentCardName: cardsToScan[0]?.name || '',
      rawListingsFound: 0,
      insertedCount: 0,
      skippedCount: 0,
      tabId: null,
      startedAt: new Date().toISOString(),
      lastError: null,
    });

    await runScanLoop();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await saveScanState({
      status: 'error',
      lastError: message,
    });
    await setBadge('ERR', '#dc2626');
  }
}

async function runScanLoop() {
  if (isLoopActive) return;
  isLoopActive = true;
  shouldPause = false;
  shouldStop = false;

  const { config, scanState: initialState } = await getStoredData();
  let state = { ...initialState };

  try {
    const tabId = await ensureScanTab(state.tabId);
    state = await saveScanState({ status: 'running', tabId, lastError: null });

    for (let idx = state.currentIndex; idx < state.cards.length; idx++) {
      if (shouldStop) {
        await closeScanTab(state.tabId);
        await saveScanState({ ...IDLE_STATE });
        await setBadge('', '#166534');
        return;
      }

      if (shouldPause) {
        await saveScanState({ status: 'paused', currentIndex: idx });
        await setBadge('II', '#d97706');
        return;
      }

      const card = state.cards[idx];
      state = await saveScanState({
        currentIndex: idx,
        currentCardName: `${card.name} (${card.number})`,
      });
      await setBadge(`${idx + 1}/${state.totalCards}`, '#166534');

      await chrome.tabs.update(tabId, { url: card.searchUrl });
      await waitForTabLoad(tabId, 25000);
      await sleepInterruptible(900);

      if (shouldStop || shouldPause) {
        idx--;
        continue;
      }

      const execResults = await chrome.scripting.executeScript({
        target: { tabId },
        func: extractEbayPageData,
        args: [10],
      });

      const extracted = execResults?.[0]?.result;
      if (!extracted) {
        throw new Error(`Extraction DOM vide sur ${card.name}.`);
      }

      if (extracted.blocked) {
        const errMsg = `[CAPTCHA / BLOQUÉ] eBay a bloqué le scan sur ${card.name} (${extracted.pageTitle}).`;
        await saveScanState({
          status: 'paused_captcha',
          currentIndex: idx,
          lastError: errMsg,
        });
        await setBadge('!', '#dc2626');

        // Signaler le statut CAPTCHA au backend tout en laissant l'onglet ouvert pour résolution
        await apiFetch(config, '/api/extension/import', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'finalize',
            status: 'CAPTCHA',
            cardsScanned: idx + 1,
            rawListingsFound: state.rawListingsFound,
            insertedCount: state.insertedCount,
            errorMessage: errMsg,
          }),
        }).catch(() => null);

        return;
      }

      const importRes = await apiFetch(config, '/api/extension/import', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'card',
          cardId: card.id,
          listings: extracted.listings || [],
        }),
      });

      state = await saveScanState({
        currentIndex: idx + 1,
        rawListingsFound: state.rawListingsFound + (importRes.analyzed || 0),
        insertedCount: state.insertedCount + (importRes.inserted || 0),
        skippedCount: state.skippedCount + (importRes.skipped || 0),
      });

      if (idx < state.cards.length - 1) {
        await sleepInterruptible(randomDelayMs(3000, 5500));
      }
    }

    // Finalisation complète
    await apiFetch(config, '/api/extension/import', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'finalize',
        status: 'OK',
        cardsScanned: state.totalCards,
        rawListingsFound: state.rawListingsFound,
        insertedCount: state.insertedCount,
      }),
    });

    await closeScanTab(state.tabId);

    const completedAt = new Date().toISOString();
    const lastScan = {
      dateKey: getLocalDateKey(),
      completedAt,
      status: 'OK',
      cardsScanned: state.totalCards,
      rawListingsFound: state.rawListingsFound,
      insertedCount: state.insertedCount,
      isFullScan: state.mode === 'full',
    };

    await chrome.storage.local.set({ lastScan });
    await saveScanState({
      status: 'done',
      tabId: null,
      currentCardName: '',
      lastError: null,
    });

    await setBadge(state.insertedCount > 0 ? String(state.insertedCount) : 'OK', '#16a34a');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await apiFetch(config, '/api/extension/import', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'finalize',
        status: 'ERREUR',
        cardsScanned: state.currentIndex,
        rawListingsFound: state.rawListingsFound,
        insertedCount: state.insertedCount,
        errorMessage: message,
      }),
    }).catch(() => null);

    await closeScanTab(state.tabId);
    await saveScanState({
      status: 'error',
      tabId: null,
      lastError: message,
    });
    await setBadge('ERR', '#dc2626');
  } finally {
    isLoopActive = false;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message.type === 'GET_STATE') {
      sendResponse(await getStoredData());
      return;
    }

    if (message.type === 'SAVE_CONFIG') {
      const { config } = await getStoredData();
      const nextConfig = {
        apiBaseUrl: normalizeBaseUrl(message.payload?.apiBaseUrl || config.apiBaseUrl),
        apiToken: String(message.payload?.apiToken ?? config.apiToken).trim(),
        autoScanDaily: Boolean(message.payload?.autoScanDaily),
      };
      await chrome.storage.local.set({ config: nextConfig });
      await ensureDailyAlarm();
      sendResponse({ ok: true, config: nextConfig });
      return;
    }

    if (message.type === 'START_SCAN') {
      startScan({ mode: message.mode === 'sample' ? 'sample' : 'full' });
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'PAUSE_SCAN') {
      shouldPause = true;
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'RESUME_SCAN') {
      const { scanState } = await getStoredData();
      if (scanState.status === 'paused' || scanState.status === 'paused_captcha') {
        runScanLoop();
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'STOP_SCAN') {
      shouldStop = true;
      if (!isLoopActive) {
        const { scanState } = await getStoredData();
        await closeScanTab(scanState.tabId);
        await saveScanState({ ...IDLE_STATE });
        await setBadge('', '#166534');
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'FOCUS_CAPTCHA_TAB') {
      const { scanState } = await getStoredData();
      if (scanState.tabId) {
        try {
          await chrome.tabs.update(scanState.tabId, { active: true });
        } catch {
          // Ignore if closed
        }
      }
      sendResponse({ ok: true });
      return;
    }
  })();

  return true;
});
