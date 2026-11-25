const statusPill = document.getElementById('status-pill');
const lastScanText = document.getElementById('last-scan-text');
const progressBlock = document.getElementById('progress-block');
const progressLabel = document.getElementById('progress-label');
const progressAdded = document.getElementById('progress-added');
const progressBar = document.getElementById('progress-bar');
const captchaAlert = document.getElementById('captcha-alert');
const captchaText = document.getElementById('captcha-text');
const errorAlert = document.getElementById('error-alert');

const idleActions = document.getElementById('idle-actions');
const activeActions = document.getElementById('active-actions');
const btnScanAll = document.getElementById('btn-scan-all');
const btnScanSample = document.getElementById('btn-scan-sample');
const btnPauseResume = document.getElementById('btn-pause-resume');
const btnStop = document.getElementById('btn-stop');
const btnFocusTab = document.getElementById('btn-focus-tab');

const configDetails = document.getElementById('config-details');
const configForm = document.getElementById('config-form');
const inputUrl = document.getElementById('input-url');
const inputToken = document.getElementById('input-token');
const inputAutoScan = document.getElementById('input-autoscan');
const configSaved = document.getElementById('config-saved');

let currentStatus = 'idle';

function formatLastScan(lastScan) {
  if (!lastScan || !lastScan.completedAt) return 'Aucun scan enregistré';
  const d = new Date(lastScan.completedAt);
  if (isNaN(d.getTime())) return 'Date inconnue';

  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const datePart = isToday
    ? `Aujourd’hui à ${hours}:${mins}`
    : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )} à ${hours}:${mins}`;

  const added = lastScan.insertedCount ?? 0;
  return `${datePart} · ${added} nouvelle${added > 1 ? 's' : ''} vente${added > 1 ? 's' : ''}`;
}

function renderState({ config, scanState, lastScan }) {
  currentStatus = scanState.status || 'idle';

  // Dernier scan
  lastScanText.textContent = formatLastScan(lastScan);
  lastScanText.classList.toggle('muted', !lastScan);

  // Ouvrir la config automatiquement si le token n'est pas encore configuré
  if (!config.apiToken && !configDetails.open) {
    configDetails.open = true;
  }

  // Pill de statut
  statusPill.className = 'pill';
  if (currentStatus === 'running') {
    statusPill.textContent = 'En cours';
    statusPill.classList.add('pill-running');
  } else if (currentStatus === 'paused') {
    statusPill.textContent = 'En pause';
    statusPill.classList.add('pill-warning');
  } else if (currentStatus === 'paused_captcha') {
    statusPill.textContent = 'Captcha';
    statusPill.classList.add('pill-warning');
  } else if (currentStatus === 'error') {
    statusPill.textContent = 'Erreur';
    statusPill.classList.add('pill-error');
  } else if (currentStatus === 'done') {
    statusPill.textContent = 'Terminé';
    statusPill.classList.add('pill-running');
  } else {
    statusPill.textContent = 'Prêt';
    statusPill.classList.add('pill-idle');
  }

  // Progression
  const isActive =
    currentStatus === 'running' ||
    currentStatus === 'paused' ||
    currentStatus === 'paused_captcha';

  if (isActive || (currentStatus === 'done' && scanState.totalCards > 0)) {
    const doneCount = Math.min(scanState.currentIndex || 0, scanState.totalCards || 0);
    const total = scanState.totalCards || 1;
    const pct = Math.round((doneCount / total) * 100);
    progressBlock.classList.remove('hidden');
    progressBar.style.width = `${pct}%`;
    progressLabel.textContent = scanState.currentCardName
      ? `${doneCount} / ${total} — ${scanState.currentCardName}`
      : `${doneCount} / ${total} cartes`;
    const ins = scanState.insertedCount || 0;
    progressAdded.textContent = `${ins} ajoutée${ins > 1 ? 's' : ''}`;
  } else {
    progressBlock.classList.add('hidden');
  }

  // Alertes Captcha & Erreur
  if (currentStatus === 'paused_captcha') {
    captchaAlert.classList.remove('hidden');
    captchaText.textContent =
      scanState.lastError || 'Captcha détecté sur eBay FR. Résous-le puis clique sur Reprendre.';
  } else {
    captchaAlert.classList.add('hidden');
  }

  if (currentStatus === 'error' && scanState.lastError) {
    errorAlert.classList.remove('hidden');
    errorAlert.textContent = scanState.lastError;
  } else {
    errorAlert.classList.add('hidden');
  }

  // Boutons
  if (isActive) {
    idleActions.classList.add('hidden');
    activeActions.classList.remove('hidden');
    btnPauseResume.textContent = currentStatus === 'running' ? 'Pause' : 'Reprendre';
  } else {
    idleActions.classList.remove('hidden');
    activeActions.classList.add('hidden');
  }
}

async function refresh() {
  const data = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  if (data) renderState(data);
}

async function init() {
  const data = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  if (data) {
    inputUrl.value = data.config.apiBaseUrl || 'https://cartes.raphael-zakrzewski.fr';
    inputToken.value = data.config.apiToken || '';
    inputAutoScan.checked = Boolean(data.config.autoScanDaily);
    renderState(data);
  }
}

btnScanAll.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'START_SCAN', mode: 'full' });
  refresh();
});

btnScanSample.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'START_SCAN', mode: 'sample' });
  refresh();
});

btnPauseResume.addEventListener('click', async () => {
  if (currentStatus === 'running') {
    await chrome.runtime.sendMessage({ type: 'PAUSE_SCAN' });
  } else {
    await chrome.runtime.sendMessage({ type: 'RESUME_SCAN' });
  }
  refresh();
});

btnStop.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'STOP_SCAN' });
  refresh();
});

btnFocusTab.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'FOCUS_CAPTCHA_TAB' });
});

configForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await chrome.runtime.sendMessage({
    type: 'SAVE_CONFIG',
    payload: {
      apiBaseUrl: inputUrl.value,
      apiToken: inputToken.value,
      autoScanDaily: inputAutoScan.checked,
    },
  });
  configSaved.classList.remove('hidden');
  setTimeout(() => configSaved.classList.add('hidden'), 1800);
  refresh();
});

chrome.storage.onChanged.addListener(() => {
  refresh();
});

init();
