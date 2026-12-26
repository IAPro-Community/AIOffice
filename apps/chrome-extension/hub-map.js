// Converte o que a central do AIOffice 3 devolve para o formato que o painel desenha.
// Só funções puras: nada aqui fala com o Chrome nem com a rede.
import { cleanText } from './activity-kinds.js';

export const PROVIDER_LABELS = Object.freeze({
  'claude-code': 'Claude Code',
  codex: 'Codex',
  openbot: 'OpenBot',
  omp: 'oh-my-pi',
  opencode: 'OpenCode',
  antigravity: 'Antigravity',
  demo: 'Demonstração',
});

export const QUOTA_WINDOW_KINDS = Object.freeze(['session', 'week', 'month', 'billing', 'week_opus', 'week_sonnet', 'week_fable']);

const STATUS = { working: 'working', waiting_user: 'waiting', idle: 'idle', shell: 'shell', done: 'done', offline: 'offline' };
const RECEIPT_WORDS = {
  accepted: 'Instrução recebida pelo AIOffice',
  queued: 'Instrução na fila do agente',
  delivered: 'Instrução entregue ao agente',
  applied: 'Instrução cumprida',
  unconfirmed: 'Instrução entregue, sem confirmação do agente',
  failed: 'A instrução falhou',
  expired: 'A instrução expirou',
  cancelled: 'Instrução cancelada',
  rejected: 'Instrução recusada pelo AIOffice',
};
const RECEIPT_BAD = new Set(['failed', 'expired', 'rejected']);

export function providerLabel(id) {
  const key = typeof id === 'string' ? id : '';
  return PROVIDER_LABELS[key] || cleanText(key, 40) || 'AIOffice';
}

export function mapStatus(status) {
  return STATUS[status] || 'offline';
}

export function canReceiveInstruction(agent, talk) {
  const caps = Array.isArray(agent?.capabilities) ? agent.capabilities : [];
  return Boolean(talk && agent && !agent.demo && agent.delivery && (caps.includes('send_when_idle') || caps.includes('queue_next_turn')));
}

/** Quando a instrução entra: agora se o agente está livre, senão na fila do próximo turno. */
export function instructionMode(agent) {
  const caps = Array.isArray(agent?.capabilities) ? agent.capabilities : [];
  const busy = agent?.status === 'working' || agent?.status === 'shell';
  if (!busy && caps.includes('send_when_idle')) return 'now';
  return caps.includes('queue_next_turn') ? 'next_turn' : 'now';
}

export function mapAgent(agent, { talk = false } = {}) {
  return {
    id: agent.id,
    name: agent.name,
    roomName: agent.projectName || '',
    status: mapStatus(agent.status),
    provider: agent.demo ? PROVIDER_LABELS.demo : providerLabel(agent.provider),
    kind: agent.key?.agent && agent.key.agent !== 'main' ? 'sub' : 'main',
    seed: agent.appearanceSeed,
    canMessage: canReceiveInstruction(agent, talk),
    copy: agent.delivery?.via === 'copy',
    demo: agent.demo === true,
    activity: agent.status === 'waiting_user' ? agent.waitingFor || agent.activity : agent.activity,
  };
}

export function mapAccount(account) {
  const windows = (Array.isArray(account?.windows) ? account.windows : [])
    .filter((w) => QUOTA_WINDOW_KINDS.includes(w?.kind) && Number.isFinite(w?.usedPercent))
    .map((w) => ({ kind: w.kind, utilization: w.usedPercent, ...(Number.isFinite(w.resetsAt) && w.resetsAt > 0 ? { resetsAt: w.resetsAt } : {}) }));
  const read = Number.isFinite(account?.readAt) && account.readAt > 0;
  return {
    id: account.id,
    name: account.label,
    provider: account.provider,
    providerName: account.demo ? PROVIDER_LABELS.demo : providerLabel(account.provider),
    plan: account.plan,
    sessions: account.activity?.sessions,
    usageStatus: account.state === 'ok' ? 'ok' : account.state === 'stale' ? 'stale' : 'disabled',
    ...(read ? { usage: { fetchedAt: account.readAt, windows, ...(account.exhausted === true ? { noQuota: true } : {}) } } : {}),
  };
}

