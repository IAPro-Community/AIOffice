/**
 * Página do celular: leitura segura do que a central manda e as frases da tela. Sem DOM e sem rede.
 * Tudo o que vem de um agente é texto para mostrar, nunca instrução para a página.
 */
import type { AgentApproval, AgentStatus, ReceiptState, TimelineEvent, TimelineKind } from '@aioffice3/protocol';
import { RECEIPT_WORDS, STATUS_ORDER, STATUS_WORDS } from '../agents/words.ts';

export type Level = 'view' | 'chat' | 'command';

export interface Session {
  token: string;
  level: Level;
  /** Verdadeiro quando o convite autorizou leitura do histórico encerrado (só leitura). */
  history?: boolean;
}

export interface MobileHistorySession {
  id: string;
  title: string;
  name: string;
  provider: string;
  account: string;
  day: string;
  updatedAt: number;
  projectName?: string;
  liveId?: string;
}

export interface MobileHistoryList {
  sessions: MobileHistorySession[];
  total: number;
  next: number;
  more: boolean;
}

export interface MobileHistoryTranscript {
  id: string;
  revision: string;
  lines: Line[];
  next: number;
  more: boolean;
}

export interface MobileAgent {
  id: string;
  name: string;
  provider: string;
  status: AgentStatus;
  activity?: string;
  lastSeq: number;
  approval?: AgentApproval;
  canSend: boolean;
  canDecide: boolean;
}

export interface Line {
  seq: number;
  at: number;
  kind: TimelineKind;
  who: string;
  text: string;
  /** Texto de terminal ou resultado: mostrar com letra de largura fixa. */
  mono: boolean;
  mine: boolean;
}

export const SESSION_KEY = 'aioffice3.mobile.session.v1';
export const TEXT_MAX = 8000;
export const KEEP_LINES = 200;
export const FIRST_LOOK_BACK = 60;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isLevel = (value: unknown): value is Level => value === 'view' || value === 'chat' || value === 'command';
const STATUSES: readonly string[] = Object.keys(STATUS_WORDS);
const KINDS: readonly string[] = ['message.user', 'message.agent', 'tool.call', 'tool.result', 'file.change', 'terminal', 'approval.requested', 'approval.resolved', 'command.receipt', 'status', 'error'];

export const LEVEL_WORDS: Record<Level, string> = { view: 'Só ver', chat: 'Ver e conversar', command: 'Ver, conversar e aprovar' };

/** O que a pessoa digitou vira só os 8 dígitos (aceita espaço e traço no meio). */
export const cleanCode = (input: string): string => input.replace(/\D/g, '').slice(0, 8);

export function parseSession(raw: unknown): Session | null {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isObject(value) || typeof value.token !== 'string' || !/^[\w-]{43}$/.test(value.token) || !isLevel(value.level)) return null;
  return { token: value.token, level: value.level, ...(value.history === true ? { history: true } : {}) };
}

function parseApproval(raw: unknown): AgentApproval | undefined {
  if (!isObject(raw) || typeof raw.requestId !== 'string' || typeof raw.actionHash !== 'string' || typeof raw.text !== 'string') return undefined;
  return {
    requestId: raw.requestId, actionHash: raw.actionHash, text: raw.text,
    kind: raw.kind === 'command' || raw.kind === 'file' ? raw.kind : 'other',
    at: typeof raw.at === 'number' ? raw.at : 0,
    ...(typeof raw.note === 'string' ? { note: raw.note } : {}),
    ...(typeof raw.preview === 'string' ? { preview: raw.preview } : {}),
    ...(typeof raw.expiresAt === 'number' ? { expiresAt: raw.expiresAt } : {}),
  };
}

