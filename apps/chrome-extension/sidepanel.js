import {
  ACTIVITY_KINDS,
  ACTIVITY_LABELS,
  normalizePreferences,
} from './activity-kinds.js';
import { ALL_FILTER, groupFeedByProject, listProjects, activityLabel } from './feed-view.js';
import { avatarInitial, avatarSourceAgent } from './avatar-fallback.js';
import { agentIdentityContext } from './agent-identity.js';
import { backgroundIsCurrent } from './office-state.js';

const $ = (selector) => document.querySelector(selector);
const els = {
  pill: $('#connection-pill'),
  connectionLabel: $('#connection-label'),
  connectionTitle: $('#connection-title'),
  connectionMessage: $('#connection-message'),
  progress: $('#progress-track'),
  onboarding: $('#onboarding-card'),
  connectButton: $('#connect-button'),
  openButton: $('#open-button'),
  stopButton: $('#stop-button'),
  quotaCount: $('#quota-count'),
  quotaSync: $('#quota-sync'),
  quotaEmpty: $('#quota-empty'),
  quotaList: $('#quota-list'),
  roomList: $('#room-list'),
  rosterCount: $('#roster-count'),
  rosterEmpty: $('#roster-empty'),
  feed: $('#feed-list'),
  feedCount: $('#feed-count'),
  projectFilter: $('#project-filter'),
  activityFilter: $('#activity-filter'),
  empty: $('#empty-state'),
  gap: $('#gap-banner'),
  gapMessage: $('#gap-message'),
  clearGap: $('#clear-gap'),
  categoryList: $('#category-list'),
  toggleAll: $('#toggle-all'),
  connectOnStartup: $('#connect-on-startup'),
  includeDetails: $('#include-details'),
  portForm: $('#port-form'),
  portInput: $('#port-input'),
  portStatus: $('#port-status'),
  version: $('#version-label'),
  feedback: $('#action-feedback'),
  agentDialog: $('#agent-dialog'),
  dialogAvatar: $('#dialog-avatar'),
  dialogTitle: $('#agent-dialog-title'),
  dialogMeta: $('#dialog-meta'),
  closeAgentDialog: $('#close-agent-dialog'),
  terminalNote: $('#terminal-note'),
  terminalList: $('#terminal-list'),
  messageForm: $('#message-form'),
  messageInput: $('#message-input'),
  sendMessage: $('#send-message'),
  messageStatus: $('#message-status'),
};

let preferences = normalizePreferences();
let feedItems = [];
let officeSnapshot = { rooms: [], agents: [], accounts: [] };
let quotaCardRefs = new Map();
let currentState = { state: 'starting' };
let feedbackTimer;
let activeAgentId = null;
let activeMessageRequestId = null;
let terminalCursor = 0;
let terminalTimer;
let terminalBusy = false;
let renderedReadiness;
let activePort;
let userPort = null;
/** `available` quando este computador tem o ajudante que liga, abre e para o aplicativo (como na 2.x). */
let hostState = 'unknown';

const DAY = 24 * 60 * 60 * 1000;
/** Janelas de cota na ordem em que aparecem. `duration` só serve para saber se a janela já renovou. */
const QUOTA_WINDOWS = [
  { key: 'session', label: 'Sessão · 5 h', duration: 5 * 60 * 60 * 1000 },
  { key: 'week', label: 'Semana', duration: 7 * DAY },
  { key: 'week_opus', label: 'Opus · semana', duration: 7 * DAY },
  { key: 'week_sonnet', label: 'Sonnet · semana', duration: 7 * DAY },
  { key: 'week_fable', label: 'Fable · semana', duration: 7 * DAY },
  { key: 'month', label: 'Mês', duration: 30 * DAY },
  { key: 'billing', label: 'Ciclo de cobrança', duration: 30 * DAY },
];
/** Marca e cor de cada provedor nos cartões de cota. `style` é a chave usada no CSS. */
const PROVIDER_MARKS = {
  'claude-code': { mark: 'C', style: 'claude' },
  codex: { mark: 'X', style: 'codex' },
  openbot: { mark: 'O', style: 'openbot' },
  omp: { mark: 'P', style: 'omp' },
};
/** Provedores que informam sessão e semana: os dois medidores aparecem mesmo antes da primeira leitura. */
const QUOTA_PROVIDERS = new Set(['claude-code', 'codex']);
const SYNC_EVERY_MS = 4000;
const TERMINAL_EVERY_MS = 2500;

function send(type, extra = {}) {
  return chrome.runtime.sendMessage({ type, ...extra });
}

function setFeedback(message) {
  els.feedback.textContent = message || '';
  clearTimeout(feedbackTimer);
  if (message) feedbackTimer = setTimeout(() => { els.feedback.textContent = ''; }, 4000);
}

