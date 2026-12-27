/**
 * Acesso pelo celular, lado do computador: leitura segura das respostas da central e as palavras da tela.
 * Sem DOM e sem rede, para dar para testar.
 */
import type { AgentApproval } from '@aioffice3/protocol';

export type RemoteState = 'off' | 'starting' | 'on' | 'error';
export type RemoteLevel = 'view' | 'chat' | 'command';
export const REMOTE_LEVELS: readonly RemoteLevel[] = ['view', 'chat', 'command'];

export interface RemoteStatus {
  available: boolean;
  state: RemoteState;
  /** Endereço temporário na internet, só enquanto está aberto. */
  url?: string;
  reason?: string;
}

export interface RemoteDevice {
  id: string;
  level: RemoteLevel;
  created: number;
  /** Verdadeiro quando o convite liberou leitura do histórico (sessões encerradas, só leitura). */
  history?: boolean;
}

/** Decisão que um aparelho pediu e que só vale depois de confirmada neste computador. */
export interface RemotePending {
  id: string;
  device: string;
  agentId: string;
  decision: 'approve' | 'deny';
  actionHash: string;
  expiresAt: number;
  /** A ação parada no agente agora. Sem ela (ou com outro `actionHash`), o pedido já não vale. */
  approval?: AgentApproval;
}

export interface RemoteInvite {
  code: string;
  expiresAt: number;
  level: RemoteLevel;
  /** Verdadeiro quando este convite libera leitura do histórico no aparelho. */
  history?: boolean;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isLevel = (value: unknown): value is RemoteLevel => value === 'view' || value === 'chat' || value === 'command';
const isState = (value: unknown): value is RemoteState => value === 'off' || value === 'starting' || value === 'on' || value === 'error';

/** Só aceita o endereço que a central promete: https em trycloudflare.com, sem caminho nem porta. */
export function safeTunnelUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 120) return undefined;
  return /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com$/.test(value) ? value : undefined;
}

export function parseStatus(raw: unknown): RemoteStatus {
  if (!isObject(raw) || !isState(raw.state)) return { available: false, state: 'off', reason: 'A central respondeu de um jeito que esta tela não entende.' };
  const url = safeTunnelUrl(raw.url);
  // "Aberto" sem endereço válido não serve para nada: trata como erro, sem mostrar QR.
  if (raw.state === 'on' && !url) return { available: raw.available === true, state: 'error', reason: 'A central abriu um endereço que esta tela não reconhece.' };
  return {
    available: raw.available === true,
    state: raw.state,
    ...(url && raw.state === 'on' ? { url } : {}),
    ...(typeof raw.reason === 'string' && raw.reason ? { reason: raw.reason.slice(0, 200) } : {}),
  };
}

function parseApproval(raw: unknown): AgentApproval | undefined {
  if (!isObject(raw) || typeof raw.requestId !== 'string' || typeof raw.actionHash !== 'string' || typeof raw.text !== 'string') return undefined;
  const kind = raw.kind === 'command' || raw.kind === 'file' ? raw.kind : 'other';
  return {
    requestId: raw.requestId, actionHash: raw.actionHash, kind, text: raw.text,
    at: typeof raw.at === 'number' ? raw.at : 0,
    ...(typeof raw.note === 'string' ? { note: raw.note } : {}),
    ...(typeof raw.preview === 'string' ? { preview: raw.preview } : {}),
    ...(typeof raw.expiresAt === 'number' ? { expiresAt: raw.expiresAt } : {}),
    ...(raw.redacted === true ? { redacted: true } : {}),
    ...(raw.clipped === true ? { clipped: true } : {}),
  };
}

