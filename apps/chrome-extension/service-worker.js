// Fundo da extensão: lê a central do AIOffice 3 neste computador, guarda o feed e mostra as notificações.
// Não há mais componente nativo: a conversa é por HTTP com 127.0.0.1, e só com o AIOffice.
import {
  ACTIVITY_LABELS,
  normalizePreferences,
  safeNotificationBody,
  shouldNotifyFeedItem,
} from './activity-kinds.js';
import { HubError, candidatePorts, chosenPort, createHubClient, findHub, hubUrl, normalizePort } from './hub-client.js';
import { openTerminal, pickNotifications, pollTerminal, sendInstruction, syncOnce } from './hub-sync.js';
import { normalizeCursors, normalizeFeed, normalizeOfficeSnapshot } from './office-state.js';

/**
 * Versão deste arquivo, igual à do manifesto. O painel compara as duas: quando a pasta da extensão é trocada
 * com o Chrome fechado, o Chrome mantém o fundo antigo no ar até a extensão ser recarregada.
 */
const BUILD = '3.0.0';
/** Formato do que fica guardado no navegador. A extensão 2.x não gravava este número. */
const DATA_VERSION = 3;
const MAX_SEEN_IDS = 800;
const MAX_FEED_ITEMS = 80;
const MAX_PENDING_NOTIFICATIONS = 100;
const SYNC_ALARM = 'aioffice-sync';
const NOTIFICATION_ALARM = 'aioffice-notification-retry';
const LEGACY_ALARM = 'aioffice-native-reconnect';
const LEGACY_KEYS = ['aiofficeSeenIds', 'aiofficeFeed', 'aiofficeNotices', 'aiofficeGap', 'aiofficeSnapshot', 'aiofficePendingNotifications'];
const RELOAD_MARK = 'aiofficeReloadedFor';
const NOTIFICATION_ICON = 'icon-128.png';
const SCAN_EVERY_MS = 15_000;
const SAVE_CLOCK_EVERY_MS = 30_000;
const GAP_MESSAGE = 'O painel ficou um tempo sem ler o AIOffice e parte do histórico não aparece aqui. Os eventos mais recentes foram recuperados; o histórico completo está na tela do AIOffice.';

let state = { state: 'starting', message: 'Procurando o AIOffice neste computador…' };
let feed = [];
let officeSnapshot = normalizeOfficeSnapshot();
let seenIds = new Set();
let pendingNotifications = new Map();
let cursors = {};
let lastSyncAt = 0;
/** Porta escolhida nas preferências; `undefined` = achar sozinho. */
let userPort;
/** Porta em uso agora. */
let activePort = normalizePort();
let lastScanAt = 0;
let lastClockSaveAt = 0;
let initPromise = null;
let syncInFlight = null;

const hubFetch = (...args) => fetch(...args);

function client(port = activePort) {
  return createHubClient({ fetch: hubFetch, port });
}

async function load() {
  const stored = await chrome.storage.local.get([
    'aiofficeDataVersion',
    'aiofficeSeenIds',
    'aiofficeFeed',
    'aiofficeGap',
    'aiofficeSnapshot',
    'aiofficePendingNotifications',
    'aiofficeCursors',
    'aiofficeLastSyncAt',
    'aiofficePort',
    'aiofficeLastPort',
  ]);
  // Este fundo é o da versão nova: o painel pode voltar a pedir a troca se um dia encontrar um fundo antigo.
  await chrome.storage.local.remove(RELOAD_MARK);
  userPort = chosenPort(stored.aiofficePort);
  activePort = userPort ?? normalizePort(stored.aiofficeLastPort);
  state = { ...state, port: activePort };
  if (stored.aiofficeDataVersion !== DATA_VERSION) {
    // Chegando da extensão 2.x: o feed e o retrato guardados têm outro formato e são descartados.
    // As preferências de notificação ficam como o usuário deixou.
    await chrome.storage.local.remove(LEGACY_KEYS);
    await chrome.storage.local.set({ aiofficeDataVersion: DATA_VERSION });
    await chrome.alarms.clear(LEGACY_ALARM);
    return;
  }
  seenIds = new Set(Array.isArray(stored.aiofficeSeenIds) ? stored.aiofficeSeenIds.filter((id) => typeof id === 'string') : []);
  feed = normalizeFeed(stored.aiofficeFeed, MAX_FEED_ITEMS);
  officeSnapshot = normalizeOfficeSnapshot(stored.aiofficeSnapshot);
  cursors = normalizeCursors(stored.aiofficeCursors);
  lastSyncAt = Number.isFinite(stored.aiofficeLastSyncAt) && stored.aiofficeLastSyncAt > 0 ? stored.aiofficeLastSyncAt : 0;
  pendingNotifications = new Map(
    (Array.isArray(stored.aiofficePendingNotifications) ? stored.aiofficePendingNotifications : [])
      .filter((entry) => entry?.key && entry?.item?.id)
      .map((entry) => [entry.key, entry]),
  );
  if (typeof stored.aiofficeGap === 'string' && stored.aiofficeGap) state = { ...state, gap: stored.aiofficeGap };
}