function renderState() {
  const isReady = currentState.state === 'ready';
  const readinessChanged = renderedReadiness !== isReady;
  renderedReadiness = isReady;
  const isStopped = currentState.state === 'stopped';
  const isError = currentState.state === 'error';
  const busy = !isReady && !isError && !isStopped;
  const version = currentState.version ? ` ${currentState.version}` : '';
  els.pill.dataset.state = currentState.state || 'starting';
  els.connectionLabel.textContent = isReady ? `Conectado${version}` : isStopped ? 'Fechado' : isError ? 'Sem conexão' : 'Procurando';
  els.connectionTitle.textContent = isReady ? `AIOffice${version} conectado` : isStopped ? 'O AIOffice está fechado' : isError ? 'Não foi possível conectar' : 'Procurando o AIOffice';
  els.connectionMessage.textContent = currentState.message || (isReady ? 'Feed ao vivo ativo neste navegador.' : 'Procurando o AIOffice neste computador…');
  els.progress.hidden = !busy;
  els.connectButton.disabled = busy;
  els.connectButton.textContent = isReady ? 'Atualizar agora' : 'Tentar novamente';
  const canLaunch = hostState === 'available';
  // Com o ajudante do aplicativo, o botão também abre o AIOffice que está fechado.
  els.openButton.disabled = busy || !(isReady || (canLaunch && isStopped));
  els.stopButton.hidden = !(isReady && canLaunch);
  if (isStopped && canLaunch) {
    els.connectButton.textContent = 'Ligar em segundo plano';
    if (currentState.errorCode === 'app-closed') els.connectionMessage.textContent = 'O AIOffice está fechado neste computador. Ligue em segundo plano ou abra a janela dele por aqui.';
  }
  els.version.textContent = currentState.version ? `AIOffice ${currentState.version} · porta ${currentState.port ?? activePort ?? ''}`.trim() : 'AIOffice 3';
  els.onboarding.hidden = !(currentState.errorCode === 'app-closed' || currentState.errorCode === 'app-old');
  renderQuotaSync();
  if (currentState.gap && els.gap.hidden) showGap(currentState.gap);
  if (readinessChanged && els.roomList.children.length) renderOffice();
  if (readinessChanged) syncActiveAgentConsole();
}

function showGap(message) {
  els.gapMessage.textContent = message || 'Pode haver uma lacuna no histórico de eventos. Abra o AIOffice para conferir o feed completo.';
  els.gap.hidden = false;
}

function renderFeed() {
  const recent = feedItems.slice(0, 50);
  const groups = groupFeedByProject(recent, {
    project: els.projectFilter.value || ALL_FILTER,
    kind: els.activityFilter.value || ALL_FILTER,
  });
  const count = groups.reduce((total, group) => total + group.items.length, 0);
  els.feedCount.textContent = `${count} ${count === 1 ? 'evento' : 'eventos'}`;
  els.empty.hidden = count > 0;
  els.empty.querySelector('p').textContent = recent.length && !count
    ? 'Nenhuma atividade corresponde a esses filtros.'
    : 'Quando os agentes trabalharem, as atividades aparecerão neste painel.';
  els.feed.replaceChildren(...groups.map(renderProjectGroup));
}

function renderOffice() {
  const agents = Array.isArray(officeSnapshot.agents) ? officeSnapshot.agents : [];
  const groups = new Map();

  for (const room of Array.isArray(officeSnapshot.rooms) ? officeSnapshot.rooms : []) {
    if (room?.name && !groups.has(room.name)) groups.set(room.name, []);
  }
  for (const agent of agents) {
    const roomName = agent.roomName || 'Sem projeto';
    if (!groups.has(roomName)) groups.set(roomName, []);
    groups.get(roomName).push(agent);
  }

  const entries = [...groups.entries()];
  els.rosterCount.textContent = `${agents.length} ${agents.length === 1 ? 'agente' : 'agentes'} · ${entries.length} ${entries.length === 1 ? 'projeto' : 'projetos'}`;
  els.rosterEmpty.hidden = entries.length > 0;
  els.roomList.replaceChildren(...entries.map(([roomName, roomAgents]) => renderRoom(roomName, roomAgents)));
  renderQuotas();
  renderFilters();
  renderFeed();
  syncActiveAgentConsole();
}

function renderQuotaSync() {
  const ready = currentState.state === 'ready';
  const hasCachedAccounts = Array.isArray(officeSnapshot.accounts) && officeSnapshot.accounts.length > 0;
  els.quotaSync.textContent = ready ? 'Conectado' : hasCachedAccounts ? 'Última leitura guardada' : 'Aguardando conexão';
  els.quotaSync.dataset.state = ready ? 'ready' : hasCachedAccounts ? 'cached' : currentState.state || 'starting';
}

function providerInfo(account) {
  const provider = account.provider || '';
  const known = PROVIDER_MARKS[provider];
  const label = account.providerName || provider || 'IA';
  return { provider, label, style: known?.style || provider, mark: known?.mark || label.slice(0, 1).toUpperCase() || 'IA' };
}

function createQuotaMeter(label) {
  const el = document.createElement('div');
  el.className = 'quota-meter';

  const head = document.createElement('div');
  head.className = 'quota-meter__head';
  const name = document.createElement('span');
  name.className = 'quota-meter__name';
  name.textContent = label;
  const value = document.createElement('strong');
  value.className = 'quota-meter__value';
  head.append(name, value);

  const track = document.createElement('div');
  track.className = 'quota-meter__track';
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  const fill = document.createElement('span');
  fill.className = 'quota-meter__fill';
  track.append(fill);

  const reset = document.createElement('span');
  reset.className = 'quota-meter__reset';
  el.append(head, track, reset);
  return { el, name, value, track, fill, reset };
}

