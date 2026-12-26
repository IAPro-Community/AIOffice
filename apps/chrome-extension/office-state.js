// Confere e enxuga o que a extensão guarda no navegador e o que manda para o painel.
// Nada que vem do armazenamento ou da rede é desenhado sem passar por aqui.
import { ACTIVITY_KINDS } from './activity-kinds.js';
import { QUOTA_WINDOW_KINDS } from './hub-map.js';

export const OFFICE_STATES = Object.freeze(['starting', 'ready', 'stopped', 'error']);
const AGENT_STATUS = new Set(['working', 'waiting', 'shell', 'idle', 'done', 'offline']);
const USAGE_STATUS = new Set(['ok', 'stale', 'disabled']);
const MAX_ROOMS = 100;
const MAX_AGENTS = 300;
const MAX_ACCOUNTS = 100;

/**
 * O fundo que respondeu é o desta versão da extensão? O fundo da 2.x não manda `build`,
 * e um fundo de outra versão manda um número diferente do manifesto.
 */
export function backgroundIsCurrent(reply, manifestVersion) {
  return Boolean(reply) && typeof reply === 'object' && typeof reply.build === 'string' && reply.build === manifestVersion;
}

export function normalizeOfficeState(value) {
  return OFFICE_STATES.includes(value) ? value : 'error';
}

function safeLabel(value, max = 80) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';
}

function safeId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 && value.trim() === value && !/[\\/\u0000-\u001f\u007f]/.test(value)
    ? value
    : '';
}

function safeTime(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function safeWindow(value) {
  if (!value || typeof value !== 'object' || !QUOTA_WINDOW_KINDS.includes(value.kind)) return undefined;
  if (typeof value.utilization !== 'number' || !Number.isFinite(value.utilization)) return undefined;
  const window = { kind: value.kind, utilization: Math.max(0, Math.min(100, value.utilization)) };
  const resetsAt = safeTime(value.resetsAt);
  if (resetsAt) window.resetsAt = resetsAt;
  return window;
}

function safeUsage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const fetchedAt = safeTime(value.fetchedAt);
  if (!fetchedAt) return undefined;
  const seen = new Set();
  const windows = (Array.isArray(value.windows) ? value.windows : [])
    .map(safeWindow)
    .filter((window) => window && !seen.has(window.kind) && seen.add(window.kind));
  const usage = { fetchedAt, windows };
  if (value.noQuota === true) usage.noQuota = true;
  return usage;
}

function safeAccount(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const id = safeId(input.id);
  if (!id) return undefined;
  const account = {
    id,
    name: safeLabel(input.name) || 'Conta',
    sessions: Number.isInteger(input.sessions) ? Math.max(0, Math.min(999, input.sessions)) : 0,
    usageStatus: USAGE_STATUS.has(input.usageStatus) ? input.usageStatus : 'disabled',
  };
  const provider = safeLabel(input.provider, 40);
  if (provider) account.provider = provider;
  const providerName = safeLabel(input.providerName, 40);
  if (providerName) account.providerName = providerName;
  const plan = safeLabel(input.plan, 40);
  if (plan) account.plan = plan;
  const usage = safeUsage(input.usage);
  if (usage) account.usage = usage;
  return account;
}

function safeAgent(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const agent = {
    id: safeId(input.id),
    name: safeLabel(input.name),
    roomName: safeLabel(input.roomName),
    status: AGENT_STATUS.has(input.status) ? input.status : 'offline',
    provider: safeLabel(input.provider, 40),
    kind: input.kind === 'sub' ? 'sub' : 'main',
    canMessage: input.canMessage === true,
  };
  if (Number.isInteger(input.seed) && input.seed >= 0 && input.seed <= 0xffffffff) agent.seed = input.seed;
  if (input.copy === true) agent.copy = true;
  if (input.demo === true) agent.demo = true;
  const activity = safeLabel(input.activity, 160);
  if (activity) agent.activity = activity;
  return agent;
}

/** O retrato do escritório que o painel desenha: salas, agentes, contas e o que a central permite. */
export function normalizeOfficeSnapshot(value) {
  const input = value && typeof value === 'object' ? value : {};
  const rooms = Array.isArray(input.rooms)
    ? input.rooms.map((room) => ({ name: safeLabel(room?.name) })).filter((room) => room.name).slice(0, MAX_ROOMS)
    : [];
  const agents = Array.isArray(input.agents)
    ? input.agents.map(safeAgent).filter((agent) => agent.id && agent.name).slice(0, MAX_AGENTS)
    : [];
  const accounts = Array.isArray(input.accounts)
    ? input.accounts.map(safeAccount).filter(Boolean).slice(0, MAX_ACCOUNTS)
    : [];
  const meta = input.meta && typeof input.meta === 'object' ? input.meta : {};
  return { rooms, agents, accounts, meta: { terminal: meta.terminal === true, messages: meta.messages === true } };
}

function safeFeedItem(value) {
  const id = typeof value?.id === 'string' && value.id.length <= 640 ? value.id : '';
  const agentId = safeId(value?.agentId);
  const kind = value?.activity?.kind;
  if (!id || !agentId || !ACTIVITY_KINDS.includes(kind)) return undefined;
  const activity = { kind, text: safeLabel(value.activity.text, 400), at: safeTime(value.activity.at) };
  const detail = safeLabel(value.activity.detail, 400);
  if (detail) activity.detail = detail;
  if (value.activity.error === true) activity.error = true;
  return { id, agentId, agentName: safeLabel(value.agentName) || 'Agente', roomName: safeLabel(value.roomName), activity };
}

/** Itens do feed, do mais novo para o mais antigo, sem repetição. */
export function normalizeFeed(value, max = 80) {
  const seen = new Set();
  return (Array.isArray(value) ? value : [])
    .map(safeFeedItem)
    .filter((item) => item && !seen.has(item.id) && seen.add(item.id))
    .sort((a, b) => b.activity.at - a.activity.at)
    .slice(0, max);
}

/** Até onde o painel já leu de cada agente. */
export function normalizeCursors(value) {
  const cursors = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return cursors;
  for (const [id, cursor] of Object.entries(value).slice(0, MAX_AGENTS)) {
    if (!safeId(id) || !Number.isInteger(cursor?.seq) || cursor.seq < 0) continue;
    cursors[id] = { seq: cursor.seq, at: Number.isFinite(cursor.at) ? cursor.at : 0 };
  }
  return cursors;
}
