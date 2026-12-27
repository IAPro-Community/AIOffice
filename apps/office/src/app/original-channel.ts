/**
 * Canal da sessão original na gaveta local (D16, C07, C08).
 *
 * Consulta GET /api/original, envia mensagens à sessão original por POST /api/messages,
 * acompanha o recibo por GET /api/messages/:id (sem reenviar sozinho) e envia decisões
 * de permissões e perguntas (AskUserQuestion) por POST /api/permissions/:id/decision.
 *
 * Só opera na mesma origem da central (127.0.0.1); quando a central devolve 404/403/503
 * (por exemplo, AIOFFICE_V3_TALK=off ou serviço ausente), os controles ficam ocultos.
 */

export const ORIGINAL_TEXT_MAX = 6000;
export const ORIGINAL_DENY_MAX = 1000;
export const ORIGINAL_OTHER_MAX = 2000;

export type OriginalReceiptState = 'queued' | 'sent' | 'delivered' | 'failed' | 'expired' | 'unknown';

export const ORIGINAL_FINAL_STATES: readonly OriginalReceiptState[] = ['delivered', 'failed', 'expired', 'unknown'];

export const ORIGINAL_RECEIPT_WORDS: Record<OriginalReceiptState, string> = {
  queued: 'Na fila da sessão original (aguardando retirada)',
  sent: 'Retirada pela ponte (aguardando confirmação)',
  delivered: 'Entregue na sessão original (não garante resposta da IA)',
  failed: 'Falhou ao entregar na sessão original',
  expired: 'Expirou sem ser retirada pela sessão original',
  unknown: 'Sem confirmação (confira o terminal original; não foi reenviada)',
};

export interface OriginalQuestion {
  question: string;
  options: string[];
  multiSelect: boolean;
}

export interface OriginalRequest {
  id: string;
  agentId: string;
  tool: string;
  input: string;
  questions?: OriginalQuestion[];
  expiresAt: number;
  actionHash: string;
}

export interface OriginalSnapshot {
  available: boolean;
  agents: string[];
  requests: OriginalRequest[];
}

export interface OriginalReceipt {
  id: string;
  agentId: string;
  state: OriginalReceiptState;
  at: number;
}

export interface OriginalAnswerInput {
  question: number;
  options: number[];
  other?: string;
}

export type OriginalDecisionPayload =
  | { agentId: string; actionHash: string; behavior: 'allow' }
  | { agentId: string; actionHash: string; behavior: 'terminal' }
  | { agentId: string; actionHash: string; behavior: 'deny'; message?: string }
  | { agentId: string; actionHash: string; behavior: 'answer'; answers: OriginalAnswerInput[] };

export interface OriginalQuestionDraft {
  options: number[];
  other: string;
}

export class OriginalFailure extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type OriginalFetch = (input: string, init?: RequestInit) => Promise<Response>;

const VALID_RECEIPT_STATES: ReadonlySet<string> = new Set(['queued', 'sent', 'delivered', 'failed', 'expired', 'unknown']);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function parseQuestion(raw: unknown): OriginalQuestion | null {
  if (!isObject(raw) || typeof raw.question !== 'string' || !raw.question.trim()) return null;
  if (!Array.isArray(raw.options)) return null;
  const options: string[] = [];
  for (const opt of raw.options) {
    if (typeof opt !== 'string' || !opt.trim()) return null;
    options.push(opt);
  }
  return {
    question: raw.question,
    options,
    multiSelect: raw.multiSelect === true,
  };
}