function createQuotaCard() {
  const el = document.createElement('article');
  el.className = 'quota-card';

  const head = document.createElement('div');
  head.className = 'quota-card__head';
  const badge = document.createElement('span');
  badge.className = 'quota-provider-badge';
  badge.setAttribute('aria-hidden', 'true');
  const identity = document.createElement('div');
  identity.className = 'quota-card__identity';
  const name = document.createElement('strong');
  name.className = 'quota-card__name';
  const subtitle = document.createElement('span');
  subtitle.className = 'quota-card__subtitle';
  identity.append(name, subtitle);
  const state = document.createElement('span');
  state.className = 'quota-card__state';
  head.append(badge, identity, state);

  const updated = document.createElement('p');
  updated.className = 'quota-card__updated';
  const meters = document.createElement('div');
  meters.className = 'quota-meter-grid';
  const meterRefs = new Map();
  for (const spec of QUOTA_WINDOWS) {
    const meter = createQuotaMeter(spec.label);
    meterRefs.set(spec.key, meter);
    meters.append(meter.el);
  }
  const note = document.createElement('p');
  note.className = 'quota-card__note';
  el.append(head, updated, meters, note);
  return { el, badge, name, subtitle, state, updated, meters, meterRefs, note };
}

function quotaAge(fetchedAt, now) {
  const delta = Math.max(0, now - fetchedAt);
  if (delta < 60_000) return 'agora';
  if (delta < 3_600_000) return `há ${Math.floor(delta / 60_000)} min`;
  if (delta < 86_400_000) return `há ${Math.floor(delta / 3_600_000)} h`;
  return `há ${Math.floor(delta / 86_400_000)} d`;
}

function quotaResetLabel(resetsAt, now) {
  const delta = Math.max(0, resetsAt - now);
  if (delta < 60_000) return 'menos de 1 min';
  if (delta < 3_600_000) return `${Math.ceil(delta / 60_000)} min`;
  if (delta < 86_400_000) {
    const hours = Math.floor(delta / 3_600_000);
    const minutes = Math.floor((delta % 3_600_000) / 60_000);
    return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
  }
  const days = Math.floor(delta / 86_400_000);
  const hours = Math.floor((delta % 86_400_000) / 3_600_000);
  return hours ? `${days} d ${hours} h` : `${days} d`;
}

function updateQuotaMeter(refs, label, window, fetchedAt, duration, now) {
  refs.name.textContent = label;
  refs.track.setAttribute('aria-label', `${label}: uso indisponível`);
  refs.track.removeAttribute('aria-valuenow');
  refs.track.removeAttribute('aria-valuetext');
  refs.el.dataset.level = 'unknown';
  refs.value.textContent = '—';
  refs.fill.style.width = '0%';
  refs.reset.textContent = window ? 'Uso atual desconhecido' : 'Sem leitura';

  if (!window || !Number.isFinite(Number(window.utilization))) return;
  const resetsAt = Number.isFinite(Number(window.resetsAt)) ? Number(window.resetsAt) : undefined;
  const renewed = resetsAt !== undefined ? resetsAt <= now : now - fetchedAt >= duration;
  if (renewed) {
    refs.track.setAttribute('aria-label', `${label}: a janela renovou; uso atual desconhecido`);
    refs.track.setAttribute('aria-valuetext', 'Janela renovada; o uso atual não foi informado.');
    refs.reset.textContent = 'Janela renovada · uso desconhecido';
    return;
  }

  const pct = Math.round(Math.max(0, Math.min(100, Number(window.utilization))) * 10) / 10;
  const formattedPct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(pct);
  refs.el.dataset.level = pct >= 90 ? 'high' : pct >= 70 ? 'medium' : 'low';
  refs.track.setAttribute('aria-label', `${label}: ${formattedPct}% usado`);
  refs.track.setAttribute('aria-valuenow', String(pct));
  refs.track.setAttribute('aria-valuetext', `${formattedPct}% usado`);
  refs.value.textContent = `${formattedPct}% usado`;
  refs.fill.style.width = `${pct}%`;
  refs.reset.textContent = resetsAt === undefined ? 'Reinício não informado' : `Renova em ${quotaResetLabel(resetsAt, now)}`;
}

function updateQuotaCard(refs, account, now) {
  const { provider, label: providerLabel, style, mark } = providerInfo(account);
  const usage = account.usage;
  const windows = new Map((usage?.windows || []).map((window) => [window.kind, window]));
  const noQuota = usage?.noQuota === true;
  const hasReading = windows.size > 0 || noQuota;
  const plan = account.plan || '';
  const sessions = Number.isInteger(account.sessions) && account.sessions > 0
    ? `${account.sessions} ${account.sessions === 1 ? 'sessão' : 'sessões'}`
    : '';
  const subtitle = [providerLabel, plan, sessions].filter(Boolean).join(' · ');

  refs.el.dataset.provider = style;
  refs.badge.dataset.provider = style;
  refs.badge.textContent = mark;
  refs.name.textContent = account.name || 'Conta';
  refs.subtitle.textContent = subtitle;
  refs.updated.textContent = usage ? `Última leitura ${quotaAge(usage.fetchedAt, now)}` : 'Dados de cota ainda não recebidos';

  const state = noQuota ? 'noquota' : account.usageStatus === 'stale' ? 'stale' : hasReading ? 'ok' : 'empty';
  refs.el.dataset.state = state;
  refs.state.textContent = noQuota ? 'Sem cota' : state === 'stale' ? 'Dados antigos' : hasReading ? 'Recente' : 'Aguardando';

  const supportsQuota = QUOTA_PROVIDERS.has(provider);
  const specs = QUOTA_WINDOWS.filter(({ key }) => {
    if (noQuota) return false;
    if (windows.has(key)) return true;
    return supportsQuota && (key === 'session' || key === 'week');
  });
  const specByKey = new Map(specs.map((spec) => [spec.key, spec]));
  for (const [key, meter] of refs.meterRefs) {
    const spec = specByKey.get(key);
    meter.el.hidden = !spec;
    if (spec) updateQuotaMeter(meter, spec.label, windows.get(key), usage?.fetchedAt || 0, spec.duration, now);
  }
  refs.meters.hidden = specs.length === 0;

  if (noQuota) {
    refs.note.textContent = 'A última leitura informou que esta conta está sem cota nem créditos para usar.';
  } else if (!hasReading) {
    refs.note.textContent = supportsQuota
      ? 'Os limites aparecem assim que o AIOffice receber a primeira leitura desta conta.'
      : 'Este provedor ainda não informa cota ao AIOffice.';
  } else if (state === 'stale') {
    refs.note.textContent = 'Os números podem ter mudado desde esta leitura.';
  } else {
    refs.note.textContent = '';
  }
  refs.note.hidden = !refs.note.textContent;
}