export function parseAgents(raw: unknown): MobileAgent[] {
  if (!isObject(raw) || !Array.isArray(raw.agents)) return [];
  const out: MobileAgent[] = [];
  for (const item of raw.agents) {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string' || typeof item.status !== 'string' || !STATUSES.includes(item.status)) continue;
    const caps = Array.isArray(item.capabilities) ? item.capabilities : [];
    const approval = parseApproval(item.approval);
    out.push({
      id: item.id, name: item.name, status: item.status as AgentStatus,
      provider: typeof item.provider === 'string' ? item.provider : '',
      lastSeq: typeof item.lastSeq === 'number' ? item.lastSeq : 0,
      ...(typeof item.activity === 'string' && item.activity ? { activity: item.activity } : {}),
      ...(approval ? { approval } : {}),
      canSend: caps.includes('send_when_idle'),
      canDecide: caps.includes('decide') && !!approval,
    });
  }
  // Quem precisa de você primeiro; os desligados ficam de fora.
  return out.filter((agent) => agent.status !== 'offline')
    .sort((a, b) => Number(!!b.approval) - Number(!!a.approval) || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, 'pt-BR'));
}

/** Na primeira leitura de um agente, começa perto do fim: no celular interessa o que acabou de acontecer. */
export const firstAfter = (lastSeq: number): number => Math.max(0, lastSeq - FIRST_LOOK_BACK);

export function eventLine(raw: unknown, agentName: string): Line | null {
  if (!isObject(raw) || typeof raw.seq !== 'number' || typeof raw.at !== 'number' || typeof raw.kind !== 'string' || !KINDS.includes(raw.kind)) return null;
  const ev = raw as unknown as TimelineEvent;
  const said = typeof ev.text === 'string' ? ev.text : '';
  const tool = isObject(ev.tool) ? ev.tool : undefined;
  const toolName = typeof tool?.name === 'string' ? tool.name : '';
  const summary = typeof tool?.summary === 'string' ? tool.summary : '';
  let who: string, text = said, mono = false;
  switch (ev.kind) {
    case 'message.user': who = 'Você pediu'; break;
    case 'message.agent': who = `${agentName} disse`; break;
    case 'tool.call': who = `Usou: ${toolName || 'ferramenta'}`; text = summary || said; break;
    case 'tool.result':
      who = `Resultado${toolName ? ` de ${toolName}` : ''}${tool?.ok === false ? ': deu erro' : tool?.ok === true ? ': deu certo' : ''}`;
      text = summary || said;
      mono = true;
      break;
    case 'file.change': {
      const file = isObject(ev.file) ? ev.file : undefined;
      who = 'Alterou arquivo';
      text = typeof file?.path === 'string' ? file.path : said;
      if (file && (typeof file.added === 'number' || typeof file.removed === 'number')) text += ` (+${file.added ?? 0} −${file.removed ?? 0})`;
      mono = true;
      break;
    }
    case 'terminal': who = 'Terminal'; mono = true; break;
    case 'approval.requested': who = 'Pediu aprovação'; break;
    case 'approval.resolved': who = 'Aprovação resolvida'; break;
    case 'command.receipt': {
      const receipt = isObject(ev.receipt) ? ev.receipt : undefined;
      const state = typeof receipt?.state === 'string' ? RECEIPT_WORDS[receipt.state as ReceiptState] ?? receipt.state : '';
      who = 'Instrução enviada';
      text = [state, typeof receipt?.reason === 'string' ? receipt.reason : said].filter(Boolean).join('. ');
      break;
    }
    case 'status': who = `Estado: ${typeof ev.status === 'string' ? STATUS_WORDS[ev.status] ?? ev.status : said}`; text = ''; break;
    default: who = 'Erro';
  }
  if (text.length > TEXT_MAX) text = `${text.slice(0, TEXT_MAX)}…`;
  return { seq: ev.seq, at: ev.at, kind: ev.kind, who, text, mono, mine: ev.kind === 'message.user' };
}

export interface Feed {
  next: number;
  lines: Line[];
}