function initialize() {
  initPromise ??= load();
  return initPromise;
}

function notifyViews(message) {
  chrome.runtime.sendMessage({ channel: 'aioffice-host', ...message }).catch(() => {});
}

function getSnapshot() {
  return { build: BUILD, state, feed, notices: [], snapshot: officeSnapshot, port: activePort, userPort: userPort ?? null };
}

async function readPreferences() {
  const { preferences = {} } = await chrome.storage.local.get('preferences');
  return normalizePreferences(preferences);
}

async function saveFeedState() {
  if (seenIds.size > MAX_SEEN_IDS) seenIds = new Set([...seenIds].slice(-MAX_SEEN_IDS));
  lastClockSaveAt = Date.now();
  await chrome.storage.local.set({
    aiofficeSeenIds: [...seenIds],
    aiofficeFeed: feed.slice(0, MAX_FEED_ITEMS),
    aiofficePendingNotifications: [...pendingNotifications.values()].slice(-MAX_PENDING_NOTIFICATIONS),
    aiofficeCursors: cursors,
    aiofficeLastSyncAt: lastSyncAt,
  });
}

async function showPendingNotifications() {
  const prefs = await readPreferences();
  for (const [key, pending] of pendingNotifications) {
    const { item } = pending;
    if (!shouldNotifyFeedItem(item, prefs)) {
      pendingNotifications.delete(key);
      continue;
    }
    const kind = item.activity?.kind;
    const title = `${item.agentName || 'Agente'} · ${ACTIVITY_LABELS[kind] || 'Atividade'}`;
    try {
      await chrome.notifications.create(`aioffice-feed-${item.id}`, {
        type: 'basic',
        // PNG de propósito: o fundo da extensão não consegue desenhar SVG, e o Chrome recusa a notificação inteira.
        iconUrl: NOTIFICATION_ICON,
        title: title.slice(0, 80),
        message: safeNotificationBody(item, prefs).slice(0, 240),
        priority: item.activity?.error ? 2 : 0,
        requireInteraction: kind === 'ask' || kind === 'error',
      });
      pendingNotifications.delete(key);
    } catch {
      // Fica na fila: uma falha passageira do Chrome ou do sistema é tentada de novo depois.
    }
  }
  await saveFeedState();
  if (pendingNotifications.size) await chrome.alarms.create(NOTIFICATION_ALARM, { delayInMinutes: 1 });
  else await chrome.alarms.clear(NOTIFICATION_ALARM);
}

function setState(next) {
  const merged = state.gap ? { ...next, gap: state.gap } : next;
  if (JSON.stringify(merged) === JSON.stringify(state)) return;
  state = merged;
  notifyViews({ type: 'status', status: state });
}

async function usePort(port) {
  if (port === activePort) return;
  activePort = port;
  await chrome.storage.local.set({ aiofficeLastPort: port });
}

/** Lê a central; sem porta escolhida pelo usuário, procura o AIOffice na faixa de portas do aplicativo. */
async function readHub(now) {
  let result = await syncOnce({ client: client(), cursors, lastSyncAt, now });
  const lost = !result.ok && (result.status.errorCode === 'app-closed' || result.status.errorCode === 'not-aioffice');
  if (lost && userPort === undefined && now - lastScanAt >= SCAN_EVERY_MS) {
    lastScanAt = now;
    const found = await findHub({ fetch: hubFetch, ports: candidatePorts(activePort).filter((port) => port !== activePort) });
    if (found !== undefined) {
      await usePort(found);
      result = await syncOnce({ client: client(), cursors, lastSyncAt, now });
    }
  }
  return result;
}

async function syncNow() {
  const now = Date.now();
  const result = await readHub(now);
  if (!result.ok) {
    setState(result.status);
    return;
  }

  const prefs = await readPreferences();
  const incoming = normalizeFeed(result.items, result.items.length);
  const freshIds = result.fresh.filter((id) => !seenIds.has(id));
  const toNotify = pickNotifications(incoming, freshIds, {
    lastSyncAt,
    now,
    allow: (item) => shouldNotifyFeedItem(item, prefs),
  });
  const known = new Set(feed.map((item) => item.id));
  const added = incoming.filter((item) => !known.has(item.id));
  for (const item of incoming) seenIds.add(item.id);
  for (const item of toNotify) pendingNotifications.set(`feed:${item.id}`, { key: `feed:${item.id}`, kind: 'feed', item });

  const cursorsChanged = JSON.stringify(cursors) !== JSON.stringify(result.cursors);
  cursors = result.cursors;
  lastSyncAt = result.syncedAt;

  if (result.gap && !state.gap) {
    state = { ...state, gap: GAP_MESSAGE };
    await chrome.storage.local.set({ aiofficeGap: GAP_MESSAGE });
    notifyViews({ type: 'gap', message: GAP_MESSAGE });
  }
  setState({ ...result.status, message: 'Feed ao vivo ativo neste navegador.' });

  const snapshot = normalizeOfficeSnapshot(result.snapshot);
  if (JSON.stringify(snapshot) !== JSON.stringify(officeSnapshot)) {
    officeSnapshot = snapshot;
    await chrome.storage.local.set({ aiofficeSnapshot: officeSnapshot });
    notifyViews({ type: 'snapshot', snapshot: officeSnapshot });
  }
  if (added.length) {
    feed = normalizeFeed([...added, ...feed], MAX_FEED_ITEMS);
    notifyViews({ type: 'feed', items: feed });
  }
  if (added.length || cursorsChanged || toNotify.length || now - lastClockSaveAt >= SAVE_CLOCK_EVERY_MS) await saveFeedState();
  if (pendingNotifications.size) await showPendingNotifications();
}