function renderQuotas() {
  const accounts = Array.isArray(officeSnapshot.accounts) ? officeSnapshot.accounts : [];
  const now = Date.now();
  const nextRefs = new Map();
  const cards = accounts.map((account) => {
    let refs = quotaCardRefs.get(account.id);
    if (!refs) refs = createQuotaCard();
    updateQuotaCard(refs, account, now);
    nextRefs.set(account.id, refs);
    return refs.el;
  });
  quotaCardRefs = nextRefs;
  els.quotaCount.textContent = `${accounts.length} ${accounts.length === 1 ? 'conta' : 'contas'}`;
  els.quotaEmpty.hidden = accounts.length > 0;
  els.quotaEmpty.textContent = currentState.state === 'ready'
    ? 'Nenhuma conta foi detectada ainda. Use o Claude Code ou o Codex e aguarde a primeira leitura.'
    : 'Abra o AIOffice para carregar as cotas das contas detectadas.';
  els.quotaList.replaceChildren(...cards);
  renderQuotaSync();
}

function refreshQuotaClock() {
  const now = Date.now();
  const accounts = new Map((officeSnapshot.accounts || []).map((account) => [account.id, account]));
  for (const [id, refs] of quotaCardRefs) {
    const account = accounts.get(id);
    if (account) updateQuotaCard(refs, account, now);
  }
}

function renderFilters() {
  const project = els.projectFilter.value || ALL_FILTER;
  const projects = listProjects(feedItems.slice(0, 50), officeSnapshot.rooms);
  els.projectFilter.replaceChildren(createOption(ALL_FILTER, 'Todos os projetos'));
  for (const name of projects) els.projectFilter.append(createOption(name, name));
  if (projects.includes(project)) els.projectFilter.value = project;

  const kind = els.activityFilter.value || ALL_FILTER;
  els.activityFilter.replaceChildren(createOption(ALL_FILTER, 'Todos os tipos'));
  for (const value of ACTIVITY_KINDS) els.activityFilter.append(createOption(value, ACTIVITY_LABELS[value] || value));
  if (ACTIVITY_KINDS.includes(kind)) els.activityFilter.value = kind;
}

function createOption(value, label) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  return option;
}

function renderRoom(roomName, agents) {
  const room = document.createElement('li');
  room.className = 'room-card';

  const heading = document.createElement('div');
  heading.className = 'room-heading';
  const title = document.createElement('span');
  title.className = 'room-name';
  title.textContent = roomName;
  const count = document.createElement('span');
  count.className = 'room-count';
  count.textContent = `${agents.length} ${agents.length === 1 ? 'agente' : 'agentes'}`;
  heading.append(title, count);
  room.append(heading);

  if (!agents.length) {
    const empty = document.createElement('p');
    empty.className = 'room-empty';
    empty.textContent = 'Nenhum agente presente';
    room.append(empty);
    return room;
  }

  const list = document.createElement('ul');
  list.className = 'agent-list';
  for (const agent of agents) {
    const row = document.createElement('li');
    row.className = 'agent-row';
    const avatar = createAgentAvatar(agent, 'roster-avatar');
    const identity = document.createElement('span');
    identity.className = 'agent-identity';
    const name = document.createElement('span');
    name.className = 'agent-name';
    name.textContent = agent.name || 'Agente';
    const contextLabels = agentIdentityContext(agent);
    const context = document.createElement('span');
    context.className = 'agent-context';
    if (contextLabels.projectName) {
      const project = document.createElement('span');
      project.className = 'agent-project';
      project.textContent = contextLabels.projectName;
      project.title = contextLabels.projectName;
      context.append(project);
    }
    if (contextLabels.providerName) {
      const provider = document.createElement('span');
      provider.className = 'agent-provider';
      provider.textContent = contextLabels.providerName;
      provider.title = contextLabels.providerName;
      context.append(provider);
    }
    identity.append(name);
    if (context.childElementCount) identity.append(context);
    const status = document.createElement('span');
    status.className = 'agent-status';
    status.textContent = statusLabel(agent.status);
    if (agent.activity) status.title = agent.activity;
    const actions = document.createElement('span');
    actions.className = 'agent-actions';
    const terminal = document.createElement('button');
    terminal.className = 'agent-action';
    terminal.type = 'button';
    terminal.textContent = 'Conversa';
    terminal.disabled = currentState.state !== 'ready' || !officeSnapshot.meta?.terminal || agent.demo === true;
    terminal.title = terminal.disabled ? 'Conversa indisponível agora' : `Ver a conversa de ${agent.name}`;
    terminal.setAttribute('aria-label', `Ver a conversa de ${agent.name}`);
    terminal.addEventListener('click', () => openAgentConsole(agent, false));
    const message = document.createElement('button');
    message.className = 'agent-action agent-action-primary';
    message.type = 'button';
    message.textContent = 'Instrução';
    message.disabled = !canMessage(agent);
    message.title = message.disabled ? 'Este agente não recebe instruções pelo AIOffice agora' : `Enviar instrução para ${agent.name}`;
    message.setAttribute('aria-label', `Enviar instrução para ${agent.name}`);
    message.addEventListener('click', () => openAgentConsole(agent, true));
    actions.append(terminal, message);
    row.append(avatar, identity, status, actions);
    list.append(row);
  }
  room.append(list);
  return room;
}

