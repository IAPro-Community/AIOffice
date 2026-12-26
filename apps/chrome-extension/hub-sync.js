// Uma rodada de leitura da central: estado, agentes, cotas e os eventos novos de cada agente.
// Puro: recebe o cliente e os cursores, devolve o que mudou. Quem guarda e notifica é o service worker.
import { HubError } from './hub-client.js';
import { buildSnapshot, canReceiveInstruction, instructionMode, mapFeedItem, receiptOutcome, terminalEntry } from './hub-map.js';

/** Eventos por agente numa rodada. */
export const FEED_PAGE = 50;
/** Eventos antigos mostrados de um agente que o painel ainda não conhecia. */
export const FIRST_TAIL = 12;
/** Notificações por rodada, para não encher a tela depois de um intervalo longo. */
export const MAX_NOTIFY_PER_SYNC = 6;
/** Depois deste tempo sem ler a central, só o que pede atenção vira notificação. */
export const RECOVERY_AFTER_MS = 2 * 60_000;
/** Tamanho da conversa aberta na janela do agente. */
export const TERMINAL_PAGE = 200;
const NEW_AGENT_SLACK_MS = 60_000;
const ATTENTION = ['ask', 'error', 'done'];

export function statusFromError(error, port) {
  const code = error instanceof HubError ? error.code : 'offline';
  if (code === 'offline') {
    return { state: 'stopped', port, message: 'O AIOffice não está aberto neste computador. Abra o aplicativo e este painel conecta sozinho.', errorCode: 'app-closed' };
  }
  if (code === 'old') return { state: 'error', port, message: error.message, errorCode: 'app-old' };
  if (code === 'foreign') {
    return { state: 'error', port, message: `Outro programa responde na porta ${port}. Confira a porta do AIOffice nas preferências.`, errorCode: 'not-aioffice' };
  }
  if (code === 'refused') {
    return { state: 'error', port, message: 'O AIOffice recusou esta extensão. Atualize o aplicativo e a extensão para a mesma versão.', errorCode: 'refused' };
  }
  return { state: 'error', port, message: error?.message || 'Não foi possível ler o AIOffice.', errorCode: 'hub-error' };
}

function plan(agent, cursor) {
  const last = agent.lastSeq;
  if (!cursor) return { after: Math.max(0, last - FIRST_TAIL), anchor: false, known: false, gap: false };
  if (cursor.seq === 0) return { after: Math.max(0, last - FEED_PAGE), anchor: false, known: true, gap: last > FEED_PAGE };
  if (last > cursor.seq && last - cursor.seq < FEED_PAGE) return { after: cursor.seq - 1, anchor: true, known: true, gap: false };
  // Longe demais do último ponto lido, ou a central recomeçou a contagem.
  return { after: Math.max(0, last - FEED_PAGE), anchor: false, known: false, gap: true };
}

async function readAgent(client, agent, cursor, lastSyncAt) {
  const last = Number.isInteger(agent.lastSeq) ? agent.lastSeq : 0;
  // Mesma contagem: nada novo. (Se a central reiniciou e parou por acaso no mesmo número, o próximo evento
  // desfaz o engano: a âncora não confere e o que veio depois do último evento lido entra como novo.)
  if (cursor && cursor.seq === last) return { cursor, items: [], fresh: [], gap: false };
  if (last <= 0) return { cursor: { seq: 0, at: 0 }, items: [], fresh: [], gap: false };

  const step = plan(agent, cursor);
  const response = await client.timeline(agent.id, step.after, FEED_PAGE + 1);
  let events = Array.isArray(response?.events) ? response.events : [];
  let known = step.known;
  let gap = step.gap || response?.reset === true;
  if (step.anchor) {
    const anchor = events[0];
    if (response?.reset || !anchor || anchor.seq !== cursor.seq || anchor.at !== cursor.at) {
      // O evento em que o painel parou não é mais o mesmo: a central reiniciou. Nada aqui é comprovadamente novo.
      known = false;
      gap = true;
    } else {
      events = events.slice(1);
    }
  }
  const tail = events[events.length - 1];
  // Novo de verdade: o que vem depois do ponto lido. Sem esse ponto (central reiniciada ou muito tempo sem ler),
  // vale a hora do último evento lido deste agente; para um agente que o painel nunca viu, a hora da última leitura.
  const isNew = (item) => {
    if (known) return true;
    if (cursor) return item.activity.at > cursor.at;
    return lastSyncAt > 0 && item.activity.at > lastSyncAt - NEW_AGENT_SLACK_MS;
  };
  const items = [];
  const fresh = [];
  for (const event of events) {
    const item = mapFeedItem(agent, event);
    if (!item) continue;
    items.push(item);
    if (isNew(item)) fresh.push(item.id);
  }
  return { cursor: tail ? { seq: tail.seq, at: tail.at } : cursor ?? { seq: last, at: 0 }, items, fresh, gap };
}

/**
 * @returns {Promise<{ok: true, status, snapshot, items, fresh: string[], cursors, gap: boolean, syncedAt: number}
 *   | {ok: false, status}>}
 */