/** Uma leitura por vez: quem pedir no meio espera a que já está em curso. */
async function sync() {
  await initialize();
  syncInFlight ??= syncNow()
    .catch(() => setState({ state: 'error', port: activePort, message: 'Não foi possível ler o AIOffice. O painel tenta de novo sozinho.', errorCode: 'hub-error' }))
    .finally(() => { syncInFlight = null; });
  await syncInFlight;
  return getSnapshot();
}

async function ensureSyncAlarm() {
  const prefs = await readPreferences();
  if (!prefs.connectOnStartup) {
    await chrome.alarms.clear(SYNC_ALARM);
    return;
  }
  if (!(await chrome.alarms.get(SYNC_ALARM))) await chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 0.5 });
}

function failure(error, fallback) {
  if (error instanceof HubError && error.code === 'offline') return { ok: false, error: 'O AIOffice não está aberto neste computador.' };
  return { ok: false, error: error?.message || fallback };
}

async function openOffice() {
  const base = hubUrl(activePort);
  try {
    const [tab] = await chrome.tabs.query({ url: `${base}/*` });
    if (tab?.id !== undefined) {
      await chrome.tabs.update(tab.id, { active: true });
      if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
      return { ok: true, reused: true };
    }
  } catch {
    // Sem como procurar a aba aberta: abre uma nova.
  }
  await chrome.tabs.create({ url: `${base}/` });
  return { ok: true };
}

async function handleMessage(message) {
  await initialize();
  switch (message?.type) {
    case 'connect':
    case 'sync':
      return sync();
    case 'getState':
      return getSnapshot();
    case 'open':
      if (state.state !== 'ready') return { ok: false, error: 'Abra o aplicativo AIOffice neste computador primeiro.' };
      return openOffice();
    case 'terminalOpen':
      try {
        return { ok: true, ...(await openTerminal(client(), message.agentId)) };
      } catch (error) {
        return failure(error, 'Não foi possível abrir a conversa deste agente.');
      }
    case 'terminalPoll':
      try {
        return { ok: true, ...(await pollTerminal(client(), message.agentId, Number.isInteger(message.after) ? message.after : 0)) };
      } catch (error) {
        return failure(error, 'Não foi possível ler a conversa deste agente.');
      }
    case 'agentMessage': {
      const result = await sendInstruction(client(), { requestId: message.requestId, agentId: message.agentId, text: message.text });
      void sync().catch(() => {});
      return result;
    }
    case 'clearGap':
      delete state.gap;
      await chrome.storage.local.remove('aiofficeGap');
      notifyViews({ type: 'gap-cleared' });
      return { ok: true };
    case 'savePreferences': {
      const preferences = normalizePreferences(message.preferences);
      await chrome.storage.local.set({ preferences });
      await ensureSyncAlarm();
      return { ok: true, preferences };
    }
    case 'savePort': {
      const blank = message.port === null || message.port === undefined || message.port === '';
      const port = chosenPort(message.port);
      if (!blank && port === undefined) return { ok: false, error: 'Use uma porta entre 1024 e 65535, ou deixe em branco para o painel achar sozinho.' };
      userPort = port;
      lastScanAt = 0;
      if (port === undefined) await chrome.storage.local.remove('aiofficePort');
      else await chrome.storage.local.set({ aiofficePort: port });
      if (port !== undefined) await usePort(port);
      return { ok: true, ...(await sync()) };
    }
    default:
      return { ok: false, error: 'Ação desconhecida.' };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.channel === 'aioffice-host') return false;
  handleMessage(message).then(sendResponse).catch((error) => {
    sendResponse({ ok: false, error: error?.message || 'Falha inesperada.' });
  });
  return true;
});

chrome.notifications.onClicked.addListener(() => {
  chrome.windows.getLastFocused({ populate: false }, (window) => {
    if (window?.id !== undefined) void chrome.sidePanel.open({ windowId: window.id });
  });
});

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  void initialize().then(ensureSyncAlarm).then(sync).catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  void initialize().then(ensureSyncAlarm).then(async () => {
    if ((await readPreferences()).connectOnStartup) await sync();
  }).catch(() => {});
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM) {
    void readPreferences().then((prefs) => (prefs.connectOnStartup ? sync() : chrome.alarms.clear(SYNC_ALARM))).catch(() => {});
  } else if (alarm.name === NOTIFICATION_ALARM) {
    void initialize().then(showPendingNotifications).catch(() => {});
  }
});

chrome.action.onClicked.addListener((tab) => {
  if (tab?.windowId !== undefined) void chrome.sidePanel.open({ windowId: tab.windowId });
});

void initialize();