function safeStatus(status) {
  return ['working', 'waiting', 'shell', 'idle', 'done', 'offline'].includes(status) ? status : 'offline';
}

function statusLabel(status) {
  const labels = { working: 'Trabalhando', waiting: 'Esperando você', shell: 'Comando', idle: 'Livre', done: 'Concluído', offline: 'Offline' };
  return labels[status] || 'Offline';
}

function renderProjectGroup(group) {
  const section = document.createElement('section');
  section.className = 'project-group';
  const heading = document.createElement('h3');
  heading.className = 'project-heading';
  const name = document.createElement('span');
  name.className = 'project-name';
  name.textContent = group.name;
  const count = document.createElement('span');
  count.className = 'project-count';
  count.textContent = `${group.items.length}`;
  heading.append(name, count);
  const list = document.createElement('ol');
  list.className = 'feed-list';
  for (const item of group.items) list.append(renderFeedItem(item));
  section.append(heading, list);
  return section;
}

function renderFeedItem(item) {
  const activity = item.activity || {};
  const li = document.createElement('li');
  li.className = 'feed-item';
  li.dataset.kind = activity.kind || 'other';

  const agent = findAgent(item.agentId);
  li.append(createAgentAvatar(agent, 'feed-avatar', { id: item.agentId, name: item.agentName }));

  const main = document.createElement('div');
  main.className = 'feed-main';
  const top = document.createElement('div');
  top.className = 'feed-topline';
  const title = document.createElement('p');
  title.className = 'feed-title';
  title.textContent = item.agentName || agent?.name || 'Agente';
  const time = document.createElement('time');
  time.className = 'feed-time';
  const timestamp = Number(activity.at);
  if (Number.isFinite(timestamp) && timestamp > 0) {
    time.dateTime = new Date(timestamp).toISOString();
    time.textContent = formatRelativeTime(timestamp);
  }
  top.append(title, time);

  const meta = document.createElement('p');
  meta.className = 'feed-meta';
  const contextLabels = agentIdentityContext({
    roomName: agent?.roomName || item.roomName,
    provider: agent?.provider,
  });
  if (contextLabels.projectName) {
    const project = document.createElement('span');
    project.className = 'feed-project';
    project.textContent = contextLabels.projectName;
    project.title = contextLabels.projectName;
    meta.append(project);
  }
  if (contextLabels.providerName) {
    const provider = document.createElement('span');
    provider.className = 'feed-provider';
    provider.textContent = contextLabels.providerName;
    meta.append(provider);
  }
  if (agent) {
    const status = document.createElement('span');
    status.className = 'feed-agent-status';
    status.textContent = statusLabel(agent.status);
    meta.append(status);
  }

  const action = document.createElement('div');
  action.className = 'feed-action';
  const icon = document.createElement('span');
  icon.className = 'feed-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = activity.icon || iconFor(activity.kind);
  const description = document.createElement('span');
  description.className = 'feed-description';
  description.textContent = activity.text || activityLabel(activity.kind);
  action.append(icon, description);
  if (meta.childElementCount) main.append(top, meta, action);
  else main.append(top, action);

  if (activity.detail) {
    const detail = document.createElement('p');
    detail.className = 'feed-detail';
    detail.textContent = activity.detail;
    main.append(detail);
  }
  li.append(main);
  return li;
}

function createAgentAvatar(agent, className, fallback = {}) {
  const label = agent?.name || fallback.name || 'Agente';
  const avatar = avatarSourceAgent(agent, fallback);
  const url = globalThis.AIOfficeAvatar?.render(avatar);
  if (!url) {
    const placeholder = document.createElement('div');
    placeholder.className = `${className} avatar-fallback`;
    placeholder.setAttribute('role', 'img');
    placeholder.setAttribute('aria-label', `Avatar de ${label}`);
    placeholder.textContent = avatarInitial(label);
    return placeholder;
  }

  const image = document.createElement('img');
  image.className = className;
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  image.draggable = false;
  image.src = url;
  return image;
}

function findAgent(agentId) {
  return officeSnapshot.agents.find((agent) => agent.id === agentId);
}

function canMessage(agent) {
  return Boolean(currentState.state === 'ready' && agent?.id && officeSnapshot.meta?.messages && agent.canMessage);
}

