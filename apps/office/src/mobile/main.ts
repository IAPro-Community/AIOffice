/**
 * Página do celular. Só conversa com a porta de aparelhos da central, que aceita uma lista fechada
 * de operações: parear com o código, ver os agentes, ler a conversa, mandar instrução de conversa e
 * pedir uma decisão (que só vale depois de confirmada no computador).
 * A regra de segurança da central não aceita script nem estilo embutido: tudo aqui é montado por código.
 */
import { approvalDeadline, approvalTitle, clock, providerName, STATUS_WORDS } from '../agents/words.ts';
import {
  LEVEL_WORDS, SESSION_KEY, addPage, cleanCode, firstAfter, parseAgents, parseDecision, parseHistoryList, parseHistoryTranscript, parseReceipt, parseSession, secondsLeft,
  type Feed, type Line, type MobileAgent, type MobileHistorySession, type ReceiptView, type Session,
} from './model.ts';

type Attr = string | number | boolean | undefined | ((event: Event) => void);
type Child = Node | string | null | undefined | false;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, Attr> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = String(value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

/** Troca o conteúdo de uma caixa, pulando os pedaços vazios. */
function fill(node: HTMLElement, ...children: Child[]): void {
  node.replaceChildren(...children.filter((child): child is Node | string => !!child));
}

class Failure extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const AGENTS_MS = 5000;
const FEED_MS = 3000;
const RECEIPT_MS = 2000;
const LOST = 'Este aparelho perdeu o acesso. Peça um código novo no computador.';
const OFFLINE = 'Sem ligação com o computador. Se o endereço foi fechado lá, peça o endereço novo.';

const root = document.getElementById('app') as HTMLElement;
let session: Session | null = null;
let agents: MobileAgent[] = [];
let loaded = false;
let openId: string | null = null;
let listTab: 'live' | 'history' = 'live';
let historyItems: MobileHistorySession[] = [];
let historyTotal = 0;
let historyNext = 0;
let historyMore = false;
let historyQuery = '';
let historyLoading = false;
let historyLoaded = false;
let historyNote = '';
let openHistory: MobileHistorySession | null = null;
let histLines: Line[] = [];
let histRevision = '';
let histNext = 0;
let histMore = false;
let histLoading = false;
let histError = '';
let histRun = 0;
let feed: Feed = { next: 0, lines: [] };
let feedReady = false;
let banner = '';
let pairNote = '';
let pairBusy = false;
let draft = '';
let sending = false;
let sent: { id: string; text: string; view: ReceiptView | null; note?: string } | null = null;
let decision: { requestId: string; verb: string; expiresAt: number } | null = null;
let deciding = false;
let decideNote = '';
let agentsTimer = 0, feedTimer = 0, receiptTimer = 0, tickTimer = 0;
let feedRun = 0;

function readSession(): Session | null {
  try {
    return parseSession(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

function saveSession(next: Session | null): void {
  session = next;
  try {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Navegação privada sem armazenamento: a sessão vale só enquanto a página estiver aberta.
  }
}

async function call(path: string, body?: Record<string, unknown>): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (body) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!res.ok) throw new Failure(res.status, data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string' ? (data as { error: string }).error : `O computador respondeu ${res.status}.`);
    return data;
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure(0, OFFLINE);
  } finally {
    clearTimeout(timer);
  }
}

function stopAll(): void {
  clearTimeout(agentsTimer);
  clearTimeout(feedTimer);
  clearTimeout(receiptTimer);
  feedRun++;
}

function leave(message: string): void {
  stopAll();
  saveSession(null);
  agents = [];
  loaded = false;
  openId = null;
  listTab = 'live';
  historyItems = [];
  historyTotal = 0;
  historyNext = 0;
  historyMore = false;
  historyQuery = '';
  historyLoading = false;
  historyLoaded = false;
  historyNote = '';
  openHistory = null;
  histLines = [];
  histRevision = '';
  histNext = 0;
  histMore = false;
  histLoading = false;
  histError = '';
  histRun++;
  sent = null;
  decision = null;
  draft = '';
  pairNote = message;
  render();
}

// ---- leitura periódica ----

async function loadAgents(): Promise<void> {
  if (!session) return;
  try {
    agents = parseAgents(await call('/api/agents'));
    loaded = true;
    banner = '';
    if (decision && !agents.find((agent) => agent.id === openId)?.approval) decision = null;
  } catch (error) {
    // Recusa na lista de agentes só acontece com o aparelho removido no computador.
    if (error instanceof Failure && error.status === 403) return leave(LOST);
    banner = error instanceof Failure ? error.message : OFFLINE;
  }
  render();
}

function loopAgents(): void {
  clearTimeout(agentsTimer);
  agentsTimer = window.setTimeout(() => {
    if (document.hidden) return loopAgents();
    void loadAgents().finally(() => session && loopAgents());
  }, AGENTS_MS);
}

async function loadFeed(run: number): Promise<void> {
  const id = openId, agent = agents.find((item) => item.id === id);
  if (!session || !id || !agent) return;
  try {
    for (let page = 0; page < 5; page++) {
      const after = feedReady ? feed.next : firstAfter(agent.lastSeq);
      const step = addPage(feed, await call(`/api/agents/${encodeURIComponent(id)}/timeline?after=${after}`), agent.name);
      if (run !== feedRun) return;
      feed = step.feed;
      feedReady = true;
      if (step.grew) renderFeed(true);
      if (!step.more) break;
    }
  } catch (error) {
    if (run !== feedRun) return;
    if (error instanceof Failure && error.status !== 403) banner = error.message;
  }
  renderFeed(false);
}

function loopFeed(): void {
  clearTimeout(feedTimer);
  const run = feedRun;
  feedTimer = window.setTimeout(() => {
    if (run !== feedRun) return;
    if (document.hidden) return loopFeed();
    void loadFeed(run).finally(() => run === feedRun && loopFeed());
  }, FEED_MS);
}

function openAgent(id: string | null): void {
  clearTimeout(feedTimer);
  clearTimeout(receiptTimer);
  feedRun++;
  openHistory = null;
  openId = id;
  feed = { next: 0, lines: [] };
  feedReady = false;
  sent = null;
  decision = null;
  decideNote = '';
  draft = '';
  render();
  if (id) {
    const run = feedRun;
    void loadFeed(run).finally(() => run === feedRun && loopFeed());
  }
  scrollTo(0, 0);
}

// ---- histórico encerrado (somente leitura, quando o pareamento devolve history: true) ----

function dropHistoryAccess(message: string): void {
  if (session?.history) {
    saveSession({ token: session.token, level: session.level });
  }
  listTab = 'live';
  openHistory = null;
  historyItems = [];
  historyLoaded = false;
  banner = message;
  render();
}

async function loadHistory(append = false): Promise<void> {
  if (!session?.history || historyLoading) return;
  historyLoading = true;
  historyNote = '';
  render();
  try {
    const offset = append ? historyNext : 0;
    const sp = new URLSearchParams({ offset: String(offset), limit: '30' });
    if (historyQuery.trim()) sp.set('q', historyQuery.trim());
    const parsed = parseHistoryList(await call(`/api/history?${sp.toString()}`));
    if (!parsed) throw new Failure(502, 'O computador respondeu o histórico em um formato inesperado.');
    historyItems = append ? [...historyItems, ...parsed.sessions] : parsed.sessions;
    historyTotal = parsed.total;
    historyNext = parsed.next;
    historyMore = parsed.more;
    historyLoaded = true;
  } catch (error) {
    if (error instanceof Failure && error.status === 403) {
      historyLoading = false;
      dropHistoryAccess('A leitura do histórico expirou ou foi revogada. Peça um novo convite com histórico no computador.');
      return;
    }
    historyNote = error instanceof Failure ? error.message : OFFLINE;
  }
  historyLoading = false;
  render();
}

async function loadHistoryDetail(sessionCard: MobileHistorySession, append = false, run = histRun): Promise<void> {
  if (!session?.history || histLoading) return;
  histLoading = true;
  histError = '';
  render();
  try {
    const sp = new URLSearchParams({ after: String(append ? histNext : 0), limit: '100' });
    if (append && histRevision) sp.set('revision', histRevision);
    const parsed = parseHistoryTranscript(await call(`/api/history/${encodeURIComponent(sessionCard.id)}?${sp.toString()}`), sessionCard.name);
    if (run !== histRun) return;
    if (!parsed) throw new Failure(502, 'O computador respondeu a conversa em um formato inesperado.');
    histRevision = parsed.revision;
    histLines = append ? [...histLines, ...parsed.lines] : parsed.lines;
    histNext = parsed.next;
    histMore = parsed.more;
  } catch (error) {
    if (run !== histRun) return;
    if (error instanceof Failure && error.status === 403) {
      histLoading = false;
      dropHistoryAccess('A leitura do histórico expirou ou foi revogada. Peça um novo convite com histórico no computador.');
      return;
    }
    if (error instanceof Failure && error.status === 409 && append) {
      histLoading = false;
      histRevision = '';
      histNext = 0;
      await loadHistoryDetail(sessionCard, false, run);
      return;
    }
    histError = error instanceof Failure ? error.message : OFFLINE;
  }
  histLoading = false;
  render();
}

function openHistorySession(card: MobileHistorySession | null): void {
  clearTimeout(feedTimer);
  clearTimeout(receiptTimer);
  feedRun++;
  histRun++;
  openId = null;
  openHistory = card;
  histLines = [];
  histRevision = '';
  histNext = 0;
  histMore = false;
  histError = '';
  render();
  if (card) {
    void loadHistoryDetail(card, false, histRun);
  }
  scrollTo(0, 0);
}

// ---- ações ----

async function pair(code: string): Promise<void> {
  if (pairBusy) return;
  if (code.length !== 8) {
    pairNote = 'O código tem 8 dígitos.';
    return render();
  }
  pairBusy = true;
  pairNote = '';
  render();
  try {
    const next = parseSession(await call('/api/pair', { code }));
    if (!next) throw new Failure(502, 'O computador respondeu algo que não entendi.');
    saveSession(next);
    pairBusy = false;
    render();
    await loadAgents();
    loopAgents();
    return;
  } catch (error) {
    pairNote = error instanceof Failure && error.status === 403 ? 'Código errado ou vencido. Gere outro no computador.' : error instanceof Failure ? error.message : OFFLINE;
  }
  pairBusy = false;
  render();
}

function watchReceipt(id: string, tries = 0): void {
  clearTimeout(receiptTimer);
  receiptTimer = window.setTimeout(async () => {
    if (!sent || sent.id !== id) return;
    try {
      const view = parseReceipt(await call(`/api/commands/${encodeURIComponent(id)}`));
      if (!sent || sent.id !== id) return;
      if (view) sent.view = view;
      renderSend();
      if (view?.final || tries > 90) return;
    } catch {
      // Queda passageira: tenta de novo.
    }
    watchReceipt(id, tries + 1);
  }, RECEIPT_MS);
}

async function send(): Promise<void> {
  const text = draft.trim(), agent = agents.find((item) => item.id === openId);
  if (sending || !text || !agent) return;
  sending = true;
  // O mesmo número vale para qualquer repetição: mandar duas vezes não repete a instrução.
  const id = `m-${crypto.randomUUID()}`;
  sent = { id, text, view: null };
  renderSend();
  try {
    const view = parseReceipt(await call('/api/commands', { id, agentId: agent.id, type: 'instruction.send', text }));
    sent.view = view;
    draft = '';
    if (!view?.final) watchReceipt(id);
  } catch (error) {
    sent.note = error instanceof Failure && error.status === 403
      ? 'O computador recusou. Este agente pode não aceitar instruções agora, ou o aparelho perdeu a permissão.'
      : error instanceof Failure ? error.message : OFFLINE;
  }
  sending = false;
  renderSend();
}

async function decide(agent: MobileAgent, choice: 'approve' | 'deny'): Promise<void> {
  const approval = agent.approval;
  if (deciding || !approval) return;
  deciding = true;
  decideNote = '';
  renderApproval();
  try {
    const answer = parseDecision(await call('/api/commands', { id: `d-${crypto.randomUUID()}`, agentId: agent.id, type: 'approval.decide',
      bind: { requestId: approval.requestId, actionHash: approval.actionHash, decision: choice } }));
    if (!answer) throw new Failure(502, 'O computador respondeu algo que não entendi.');
    decision = { requestId: approval.requestId, verb: choice === 'approve' ? 'aprovar' : 'negar', expiresAt: answer.expiresAt };
  } catch (error) {
    decideNote = error instanceof Failure && error.status === 403
      ? 'O computador recusou: o pedido pode ter mudado ou já foi resolvido.'
      : error instanceof Failure ? error.message : OFFLINE;
  }
  deciding = false;
  renderApproval();
}

// ---- telas ----

function pairView(): HTMLElement {
  const input = el('input', { id: 'code', class: 'code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 12, placeholder: '0000 0000', 'aria-describedby': 'code-hint', enterkeyhint: 'go',
    oninput: () => { input.value = cleanCode(input.value).replace(/^(\d{4})(\d+)/, '$1 $2'); } });
  const form = el('form', { class: 'card', novalidate: true, onsubmit: (event) => { event.preventDefault(); void pair(cleanCode(input.value)); } },
    el('h1', {}, 'AiOffice no celular'),
    el('p', {}, 'Para entrar, digite o código de 8 dígitos que aparece no AiOffice do computador, em Celular.'),
    el('label', { for: 'code' }, 'Código'),
    input,
    el('p', { id: 'code-hint', class: 'hint' }, 'O código vale 2 minutos e serve para um aparelho só.'),
    pairNote ? el('p', { class: 'error', role: 'alert' }, pairNote) : null,
    el('button', { type: 'submit', class: 'main', disabled: pairBusy }, pairBusy ? 'Entrando…' : 'Entrar'));
  return el('main', { class: 'pair' }, form);
}

function topBar(title: string, onBack?: () => void, chipLabel?: string): HTMLElement {
  return el('header', { class: 'top' },
    onBack ? el('button', { type: 'button', class: 'back', 'aria-label': 'Voltar', onclick: onBack }, '‹') : null,
    el('h1', {}, title),
    chipLabel ? el('span', { class: 'chip' }, chipLabel) : session ? el('span', { class: 'chip' }, LEVEL_WORDS[session.level]) : null);
}

function formatDayLabel(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : day;
}

function listView(): HTMLElement {
  const hasHistory = session?.history === true;
  const activeTab = hasHistory ? listTab : 'live';
  const tabs = hasHistory
    ? el('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Visualização' },
      el('button', {
        type: 'button',
        role: 'tab',
        class: 'tab',
        'aria-selected': String(activeTab === 'live'),
        onclick: () => { listTab = 'live'; render(); },
      }, 'Ativos'),
      el('button', {
        type: 'button',
        role: 'tab',
        class: 'tab',
        'aria-selected': String(activeTab === 'history'),
        onclick: () => {
          listTab = 'history';
          render();
          if (!historyLoaded && !historyLoading) void loadHistory(false);
        },
      }, 'Histórico'),
    )
    : null;

  let content: Child[];
  if (activeTab === 'history') {
    const searchInput = el('input', {
      type: 'search',
      class: 'h-search',
      value: historyQuery,
      placeholder: 'Buscar no histórico…',
      'aria-label': 'Buscar sessões encerradas',
      oninput: () => { historyQuery = (searchInput as HTMLInputElement).value; },
    }) as HTMLInputElement;
    const searchForm = el('form', {
      class: 'h-bar',
      onsubmit: (ev: Event) => {
        ev.preventDefault();
        historyQuery = searchInput.value;
        void loadHistory(false);
      },
    },
    searchInput,
    el('button', { type: 'submit', class: 'ghost h-go', disabled: historyLoading }, 'Buscar'),
    );
    const closedItems = historyItems.map((item) =>
      el('li', {},
        el('button', { type: 'button', class: 'agent h-card', onclick: () => openHistorySession(item) },
          el('span', { class: 'agent-head' },
            el('strong', {}, item.title),
            el('span', { class: 'state' }, item.liveId ? 'Ativa' : 'Encerrada'),
          ),
          el('span', { class: 'hint' }, [
            providerName(item.provider),
            item.projectName ?? '',
            `${formatDayLabel(item.day)} · ${clock(item.updatedAt)}`,
          ].filter(Boolean).join(' · ')),
        ),
      ),
    );
    content = [
      el('p', { class: 'hint h-ro-note' }, 'Sessões encerradas dos últimos 7 dias · somente leitura.'),
      searchForm,
      historyNote ? el('p', { class: 'error pad', role: 'alert' }, historyNote) : null,
      historyLoading && !historyItems.length
        ? el('p', { class: 'hint pad' }, 'Buscando o histórico…')
        : closedItems.length
          ? el('ul', { class: 'agents' }, ...closedItems)
          : el('p', { class: 'hint pad' }, historyQuery.trim() ? 'Nenhuma sessão encontrada para essa busca.' : 'Nenhuma sessão no histórico recente.'),
      historyMore
        ? el('div', { class: 'foot' },
          el('button', { type: 'button', class: 'ghost', disabled: historyLoading, onclick: () => void loadHistory(true) },
            historyLoading ? 'Carregando…' : `Carregar mais (${historyItems.length} de ${historyTotal})`))
        : null,
    ];
  } else {
    const items = agents.map((agent) => el('li', {}, el('button', { type: 'button', class: `agent s-${agent.status}${agent.approval ? ' needs' : ''}`, onclick: () => openAgent(agent.id) },
      el('span', { class: 'agent-head' }, el('strong', {}, agent.name), el('span', { class: 'state' }, agent.approval ? 'Pede aprovação' : STATUS_WORDS[agent.status])),
      el('span', { class: 'hint' }, providerName(agent.provider)),
      agent.activity ? el('span', { class: 'activity' }, agent.activity) : null)));
    content = [
      !loaded ? el('p', { class: 'hint pad' }, 'Buscando os agentes…')
        : items.length ? el('ul', { class: 'agents' }, ...items)
          : el('p', { class: 'hint pad' }, 'Nenhum agente ligado no computador agora.'),
    ];
  }

  return el('main', { class: 'list' },
    topBar(activeTab === 'history' ? 'Histórico' : 'Agentes'),
    tabs,
    banner ? el('p', { class: 'banner', role: 'status' }, banner) : null,
    ...content,
    el('footer', { class: 'foot' },
      el('button', { type: 'button', class: 'ghost', onclick: () => leave('Você saiu neste aparelho. Para cortar o acesso de vez, remova o aparelho no computador.') }, 'Sair deste aparelho')));
}

function historyDetailView(item: MobileHistorySession): HTMLElement {
  const metaParts = [providerName(item.provider), item.projectName ?? '', `${formatDayLabel(item.day)} · ${clock(item.updatedAt)}`].filter(Boolean);
  const feedNodes = histLines.length
    ? histLines.map((line) => el('li', { class: `ev${line.mine ? ' mine' : ''} k-${line.kind.replace('.', '-')}` },
      el('div', { class: 'ev-head' }, el('span', {}, line.who), el('time', {}, clock(line.at))),
      line.text ? el(line.mono ? 'pre' : 'p', {}, line.text) : null))
    : [el('li', { class: 'hint' }, histLoading ? 'Carregando a conversa…' : 'Nenhuma mensagem registrada neste trecho.')];

  return el('main', { class: 'talk h-detail' },
    topBar(item.title, () => openHistorySession(null), 'Só leitura'),
    banner ? el('p', { class: 'banner', role: 'status' }, banner) : null,
    el('div', { class: 'status h-meta' },
      el('span', { class: 'state' }, item.liveId ? 'Sessão ativa · leitura' : 'Sessão encerrada · só leitura'),
      el('span', { class: 'hint' }, metaParts.join(' · ')),
      el('span', { class: 'hint activity' }, 'Modo somente leitura: não é possível enviar mensagens ou aprovar ações por aqui.'),
    ),
    histError ? el('p', { class: 'error pad', role: 'alert' }, histError) : null,
    el('ol', { class: 'feed', 'aria-label': 'Conversa do histórico (somente leitura)' }, ...feedNodes),
    histMore
      ? el('div', { class: 'foot' },
        el('button', { type: 'button', class: 'ghost', disabled: histLoading, onclick: () => void loadHistoryDetail(item, true, histRun) },
          histLoading ? 'Carregando…' : 'Carregar mais mensagens'))
      : null,
  );
}

let feedBox: HTMLElement | null = null;
let approvalBox: HTMLElement | null = null;
let sendBox: HTMLElement | null = null;
let headBox: HTMLElement | null = null;

function renderFeed(stick: boolean): void {
  if (!feedBox) return;
  const nearEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 160;
  feedBox.replaceChildren(...(feed.lines.length
    ? feed.lines.map((line) => el('li', { class: `ev${line.mine ? ' mine' : ''} k-${line.kind.replace('.', '-')}` },
      el('div', { class: 'ev-head' }, el('span', {}, line.who), el('time', {}, clock(line.at))),
      line.text ? el(line.mono ? 'pre' : 'p', {}, line.text) : null))
    : [el('li', { class: 'hint' }, feedReady ? 'Nada na conversa ainda.' : 'Buscando a conversa…')]));
  if (stick && nearEnd) scrollTo(0, document.documentElement.scrollHeight);
}

function renderApproval(): void {
  if (!approvalBox) return;
  const agent = agents.find((item) => item.id === openId), approval = agent?.approval;
  if (!agent || !approval) {
    approvalBox.hidden = true;
    approvalBox.replaceChildren();
    return;
  }
  approvalBox.hidden = false;
  const waiting = decision && decision.requestId === approval.requestId && secondsLeft(decision.expiresAt, Date.now()) > 0 ? decision : null;
  fill(approvalBox,
    el('h2', {}, approvalTitle(approval)),
    el('pre', {}, approval.text),
    approval.note ? el('p', { class: 'hint' }, `Para quê, nas palavras do agente: ${approval.note}`) : null,
    approval.preview ? el('pre', {}, approval.preview) : null,
    el('p', { class: 'hint' }, approvalDeadline(approval)),
    waiting
      ? el('p', { class: 'wait', role: 'status' }, `Pedido para ${waiting.verb} enviado. Agora confirme no computador: sem isso, nada acontece. Vale por `, el('span', { class: 'tick', 'data-until': waiting.expiresAt }, `${secondsLeft(waiting.expiresAt, Date.now())} s`), '.')
      : agent.canDecide
        ? el('div', { class: 'row' },
          el('button', { type: 'button', class: 'main', disabled: deciding, onclick: () => void decide(agent, 'approve') }, 'Aprovar'),
          el('button', { type: 'button', class: 'danger', disabled: deciding, onclick: () => void decide(agent, 'deny') }, 'Negar'))
        : el('p', { class: 'hint' }, 'Este aparelho não pode responder aprovações. Responda no computador.'),
    !waiting && agent.canDecide ? el('p', { class: 'hint' }, 'A resposta só vale depois de confirmada no computador.') : null,
    decideNote ? el('p', { class: 'error', role: 'alert' }, decideNote) : null);
}

function renderSend(): void {
  if (!sendBox) return;
  const agent = agents.find((item) => item.id === openId);
  if (!agent) return;
  if (!agent.canSend) {
    sendBox.replaceChildren(el('p', { class: 'hint' }, session?.level === 'view'
      ? 'Este aparelho só pode ver. Para conversar, pareie de novo com outra permissão.'
      : 'Este agente não recebe instruções pelo celular agora.'));
    return;
  }
  // Preserva o que está sendo digitado: só troca a caixa quando ela ainda não existe.
  let area = sendBox.querySelector('textarea');
  let button = sendBox.querySelector<HTMLButtonElement>('button.main');
  let state = sendBox.querySelector<HTMLElement>('.receipt');
  if (!area || !button || !state) {
    area = el('textarea', { id: 'say', rows: 3, maxlength: 8000, placeholder: `Instrução para ${agent.name}`, 'aria-label': `Instrução para ${agent.name}`, oninput: () => { draft = area!.value; button!.disabled = sending || !draft.trim(); } });
    button = el('button', { type: 'submit', class: 'main' }, 'Enviar');
    state = el('p', { class: 'receipt', role: 'status' });
    sendBox.replaceChildren(el('form', { onsubmit: (event) => { event.preventDefault(); void send(); } }, area, button),
      el('p', { class: 'hint' }, 'O agente conversa e lê os arquivos do projeto, mas não altera nada por aqui.'), state);
  }
  if (area.value !== draft && (document.activeElement !== area || !draft)) area.value = draft;
  button.disabled = sending || !draft.trim();
  button.textContent = sending ? 'Enviando…' : 'Enviar';
  state.hidden = !sent;
  if (sent) {
    state.className = `receipt${sent.note || (sent.view && !sent.view.ok) ? ' error' : sent.view?.final ? ' ok' : ''}`;
    state.textContent = sent.note ?? (sent.view ? `${sent.view.words}.` : 'Enviando…');
  }
}

function renderHead(): void {
  const agent = agents.find((item) => item.id === openId);
  if (!headBox || !agent) return;
  headBox.className = `status s-${agent.status}`;
  fill(headBox, el('span', { class: 'state' }, STATUS_WORDS[agent.status]), el('span', { class: 'hint' }, providerName(agent.provider)),
    agent.activity ? el('span', { class: 'activity' }, agent.activity) : null);
}

function agentView(agent: MobileAgent): HTMLElement {
  headBox = el('div', { class: 'status' });
  approvalBox = el('section', { class: 'approval', hidden: true, 'aria-live': 'polite' });
  feedBox = el('ol', { class: 'feed', 'aria-label': 'Conversa' });
  sendBox = el('section', { class: 'send' });
  const view = el('main', { class: 'talk' }, topBar(agent.name, () => openAgent(null)), banner ? el('p', { class: 'banner', role: 'status' }, banner) : null, headBox, approvalBox, feedBox, sendBox);
  renderHead();
  renderApproval();
  renderFeed(false);
  renderSend();
  return view;
}

let shown = '';

function render(): void {
  // O agente aberto saiu da lista (desligou): volta para a lista.
  if (openId && loaded && !agents.some((item) => item.id === openId)) {
    clearTimeout(feedTimer);
    feedRun++;
    openId = null;
  }
  const agent = openId ? agents.find((item) => item.id === openId) : undefined;
  const hist = session?.history ? openHistory : null;
  const next = !session ? 'pair' : hist ? `history:${hist.id}` : agent ? `agent:${agent.id}` : `list:${listTab}`;
  // Na conversa aberta, atualiza só os pedaços: refazer tudo apagaria o que está sendo digitado.
  if (next === shown && agent) {
    renderHead();
    renderApproval();
    renderSend();
    const old = root.querySelector('.banner');
    if (banner && old) old.textContent = banner;
    else if (banner) root.querySelector('.top')?.after(el('p', { class: 'banner', role: 'status' }, banner));
    else old?.remove();
    return;
  }
  // No histórico, evita recriar o campo de busca durante a atualização em segundo plano de /api/agents.
  if (next === shown && next === 'list:history' && document.activeElement === root.querySelector('.h-search')) {
    return;
  }
  feedBox = approvalBox = sendBox = headBox = null;
  const typed = root.querySelector<HTMLInputElement>('#code')?.value ?? '';
  root.replaceChildren(!session ? pairView() : hist ? historyDetailView(hist) : agent ? agentView(agent) : listView());
  const code = root.querySelector<HTMLInputElement>('#code');
  if (code) {
    code.value = typed;
    code.focus();
  }
  shown = next;
}

function tick(): void {
  const now = Date.now();
  for (const node of root.querySelectorAll<HTMLElement>('.tick')) node.textContent = `${secondsLeft(Number(node.dataset.until), now)} s`;
  if (decision && secondsLeft(decision.expiresAt, now) === 0) {
    decision = null;
    decideNote = 'O pedido venceu sem confirmação no computador. Nada foi feito.';
    renderApproval();
  }
}

session = readSession();
render();
tickTimer = window.setInterval(tick, 1000);
void tickTimer;
if (session) void loadAgents().finally(() => session && loopAgents());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && session) void loadAgents();
});