function parseRequest(raw: unknown): OriginalRequest | null {
  if (
    !isObject(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id ||
    typeof raw.agentId !== 'string' ||
    !raw.agentId ||
    typeof raw.tool !== 'string' ||
    !raw.tool ||
    typeof raw.input !== 'string' ||
    typeof raw.expiresAt !== 'number' ||
    !Number.isFinite(raw.expiresAt) ||
    typeof raw.actionHash !== 'string' ||
    !raw.actionHash
  ) {
    return null;
  }
  let questions: OriginalQuestion[] | undefined;
  if (raw.questions !== undefined) {
    if (!Array.isArray(raw.questions)) return null;
    const parsed: OriginalQuestion[] = [];
    for (const q of raw.questions) {
      const item = parseQuestion(q);
      if (!item) return null;
      parsed.push(item);
    }
    if (parsed.length) questions = parsed;
  }
  return {
    id: raw.id,
    agentId: raw.agentId,
    tool: raw.tool,
    input: raw.input,
    ...(questions ? { questions } : {}),
    expiresAt: raw.expiresAt,
    actionHash: raw.actionHash,
  };
}

export function parseOriginalResponse(raw: unknown): { agents: string[]; requests: OriginalRequest[] } | null {
  if (!isObject(raw) || !Array.isArray(raw.agents) || !Array.isArray(raw.requests)) return null;
  const agents = raw.agents.filter((a): a is string => typeof a === 'string' && a.length > 0);
  const requests: OriginalRequest[] = [];
  for (const item of raw.requests) {
    const parsed = parseRequest(item);
    if (parsed) requests.push(parsed);
  }
  return { agents, requests };
}

export function parseOriginalReceipt(raw: unknown): OriginalReceipt | null {
  if (
    !isObject(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id ||
    typeof raw.agentId !== 'string' ||
    !raw.agentId ||
    typeof raw.state !== 'string' ||
    !VALID_RECEIPT_STATES.has(raw.state) ||
    typeof raw.at !== 'number' ||
    !Number.isFinite(raw.at)
  ) {
    return null;
  }
  return {
    id: raw.id,
    agentId: raw.agentId,
    state: raw.state as OriginalReceiptState,
    at: raw.at,
  };
}

/** Formata o JSON integral da entrada para leitura segura como texto puro, sem ocultar campos. */
export function formatOriginalInput(rawInput: string): string {
  try {
    const parsed = JSON.parse(rawInput);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return rawInput;
  }
}

/** Prazo restante para decidir antes de o controle voltar ao terminal original. */
export function originalDeadline(expiresAt: number, now = Date.now()): string {
  const sec = Math.ceil((expiresAt - now) / 1000);
  if (sec <= 0) return 'O prazo acabou: o controle voltou ao terminal original.';
  if (sec < 60) return `Sem decisão em ${sec} s, vale o terminal original.`;
  const min = Math.ceil(sec / 60);
  return `Sem decisão em ${min === 1 ? '1 minuto' : `${min} minutos`}, vale o terminal original.`;
}

/**
 * Valida e normaliza as respostas para `AskUserQuestion` conforme o contrato da central:
 * índices começam em zero, sem repetição, `other` até 2000 caracteres conta como escolha,
 * exige ao menos 1 escolha por pergunta e exatamente 1 quando `multiSelect` é falso.
 */
export function buildOriginalAnswers(
  questions: readonly OriginalQuestion[],
  drafts: readonly OriginalQuestionDraft[],
): { ok: true; answers: OriginalAnswerInput[] } | { ok: false; error: string } {
  if (!questions.length || drafts.length !== questions.length) {
    return { ok: false, error: 'Responda todas as perguntas antes de enviar.' };
  }
  const answers: OriginalAnswerInput[] = [];
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const draft = drafts[i];
    const uniqueOpts = [...new Set(draft.options)]
      .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < q.options.length)
      .sort((a, b) => a - b);
    const otherRaw = draft.other ?? '';
    const otherTrim = otherRaw.trim();
    if (otherRaw.length > ORIGINAL_OTHER_MAX) {
      return { ok: false, error: `A resposta livre da pergunta ${i + 1} excede ${ORIGINAL_OTHER_MAX} caracteres.` };
    }
    const count = uniqueOpts.length + (otherTrim ? 1 : 0);
    if (count === 0) {
      return { ok: false, error: `Escolha uma resposta para a pergunta ${i + 1}.` };
    }
    if (!q.multiSelect && count > 1) {
      return { ok: false, error: `A pergunta ${i + 1} aceita apenas uma escolha.` };
    }
    answers.push({
      question: i,
      options: uniqueOpts,
      ...(otherTrim ? { other: otherTrim } : {}),
    });
  }
  return { ok: true, answers };
}