function syncActiveAgentConsole() {
  if (!activeAgentId) return;
  const agent = findAgent(activeAgentId);
  const canSend = canMessage(agent);
  els.messageInput.disabled = !canSend;
  els.sendMessage.disabled = !canSend || !els.messageInput.value.trim() || Boolean(activeMessageRequestId);
  if (currentState.state !== 'ready') {
    els.terminalNote.textContent = 'O AIOffice fechou. Abra o aplicativo para retomar esta conversa e enviar instruções.';
  }
}

function stopTerminalPolling() {
  clearInterval(terminalTimer);
  terminalTimer = undefined;
  terminalBusy = false;
}

async function loadTerminal(agentId) {
  let result;
  try {
    result = await send('terminalOpen', { agentId });
  } catch {
    result = { ok: false, error: 'A conexão com a extensão foi interrompida. Tente novamente.' };
  }
  if (activeAgentId !== agentId) return;
  if (!result?.ok) {
    els.terminalNote.textContent = result?.error || 'Não foi possível abrir a conversa deste agente.';
    return;
  }
  els.terminalList.replaceChildren();
  appendTerminalEntries(Array.isArray(result.entries) ? result.entries : []);
  terminalCursor = Number.isInteger(result.next) ? result.next : 0;
  els.terminalNote.textContent = result.truncated
    ? 'Mostrando os eventos mais recentes desta conversa. O começo está na tela do AIOffice.'
    : 'Conversa do agente ao vivo.';
  clearInterval(terminalTimer);
  terminalTimer = setInterval(() => void pollTerminal(agentId), TERMINAL_EVERY_MS);
}

async function pollTerminal(agentId) {
  if (terminalBusy || activeAgentId !== agentId || document.visibilityState !== 'visible' || currentState.state !== 'ready') return;
  terminalBusy = true;
  try {
    const result = await send('terminalPoll', { agentId, after: terminalCursor });
    if (activeAgentId !== agentId || !result?.ok) return;
    if (result.reset) {
      // O AIOffice reiniciou e recomeçou a contagem: a conversa é carregada de novo.
      stopTerminalPolling();
      void loadTerminal(agentId);
      return;
    }
    if (Array.isArray(result.entries) && result.entries.length) appendTerminalEntries(result.entries);
    if (Number.isInteger(result.next)) terminalCursor = result.next;
  } catch {
    // A próxima rodada tenta de novo.
  } finally {
    terminalBusy = false;
  }
}

function openAgentConsole(agent, focusComposer) {
  if (!agent?.id) return;
  stopTerminalPolling();
  activeAgentId = agent.id;
  activeMessageRequestId = null;
  terminalCursor = 0;
  els.dialogTitle.textContent = agent.name || 'Agente';
  els.dialogMeta.textContent = [agent.roomName || 'Sem projeto', agent.provider || 'AIOffice', statusLabel(agent.status)].filter(Boolean).join(' · ');
  const avatar = globalThis.AIOfficeAvatar?.render(avatarSourceAgent(agent));
  els.dialogAvatar.src = avatar || '';
  els.dialogAvatar.hidden = !avatar;
  els.terminalList.replaceChildren();
  els.messageInput.value = '';
  els.messageInput.disabled = !canMessage(agent);
  els.sendMessage.disabled = true;
  els.messageStatus.textContent = !canMessage(agent)
    ? 'Este agente não recebe instruções pelo AIOffice agora.'
    : agent.copy
    ? 'A resposta chega numa conversa nova deste agente, aberta pelo AIOffice. A conversa original não é alterada.'
    : agent.status === 'working' || agent.status === 'shell'
    ? 'O agente está ocupado: a instrução entra na fila e segue no próximo turno.'
    : '';
  const ready = currentState.state === 'ready' && officeSnapshot.meta?.terminal;
  els.terminalNote.textContent = ready ? 'Carregando a conversa recente…' : 'Abra o AIOffice para ver a conversa e enviar instruções.';
  if (!els.agentDialog.open) els.agentDialog.showModal();
  if (ready) void loadTerminal(agent.id);
  if (focusComposer) requestAnimationFrame(() => els.messageInput.focus());
}

function closeAgentConsole() {
  stopTerminalPolling();
  activeAgentId = null;
  activeMessageRequestId = null;
}

function renderTerminalEntry(entry, agentName) {
  if (!entry || typeof entry !== 'object') return null;
  const row = document.createElement('li');
  row.className = `terminal-entry terminal-entry-${entry.kind || 'system'}`;
  const heading = document.createElement('p');
  heading.className = 'terminal-entry-label';
  const labels = { user: 'Você', assistant: agentName, thinking: 'Pensando', tool: 'Ação', result: entry.error ? 'Erro da ferramenta' : 'Resultado', system: 'Sistema' };
  heading.textContent = labels[entry.kind] || 'Atividade';
  const content = document.createElement('pre');
  content.className = 'terminal-entry-content';
  if (entry.kind === 'tool') {
    content.textContent = [entry.title, entry.input].filter(Boolean).join('\n');
  } else {
    content.textContent = entry.text || entry.detail || (entry.kind === 'thinking' ? 'O agente está pensando…' : '');
  }
  row.append(heading);
  if (entry.kind === 'thinking' && content.textContent) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Ver pensamento';
    details.append(summary, content);
    row.append(details);
  } else if (content.textContent) row.append(content);
  if (entry.truncated) {
    const clipped = document.createElement('small');
    clipped.className = 'terminal-entry-clipped';
    clipped.textContent = 'Saída reduzida para manter o painel responsivo.';
    row.append(clipped);
  }
  return row;
}