export async function syncOnce({ client, cursors = {}, lastSyncAt = 0, now = Date.now() }) {
  let health;
  let agents;
  try {
    health = await client.health();
    agents = (await client.agents())?.agents;
    if (!Array.isArray(agents)) throw new HubError('foreign', 'Quem respondeu nesta porta não é o AIOffice.');
  } catch (error) {
    return { ok: false, status: statusFromError(error, client.port) };
  }
  const features = Array.isArray(health.features) ? health.features : [];
  let accounts = [];
  if (features.includes('quotas')) {
    try {
      accounts = (await client.quotas())?.accounts ?? [];
    } catch {
      accounts = [];
    }
  }

  const nextCursors = {};
  const items = [];
  const fresh = [];
  let gap = false;
  const real = agents.filter((agent) => agent && typeof agent.id === 'string' && !agent.demo);
  const results = await Promise.all(real.map((agent) => readAgent(client, agent, cursors[agent.id], lastSyncAt)
    .catch(() => ({ cursor: cursors[agent.id], items: [], fresh: [], gap: false }))));
  real.forEach((agent, index) => {
    const result = results[index];
    if (result.cursor) nextCursors[agent.id] = result.cursor;
    items.push(...result.items);
    fresh.push(...result.fresh);
    if (result.gap && cursors[agent.id]) gap = true;
  });
  items.sort((a, b) => b.activity.at - a.activity.at);

  return {
    ok: true,
    status: { state: 'ready', version: health.version, port: client.port, features },
    snapshot: buildSnapshot(agents, accounts, features),
    items,
    fresh,
    cursors: nextCursors,
    gap,
    syncedAt: now,
  };
}

/** Quais eventos novos viram notificação nesta rodada. `allow` aplica as preferências do usuário. */
export function pickNotifications(items, fresh, { lastSyncAt = 0, now = Date.now(), allow = () => true } = {}) {
  const ids = new Set(fresh);
  const recovering = lastSyncAt > 0 && now - lastSyncAt > RECOVERY_AFTER_MS;
  const rank = (item) => {
    const at = ATTENTION.indexOf(item.activity?.kind);
    return at < 0 ? ATTENTION.length : at;
  };
  return items
    .filter((item) => ids.has(item.id) && allow(item) && (!recovering || rank(item) < ATTENTION.length))
    .sort((a, b) => rank(a) - rank(b) || b.activity.at - a.activity.at)
    .slice(0, MAX_NOTIFY_PER_SYNC);
}

/** Abre a conversa de um agente: os eventos mais recentes e o ponto de onde continuar. */
export async function openTerminal(client, agentId) {
  const agents = (await client.agents())?.agents;
  const agent = Array.isArray(agents) ? agents.find((a) => a?.id === agentId) : undefined;
  if (!agent) throw new HubError('http', 'Este agente não está mais no AIOffice.');
  const after = Math.max(0, (agent.lastSeq || 0) - TERMINAL_PAGE);
  const response = await client.timeline(agentId, after, TERMINAL_PAGE);
  const events = Array.isArray(response?.events) ? response.events : [];
  return { entries: events.map(terminalEntry).filter(Boolean), next: response?.next ?? after, truncated: after > 0 || events[0]?.seq > 1 };
}

/** Lê o que entrou na conversa desde `after`. `reset`: a central recomeçou; o painel deve reabrir. */
export async function pollTerminal(client, agentId, after) {
  const response = await client.timeline(agentId, after, TERMINAL_PAGE);
  if (response?.reset) return { reset: true, entries: [], next: after };
  const events = Array.isArray(response?.events) ? response.events : [];
  return { entries: events.map(terminalEntry).filter(Boolean), next: response?.next ?? after };
}

/** Manda uma instrução de conversa. A central decide; aqui só se traduz o recibo. */
export async function sendInstruction(client, { requestId, agentId, text }) {
  const body = typeof text === 'string' ? text.trim() : '';
  if (!body) return { ok: false, error: 'Escreva a instrução antes de enviar.' };
  if (body.length > 20_000) return { ok: false, error: 'A instrução é longa demais.' };
  try {
    const health = await client.health();
    const agents = (await client.agents())?.agents;
    const agent = Array.isArray(agents) ? agents.find((a) => a?.id === agentId) : undefined;
    if (!agent) return { ok: false, error: 'Este agente não está mais no AIOffice.' };
    if (!canReceiveInstruction(agent, (health.features ?? []).includes('talk'))) {
      return { ok: false, error: 'Este agente não recebe instruções pelo AIOffice agora.' };
    }
    const receipt = await client.command({ id: requestId, type: 'instruction.send', agentId, mode: instructionMode(agent), text: body });
    return receiptOutcome(receipt, agent);
  } catch (error) {
    if (error instanceof HubError && error.code === 'offline') return { ok: false, error: 'O AIOffice não está aberto neste computador.' };
    return { ok: false, error: error?.message || 'Não foi possível enviar a instrução.' };
  }
}