/** Junta uma página nova da linha do tempo. `reset`: a central recomeçou, o que havia não vale mais. */
export function addPage(feed: Feed, raw: unknown, agentName: string): { feed: Feed; more: boolean; grew: boolean } {
  if (!isObject(raw) || !Array.isArray(raw.events) || typeof raw.next !== 'number') return { feed, more: false, grew: false };
  const lines = raw.reset === true ? [] : [...feed.lines];
  const last = lines.at(-1)?.seq ?? -1;
  let grew = raw.reset === true;
  for (const item of raw.events) {
    const line = eventLine(item, agentName);
    if (line && line.seq > (lines.at(-1)?.seq ?? last)) {
      lines.push(line);
      grew = true;
    }
  }
  return { feed: { next: raw.next, lines: lines.slice(-KEEP_LINES) }, more: raw.more === true, grew };
}

export interface ReceiptView {
  state: ReceiptState;
  words: string;
  final: boolean;
  ok: boolean;
}

const FINAL: readonly string[] = ['applied', 'unconfirmed', 'failed', 'expired', 'cancelled', 'rejected'];

export function parseReceipt(raw: unknown): ReceiptView | null {
  if (!isObject(raw) || typeof raw.state !== 'string' || !(raw.state in RECEIPT_WORDS)) return null;
  const state = raw.state as ReceiptState;
  const reason = typeof raw.reason === 'string' && raw.reason ? `: ${raw.reason}` : '';
  return { state, words: `${RECEIPT_WORDS[state]}${reason}`, final: FINAL.includes(state), ok: state !== 'failed' && state !== 'expired' && state !== 'rejected' && state !== 'cancelled' };
}

/** A decisão foi aceita, mas só vale depois de confirmada no computador. */
export function parseDecision(raw: unknown): { expiresAt: number } | null {
  return isObject(raw) && raw.pendingLocalConfirmation === true && typeof raw.expiresAt === 'number' ? { expiresAt: raw.expiresAt } : null;
}

export const secondsLeft = (expiresAt: number, now: number): number => Math.max(0, Math.ceil((expiresAt - now) / 1000));

/** Lê a resposta paginada de `GET /api/history` no celular (somente leitura). */
export function parseHistoryList(raw: unknown): MobileHistoryList | null {
  if (!isObject(raw) || !Array.isArray(raw.sessions)) return null;
  const sessions: MobileHistorySession[] = [];
  for (const item of raw.sessions) {
    if (
      !isObject(item) ||
      typeof item.id !== 'string' || !/^[a-f0-9]{32}$/.test(item.id) ||
      typeof item.name !== 'string' ||
      typeof item.provider !== 'string' ||
      typeof item.day !== 'string' ||
      typeof item.updatedAt !== 'number'
    ) continue;
    sessions.push({
      id: item.id,
      title: typeof item.title === 'string' && item.title.trim() ? item.title : item.name,
      name: item.name,
      provider: item.provider,
      account: typeof item.account === 'string' ? item.account : '',
      day: item.day,
      updatedAt: item.updatedAt,
      ...(typeof item.projectName === 'string' && item.projectName ? { projectName: item.projectName } : {}),
      ...(typeof item.liveId === 'string' && item.liveId ? { liveId: item.liveId } : {}),
    });
  }
  const total = typeof raw.total === 'number' && Number.isFinite(raw.total) ? raw.total : sessions.length;
  const next = typeof raw.next === 'number' && Number.isFinite(raw.next) ? raw.next : sessions.length;
  return { sessions, total, next, more: raw.more === true };
}

/** Lê uma página de `GET /api/history/:id` e converte os eventos para exibição somente leitura. */
export function parseHistoryTranscript(raw: unknown, agentName: string): MobileHistoryTranscript | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.revision !== 'string' || !Array.isArray(raw.events) || typeof raw.next !== 'number') {
    return null;
  }
  const lines: Line[] = [];
  for (const item of raw.events) {
    const line = eventLine(item, agentName);
    if (line) lines.push(line);
  }
  return {
    id: raw.id,
    revision: raw.revision,
    lines,
    next: raw.next,
    more: raw.more === true,
  };
}