function appendTerminalEntries(entries) {
  const name = els.dialogTitle.textContent || 'Agente';
  for (const entry of entries) {
    const row = renderTerminalEntry(entry, name);
    if (row) els.terminalList.append(row);
  }
  while (els.terminalList.children.length > 500) els.terminalList.firstElementChild.remove();
  els.terminalList.scrollTop = els.terminalList.scrollHeight;
}

function iconFor(kind) {
  const glyphs = { prompt: '↳', think: '◌', respond: '↗', read: '⌕', search: '⌕', edit: '✎', write: '＋', run: '›', test: '✓', git: '⑂', web: '◎', browser: '▣', plan: '☷', delegate: '⇢', communicate: '↔', ask: '?', mcp: '⌘', skill: '✦', wait: '◷', error: '!', compact: '↘', done: '✓' };
  return glyphs[kind] || '·';
}

function formatRelativeTime(value) {
  const at = Number(value);
  if (!Number.isFinite(at)) return '';
  const delta = Math.max(0, Date.now() - at);
  if (delta < 60_000) return 'agora';
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} min`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} h`;
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(at);
}

function renderPreferences() {
  els.connectOnStartup.checked = preferences.connectOnStartup;
  els.includeDetails.checked = preferences.includeDetails;
  if (document.activeElement !== els.portInput) els.portInput.value = userPort ? String(userPort) : '';
  els.portInput.placeholder = activePort ? `Automática (${activePort})` : 'Automática';
  els.categoryList.replaceChildren(...ACTIVITY_KINDS.map((kind) => {
    const label = document.createElement('label');
    label.className = 'category-row';
    const text = document.createElement('span');
    text.textContent = ACTIVITY_LABELS[kind] || kind;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = preferences.activityKinds[kind];
    input.dataset.kind = kind;
    input.setAttribute('aria-label', `Notificar: ${text.textContent}`);
    label.append(text, input);
    return label;
  }));
  const allEnabled = ACTIVITY_KINDS.every((kind) => preferences.activityKinds[kind]);
  els.toggleAll.textContent = allEnabled ? 'Desativar todos' : 'Ativar todos';
}

async function savePreferences() {
  await send('savePreferences', { preferences });
  renderPreferences();
  renderFeed();
}

function consumeHostMessage(message) {
  if (message?.channel !== 'aioffice-host') return;
  switch (message.type) {
    case 'status':
      currentState = message.status || currentState;
      if (Number.isInteger(currentState.port)) activePort = currentState.port;
      if (!currentState.gap) clearGapBanner();
      renderState();
      break;
    case 'feed':
      feedItems = Array.isArray(message.items) ? message.items : feedItems;
      renderFilters();
      renderFeed();
      break;
    case 'snapshot':
      officeSnapshot = message.snapshot || officeSnapshot;
      renderOffice();
      break;
    case 'gap':
      showGap(message.message);
      break;
    case 'gap-cleared':
      clearGapBanner();
      break;
    case 'host':
      hostState = message.host === 'available' || message.host === 'missing' ? message.host : 'unknown';
      renderState();
      break;
  }
}

function acceptSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  if (snapshot.state) currentState = snapshot.state;
  if (Array.isArray(snapshot.feed)) feedItems = snapshot.feed;
  if (snapshot.snapshot) officeSnapshot = snapshot.snapshot;
  if (Number.isInteger(snapshot.port)) activePort = snapshot.port;
  userPort = Number.isInteger(snapshot.userPort) ? snapshot.userPort : null;
  if (snapshot.host === 'available' || snapshot.host === 'missing') hostState = snapshot.host;
}

/** Pede uma leitura ao fundo da extensão. O que mudar chega pelas mensagens; aqui só se trata a falha. */
async function requestSync() {
  try {
    await send('sync');
  } catch {
    // O fundo da extensão estava dormindo ou reiniciando: a próxima rodada resolve.
  }
}

/** Abrir o painel ou pedir para conectar: se o aplicativo estiver fechado e houver ajudante, liga em segundo plano. */
async function requestConnect() {
  try {
    acceptSnapshot(await send('connect', { startIfStopped: true }));
    renderState();
  } catch {
    // O fundo da extensão estava dormindo ou reiniciando: a próxima rodada resolve.
  }
}

function clearGapBanner() {
  els.gap.hidden = true;
  els.gapMessage.textContent = '';
}

/** O fundo pode estar acordando: tenta algumas vezes antes de desistir. */
async function firstState() {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await send('getState');
    } catch (error) {
      if (attempt >= 4) throw error;
      await new Promise((resolve) => { setTimeout(resolve, 250); });
    }
  }
}

/**
 * Quando a pasta da extensão é trocada com o Chrome fechado, o Chrome continua rodando o fundo da versão antiga.
 * Recarregar a extensão troca o fundo; as preferências e o resto do que está guardado continuam lá.
 * Só uma tentativa por versão: se não resolver, o painel explica o que fazer em vez de recarregar sem parar.
 */