export function parseDevices(raw: unknown): { devices: RemoteDevice[]; pending: RemotePending[] } {
  const devices: RemoteDevice[] = [];
  const pending: RemotePending[] = [];
  if (!isObject(raw)) return { devices, pending };
  for (const item of Array.isArray(raw.devices) ? raw.devices : []) {
    if (isObject(item) && typeof item.id === 'string' && isLevel(item.level) && typeof item.created === 'number') {
      devices.push({ id: item.id, level: item.level, created: item.created, ...(item.history === true ? { history: true } : {}) });
    }
  }
  for (const item of Array.isArray(raw.pending) ? raw.pending : []) {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.device !== 'string' || typeof item.expiresAt !== 'number' || !isObject(item.command)) continue;
    const { agentId, bind } = item.command;
    if (typeof agentId !== 'string' || !isObject(bind) || typeof bind.actionHash !== 'string' || (bind.decision !== 'approve' && bind.decision !== 'deny')) continue;
    const approval = parseApproval(item.approval);
    pending.push({ id: item.id, device: item.device, agentId, decision: bind.decision, actionHash: bind.actionHash, expiresAt: item.expiresAt, ...(approval ? { approval } : {}) });
  }
  return { devices, pending };
}

export function parseInvite(raw: unknown, level: RemoteLevel, history = false): RemoteInvite | null {
  if (!isObject(raw) || typeof raw.code !== 'string' || !/^\d{8}$/.test(raw.code) || typeof raw.expiresAt !== 'number') return null;
  return { code: raw.code, expiresAt: raw.expiresAt, level, ...(history ? { history: true } : {}) };
}

/** O pedido ainda vale: a ação parada no agente é exatamente a que o aparelho viu. */
export const pendingValid = (item: RemotePending, now: number): boolean => now < item.expiresAt && item.approval?.actionHash === item.actionHash;

/** "1234 5678": mais fácil de ler e digitar. */
export const spacedCode = (code: string): string => `${code.slice(0, 4)} ${code.slice(4)}`;

export function secondsLeft(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

export function countdown(expiresAt: number, now: number): string {
  const s = secondsLeft(expiresAt, now);
  return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

export interface LevelWords {
  title: string;
  detail: string;
}

export const LEVEL_WORDS: Record<RemoteLevel, LevelWords> = {
  view: { title: 'Só ver', detail: 'Vê os agentes e o que cada um está fazendo. Não envia nada.' },
  chat: { title: 'Ver e conversar', detail: 'Também manda instruções de conversa. O agente lê os arquivos do projeto, mas não altera nada.' },
  command: { title: 'Ver, conversar e aprovar', detail: 'Também responde pedidos de aprovação. Cada resposta só vale depois de confirmada neste computador.' },
};

/** Nome curto e estável para um aparelho: a ordem de chegada, não o código interno. */
export function deviceNames(devices: readonly RemoteDevice[]): Map<string, string> {
  const names = new Map<string, string>();
  [...devices].sort((a, b) => a.created - b.created || a.id.localeCompare(b.id)).forEach((device, index) => names.set(device.id, `Aparelho ${index + 1}`));
  return names;
}

/** O motivo da central, em palavras de quem não é técnico. */
export function reasonWords(reason: string | undefined, inDesktop: boolean): { title: string; detail: string } {
  switch (reason) {
    case 'Entrada de aparelhos desligada.':
      return { title: 'O acesso pelo celular vem desligado', detail: inDesktop
        ? 'Ligar só prepara a entrada neste computador. Nenhum endereço é aberto na internet até você pedir.'
        : 'Para ligar, abra a central com AIOFFICE_V3_REMOTE_PORT=auto. Nenhum endereço é aberto na internet até você pedir.' };
    case 'cloudflared não encontrado.':
      return { title: 'Falta o cloudflared neste computador', detail: 'O endereço para o celular é aberto pelo cloudflared, um programa gratuito da Cloudflare. Instale o cloudflared e abra o AiOffice de novo.' };
    case 'Página do celular não instalada.':
      return { title: 'A página do celular não veio nesta instalação', detail: 'Reinstalar o AiOffice costuma resolver. Em modo de desenvolvimento, rode npm run build.' };
    case 'Use a tela local da central.':
      return { title: 'Abra a tela da própria central', detail: 'Por segurança, o acesso pelo celular só é controlado pela tela que a central serve (ou pelo aplicativo), não pela tela de desenvolvimento.' };
    default:
      return { title: 'O acesso pelo celular não está disponível', detail: reason ?? 'A central não respondeu.' };
  }
}