export function buildSnapshot(agents, accounts, features = []) {
  const list = Array.isArray(agents) ? agents : [];
  const talk = features.includes('talk');
  const rooms = [...new Set(list.map((a) => a.projectName).filter(Boolean))].map((name) => ({ name }));
  return {
    rooms,
    agents: list.map((a) => mapAgent(a, { talk })),
    accounts: (Array.isArray(accounts) ? accounts : []).map(mapAccount),
    meta: { terminal: true, messages: talk },
  };
}

const TOOL_KINDS = [
  [/^(ler arquivo|read)$/i, 'read'],
  [/^(procurar|grep|glob)$/i, 'search'],
  [/^(editar( arquivo)?|edit|multiedit)$/i, 'edit'],
  [/^(write|escrever arquivo)$/i, 'write'],
  [/^(terminal|bash)$/i, 'run'],
  [/^testes$/i, 'test'],
  [/^(buscar na web|abrir página|websearch|webfetch)$/i, 'web'],
  [/^(subagente|task|agent)$/i, 'delegate'],
  [/^(lista de tarefas|plano para aprovar)$/i, 'plan'],
  [/^pergunta para você$/i, 'ask'],
  [/^skill$/i, 'skill'],
  [/^mcp__/i, 'mcp'],
];

export function kindFromTool(name) {
  const label = typeof name === 'string' ? name.trim() : '';
  for (const [pattern, kind] of TOOL_KINDS) if (pattern.test(label)) return kind;
  return 'other';
}

function fileSummary(file) {
  if (!file || typeof file.path !== 'string') return '';
  const base = file.path.split(/[\\/]/).pop() || file.path;
  const delta = [Number.isFinite(file.added) ? `+${file.added}` : '', Number.isFinite(file.removed) ? `−${file.removed}` : ''].filter(Boolean).join(' ');
  return [base, delta].filter(Boolean).join(' ');
}

function receiptText(receipt) {
  const words = RECEIPT_WORDS[receipt?.state] || 'Instrução atualizada';
  return receipt?.reason ? `${words}: ${receipt.reason}` : words;
}

/** O que um evento da linha do tempo vira no feed. `null`: não entra no feed. */
export function feedActivity(event) {
  const text = cleanText(event?.text, 400);
  const tool = event?.tool;
  switch (event?.kind) {
    case 'message.user':
      return { kind: 'prompt', text: text || 'Nova instrução' };
    case 'message.agent':
      return { kind: 'respond', text: text || 'Resposta do agente' };
    case 'tool.call':
      return { kind: kindFromTool(tool?.name), text: cleanText(tool?.name, 80) || 'Ferramenta', detail: cleanText(tool?.summary, 400) };
    case 'tool.result':
      return tool?.ok === false
        ? { kind: 'error', text: `${cleanText(tool?.name, 80) || 'Ferramenta'} falhou`, detail: text, error: true }
        : null;
    case 'file.change':
      return { kind: 'edit', text: 'Arquivo alterado', detail: fileSummary(event.file) };
    case 'terminal':
      return { kind: 'run', text: text || 'Comando no terminal', ...(tool?.ok === false ? { error: true } : {}) };
    case 'approval.requested':
      return { kind: 'ask', text: 'Pede a sua aprovação', detail: text };
    case 'approval.resolved':
      return { kind: 'communicate', text: text || 'Aprovação respondida' };
    case 'command.receipt':
      return RECEIPT_BAD.has(event.receipt?.state)
        ? { kind: 'error', text: receiptText(event.receipt), error: true }
        : { kind: 'communicate', text: receiptText(event.receipt) };
    case 'status':
      if (event.status === 'waiting_user') return { kind: 'ask', text: 'Esperando você', detail: text };
      if (event.status === 'done') return { kind: 'done', text: text || 'Trabalho concluído' };
      return null;
    case 'error':
      return { kind: 'error', text: text || 'Erro', error: true };
    default:
      return null;
  }
}