async function replaceOldBackground() {
  const version = chrome.runtime.getManifest().version;
  const { aiofficeReloadedFor } = await chrome.storage.local.get('aiofficeReloadedFor');
  if (aiofficeReloadedFor === version) {
    currentState = {
      state: 'error',
      message: 'A extensão foi atualizada, mas o Chrome ainda está com a parte antiga no ar. Abra chrome://extensions e clique em recarregar (↻) no AIOffice.',
    };
    renderState();
    return;
  }
  await chrome.storage.local.set({ aiofficeReloadedFor: version });
  currentState = { state: 'starting', message: 'Terminando a atualização da extensão. Abra o painel de novo em instantes.' };
  renderState();
  chrome.runtime.reload();
}

async function initialize() {
  const stored = await chrome.storage.local.get('preferences');
  preferences = normalizePreferences(stored.preferences);

  const firstReply = await firstState();
  if (!backgroundIsCurrent(firstReply, chrome.runtime.getManifest().version)) {
    await replaceOldBackground();
    return;
  }
  chrome.runtime.onMessage.addListener(consumeHostMessage);
  acceptSnapshot(firstReply);
  renderPreferences();
  renderState();
  renderOffice();
  renderFeed();
  await requestConnect();
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void requestSync();
  }, SYNC_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void requestSync();
  });
}

els.connectButton.addEventListener('click', async () => {
  if (currentState.state !== 'ready') {
    currentState = { state: 'starting', message: 'Procurando o AIOffice neste computador…' };
    renderState();
    await requestConnect();
  } else {
    await requestSync();
  }
  if (currentState.state === 'ready') setFeedback('Painel atualizado.');
});

els.openButton.addEventListener('click', async () => {
  els.openButton.disabled = true;
  const result = await send('open').catch(() => undefined);
  renderState();
  setFeedback(result?.ok ? (result.window ? 'Abrindo a janela do AIOffice…' : 'Abrindo a tela do AIOffice em uma aba…') : result?.error || 'Não foi possível abrir o AIOffice.');
});

els.stopButton.addEventListener('click', async () => {
  els.stopButton.disabled = true;
  const result = await send('stop').catch(() => undefined);
  els.stopButton.disabled = false;
  renderState();
  setFeedback(result?.ok ? 'O AIOffice foi parado.' : result?.error || 'Não foi possível parar o AIOffice.');
});

els.portForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const raw = els.portInput.value.trim();
  els.portStatus.textContent = 'Conferindo…';
  const result = await send('savePort', { port: raw === '' ? null : raw });
  if (!result?.ok) {
    els.portStatus.textContent = result?.error || 'Não foi possível salvar a porta.';
    return;
  }
  acceptSnapshot(result);
  renderPreferences();
  renderState();
  renderOffice();
  els.portStatus.textContent = currentState.state === 'ready'
    ? `AIOffice encontrado na porta ${activePort}.`
    : raw === '' ? 'Porta automática. O AIOffice não respondeu agora.' : `Porta ${raw} salva. O AIOffice não respondeu nela agora.`;
});

els.clearGap.addEventListener('click', async () => {
  await send('clearGap');
  clearGapBanner();
});

els.includeDetails.addEventListener('change', () => {
  preferences.includeDetails = els.includeDetails.checked;
  void savePreferences();
});

els.connectOnStartup.addEventListener('change', () => {
  preferences.connectOnStartup = els.connectOnStartup.checked;
  void savePreferences();
});

els.categoryList.addEventListener('change', (event) => {
  const kind = event.target?.dataset?.kind;
  if (!ACTIVITY_KINDS.includes(kind)) return;
  preferences.activityKinds[kind] = event.target.checked;
  void savePreferences();
});

els.toggleAll.addEventListener('click', () => {
  const enable = !ACTIVITY_KINDS.every((kind) => preferences.activityKinds[kind]);
  preferences.activityKinds = Object.fromEntries(ACTIVITY_KINDS.map((kind) => [kind, enable]));
  void savePreferences();
});

els.projectFilter.addEventListener('change', renderFeed);
els.activityFilter.addEventListener('change', renderFeed);

els.closeAgentDialog.addEventListener('click', () => els.agentDialog.close());
els.agentDialog.addEventListener('close', closeAgentConsole);
els.agentDialog.addEventListener('cancel', closeAgentConsole);
els.messageInput.addEventListener('input', () => {
  els.sendMessage.disabled = !canMessage(findAgent(activeAgentId)) || !els.messageInput.value.trim();
});
els.messageForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const agent = findAgent(activeAgentId);
  const text = els.messageInput.value.replace(/\s+$/, '');
  if (!canMessage(agent) || !text || activeMessageRequestId) return;
  const requestId = globalThis.crypto.randomUUID();
  activeMessageRequestId = requestId;
  els.messageStatus.textContent = 'Enviando instrução…';
  els.sendMessage.disabled = true;
  let result;
  try {
    result = await send('agentMessage', { requestId, agentId: agent.id, text });
  } catch {
    result = { ok: false, error: 'A conexão com a extensão foi interrompida. Tente novamente.' };
  }
  if (activeMessageRequestId !== requestId) return;
  activeMessageRequestId = null;
  if (result?.ok) {
    els.messageInput.value = '';
    els.messageStatus.textContent = result.message || 'Instrução enviada.';
  } else {
    els.messageStatus.textContent = result?.error || 'Não foi possível enviar a instrução.';
  }
  els.sendMessage.disabled = !canMessage(findAgent(activeAgentId)) || !els.messageInput.value.trim();
});

window.setInterval(refreshQuotaClock, 60_000);
void initialize();