export function isOriginalMessageIdValid(id: string): boolean {
  return /^[\w-]{8,96}$/.test(id);
}

export interface OriginalChannel {
  snapshot(): OriginalSnapshot;
  canSendTo(agentId: string): boolean;
  requestsFor(agentId: string): OriginalRequest[];
  subscribe(listener: () => void): () => void;
  refresh(): Promise<OriginalSnapshot>;
  sendMessage(id: string, agentId: string, text: string): Promise<OriginalReceipt>;
  getReceipt(id: string): Promise<OriginalReceipt>;
  decide(requestId: string, payload: OriginalDecisionPayload): Promise<void>;
  dispose(): void;
}

export interface CreateOriginalChannelOptions {
  enabled: boolean;
  isReplaying?: () => boolean;
  fetchImpl?: OriginalFetch;
  pollIntervalMs?: number;
  now?: () => number;
}

const DEFAULT_POLL_MS = 2000;

async function readJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function serverErrorText(payload: unknown, fallback: string): string {
  if (isObject(payload) && typeof payload.error === 'string' && payload.error.trim()) {
    return payload.error.trim();
  }
  return fallback;
}

export function createOriginalChannel(options: CreateOriginalChannelOptions): OriginalChannel {
  const fetchFn: OriginalFetch | null =
    options.fetchImpl ?? (typeof globalThis.fetch === 'function' ? (input, init) => globalThis.fetch(input, init) : null);
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_MS;
  const clock = options.now ?? Date.now;

  let available = false;
  let disabledByServer = !options.enabled || !fetchFn;
  let agents: string[] = [];
  let requests: OriginalRequest[] = [];
  let busy = false;
  let disposed = false;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    if (disposed) return;
    for (const fn of listeners) fn();
  };

  const currentSnapshot = (): OriginalSnapshot => {
    if (disabledByServer || options.isReplaying?.()) {
      return { available: false, agents: [], requests: [] };
    }
    const now = clock();
    return {
      available,
      agents: [...agents],
      requests: requests.filter((r) => r.expiresAt > now),
    };
  };

  async function refresh(): Promise<OriginalSnapshot> {
    if (disposed || disabledByServer || !fetchFn || options.isReplaying?.()) {
      return currentSnapshot();
    }
    if (busy) return currentSnapshot();
    busy = true;
    try {
      const res = await fetchFn('/api/original', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (res.status === 404 || res.status === 403 || res.status === 503) {
        disabledByServer = true;
        available = false;
        agents = [];
        requests = [];
        emit();
        return currentSnapshot();
      }
      if (!res.ok) return currentSnapshot();
      const parsed = parseOriginalResponse(await readJsonSafe(res));
      if (!parsed) return currentSnapshot();
      const prevKey = JSON.stringify([available, agents, requests]);
      available = true;
      agents = parsed.agents;
      requests = parsed.requests;
      const nextKey = JSON.stringify([available, agents, requests]);
      if (prevKey !== nextKey) emit();
    } catch {
      // Falha passageira de rede: preserva o último estado conhecido até a próxima consulta.
    } finally {
      busy = false;
    }
    return currentSnapshot();
  }

  async function sendMessage(id: string, agentId: string, text: string): Promise<OriginalReceipt> {
    if (disabledByServer || !fetchFn) {
      throw new OriginalFailure(503, 'O canal da sessão original não está disponível nesta central.');
    }
    if (!isOriginalMessageIdValid(id)) {
      throw new OriginalFailure(400, 'Identificador de mensagem inválido.');
    }
    const clean = text.trim();
    if (!clean) throw new OriginalFailure(400, 'Escreva uma mensagem antes de enviar.');
    if (clean.length > ORIGINAL_TEXT_MAX) {
      throw new OriginalFailure(400, `A sessão original aceita até ${ORIGINAL_TEXT_MAX} caracteres por mensagem.`);
    }
    let res: Response;
    try {
      res = await fetchFn('/api/messages', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, agentId, text: clean }),
      });
    } catch {
      throw new OriginalFailure(0, 'A central não respondeu. Nada foi enviado à cópia; confira o terminal original antes de tentar de novo.');
    }
    const payload = await readJsonSafe(res);
    if (!res.ok) {
      if (res.status === 409) {
        void refresh();
        throw new OriginalFailure(409, serverErrorText(payload, 'A ponte da sessão original não está disponível agora. Nada foi enviado à cópia.'));
      }
      if (res.status === 429) {
        throw new OriginalFailure(429, serverErrorText(payload, 'Fila cheia: aguarde a confirmação das mensagens anteriores.'));
      }
      throw new OriginalFailure(res.status, serverErrorText(payload, `A central respondeu ${res.status}.`));
    }
    const parsed = parseOriginalReceipt(payload);
    if (!parsed) throw new OriginalFailure(502, 'A central devolveu um recibo em formato inesperado.');
    return parsed;
  }

  async function getReceipt(id: string): Promise<OriginalReceipt> {
    if (disabledByServer || !fetchFn) {
      throw new OriginalFailure(503, 'O canal da sessão original não está disponível nesta central.');
    }
    let res: Response;
    try {
      res = await fetchFn(`/api/messages/${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
    } catch {
      throw new OriginalFailure(0, 'A central não respondeu ao consultar o recibo.');
    }
    const payload = await readJsonSafe(res);
    if (!res.ok) {
      throw new OriginalFailure(res.status, serverErrorText(payload, res.status === 404 ? 'Recibo não encontrado na central.' : `A central respondeu ${res.status}.`));
    }
    const parsed = parseOriginalReceipt(payload);
    if (!parsed) throw new OriginalFailure(502, 'A central devolveu um recibo em formato inesperado.');
    return parsed;
  }

  async function decide(requestId: string, payload: OriginalDecisionPayload): Promise<void> {
    if (disabledByServer || !fetchFn) {
      throw new OriginalFailure(503, 'O canal da sessão original não está disponível nesta central.');
    }
    let res: Response;
    try {
      res = await fetchFn(`/api/permissions/${encodeURIComponent(requestId)}/decision`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new OriginalFailure(0, 'A central não respondeu. Nada foi aprovado.');
    }
    const data = await readJsonSafe(res);
    if (!res.ok) {
      if (res.status === 409) {
        await refresh();
        throw new OriginalFailure(409, serverErrorText(data, 'Este pedido mudou, já foi decidido ou venceu. Lista atualizada.'));
      }
      throw new OriginalFailure(res.status, serverErrorText(data, `A central recusou a decisão (${res.status}).`));
    }
    requests = requests.filter((r) => r.id !== requestId);
    emit();
    void refresh();
  }

  let timer: ReturnType<typeof setInterval> | null = null;
  const onVisible = (): void => {
    if (typeof document !== 'undefined' && !document.hidden) void refresh();
  };

  if (!disabledByServer && pollIntervalMs > 0) {
    void refresh();
    timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void refresh();
    }, pollIntervalMs);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible);
    }
  }

  return {
    snapshot: currentSnapshot,
    canSendTo(agentId) {
      const snap = currentSnapshot();
      return snap.available && snap.agents.includes(agentId);
    },
    requestsFor(agentId) {
      const snap = currentSnapshot();
      return snap.available ? snap.requests.filter((r) => r.agentId === agentId) : [];
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh,
    sendMessage,
    getReceipt,
    decide,
    dispose() {
      disposed = true;
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible);
      }
      listeners.clear();
    },
  };
}