/** Número curto e estável a partir de um texto (FNV-1a). */
function shortHash(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * O id vem do que o evento é (agente, hora, tipo e texto), não da contagem da central:
 * quando ela reinicia e relê a mesma conversa, o mesmo evento volta com o mesmo id e não repete no feed nem em aviso.
 */
export function feedItemId(agentId, at, activity) {
  return `${agentId}#${Number.isFinite(at) ? at : 0}#${activity.kind}#${shortHash(`${activity.text ?? ''}\n${activity.detail ?? ''}`)}`;
}

export function mapFeedItem(agent, event) {
  const activity = feedActivity(event);
  if (!activity || !agent?.id || !Number.isInteger(event?.seq)) return null;
  return {
    id: feedItemId(agent.id, event.at, activity),
    agentId: agent.id,
    agentName: agent.name,
    roomName: agent.projectName || '',
    activity: { ...activity, detail: activity.detail || undefined, at: Number.isFinite(event.at) ? event.at : 0 },
  };
}

/** O que um evento vira na conversa do agente (a janela "Terminal"). `null`: não aparece. */
export function terminalEntry(event) {
  const text = typeof event?.text === 'string' ? event.text.slice(0, 8000) : '';
  const tool = event?.tool;
  switch (event?.kind) {
    case 'message.user':
      return { kind: 'user', text };
    case 'message.agent':
      return { kind: 'assistant', text };
    case 'tool.call':
      return { kind: 'tool', title: tool?.name || 'Ferramenta', input: tool?.summary || '' };
    case 'tool.result':
      return { kind: 'result', text: text || (tool?.ok === false ? 'Falhou.' : 'Concluído.'), error: tool?.ok === false };
    case 'terminal':
      return { kind: 'tool', title: 'Terminal', input: text };
    case 'file.change':
      return { kind: 'tool', title: 'Arquivo alterado', input: fileSummary(event.file) };
    case 'approval.requested':
      return { kind: 'system', text: `Pede a sua aprovação: ${text}. Responda na tela do AIOffice.` };
    case 'approval.resolved':
      return { kind: 'system', text: text || 'Aprovação respondida.' };
    case 'command.receipt':
      return { kind: 'system', text: `${receiptText(event.receipt).replace(/[.\s]+$/, '')}.`, error: RECEIPT_BAD.has(event.receipt?.state) };
    case 'status':
      if (event.status === 'waiting_user') return { kind: 'system', text: text ? `Esperando você: ${text}` : 'Esperando você.' };
      if (event.status === 'done') return { kind: 'system', text: 'Trabalho concluído.' };
      return null;
    case 'error':
      return { kind: 'result', text: text || 'Erro.', error: true };
    default:
      return null;
  }
}

/** Frase para quem acabou de mandar uma instrução, a partir do recibo da central. */
export function receiptOutcome(receipt, agent) {
  const state = receipt?.state;
  if (!state || RECEIPT_BAD.has(state) || state === 'cancelled') {
    return { ok: false, error: receipt?.reason || RECEIPT_WORDS[state] || 'O AIOffice não confirmou a instrução.' };
  }
  const copy = receipt.continuedAs && receipt.continuedAs !== agent?.id;
  return {
    ok: true,
    message: copy
      ? 'Instrução enviada. A resposta chega numa conversa nova deste agente, aberta pelo AIOffice.'
      : `${RECEIPT_WORDS[state]}.`,
    ...(copy ? { continuedAs: receipt.continuedAs } : {}),
  };
}
