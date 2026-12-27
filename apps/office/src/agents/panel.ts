/**
 * Painel de agentes: quem está no escritório, o que cada um fez (linha do tempo com
 * leitura incremental) e a caixa de instrução, que só aparece quando o adaptador do
 * agente declara que aceita. Todo envio mostra o recibo: aceito não é concluído.
 *
 * Agente real: a instrução leva o nível de acesso escolhido aqui (o padrão é só conversar).
 * No nível que roda comandos, cada ação que muda algo para num cartão de aprovação: a
 * decisão vale só para aquela ação e é a central que confere se ela ainda é a mesma.
 * Quando quem responde é outra conversa (a cópia que a central abre), o painel vai para ela
 * assim que ela entra na lista, levando os recibos junto.
 *
 * Texto de agente é dado: entra na tela sempre como texto puro.
 */
import './panel.css';
import { FINAL_RECEIPT_STATES, type AgentApproval, type AgentSnapshot, type Command, type InstructionAccess, type Receipt, type TimelineEvent } from '@aioffice3/protocol';
import type { AgentsSource, QueuedInstruction } from '../app/contracts.ts';
import { advanceTrail, emptyTrail, liveStepTitle, liveView, type LiveTrail } from './live.ts';
import {
  availableAccounts, availableProviders, groupAndFilterAgents, loadAgentOrder, loadRoomOrder, moveBeforeInOrder, moveInOrder, saveAgentOrder, saveRoomOrder,
  type StatusFilter,
} from './list-model.ts';
import { loadTemplates, removeTemplate, resetTemplates, saveTemplates, upsertTemplate, type WorkflowTemplate } from './templates.ts';
import { bondBetween, personaFor, TRAITS, type Bond } from '../social/persona.ts';
import { TURN_REWARD, type Wallet } from '../social/wallet.ts';
import {
  ORIGINAL_DENY_MAX, ORIGINAL_FINAL_STATES, ORIGINAL_OTHER_MAX, ORIGINAL_RECEIPT_WORDS, ORIGINAL_TEXT_MAX,
  buildOriginalAnswers, formatOriginalInput, originalDeadline,
  type OriginalChannel, type OriginalDecisionPayload, type OriginalQuestionDraft, type OriginalReceipt, type OriginalRequest,
} from '../app/original-channel.ts';
import {
  ACCESS_WORDS, FEED_FILTERS, FEED_FILTER_WORDS, RECEIPT_WORDS, STATUS_WORDS,
  accessWords, approvalDeadline, approvalTitle, canInterrupt, clock, destinationBadge, inFeedFilter, parentIdOf, providerName, quickOrders, routeBrief, routeNote, sendOptions, since, whyNoSend,
  type FeedFilter, type QuickOrder, type SendOption,
} from './words.ts';

export interface AgentSocial {
  wallet(agentId: string): Wallet | undefined;
  openCharacter(agentId: string): void;
}

export interface AgentPanelOptions {
  source: AgentsSource;
  /** Onde fica o botão que abre o painel. */
  slot: HTMLElement;
  /** Destacar o boneco na cena; `null` tira o destaque. */
  onFocus(agentId: string | null): void;
  portrait?(seed: number, character?: string): HTMLCanvasElement | null;
  /** Onde cada agente está no prédio. Ausente: o painel não fala de lugar. */
  place?: AgentPlaces;
  /** Terminal interativo. Ausente ou desligado: o painel não oferece. */
  terminal?: AgentTerminal;
  /** Canal local da sessão original (D16, C07, C08). Ausente quando indisponível ou em replay. */
  original?: OriginalChannel;
  /** Personagem, personalidade, carteira e relações dentro da gaveta (D14). */
  social?: AgentSocial;
}

export interface AgentTerminal {
  /** O terminal está ligado na central. */
  enabled(): boolean;
  /** Pede para continuar a conversa deste agente num terminal. Quem recebe pergunta antes de encerrar o outro programa. */
  takeover(agentId: string, name: string): void;
  subscribe(listener: () => void): () => void;
}

export interface AgentPlaces {
  /** `null`: nada a dizer (prédio de uma sala só, ou agente fora do prédio). */
  of(agentId: string): { label: string; why: string; pinned: boolean; here: boolean } | null;
  /** Leva a tela até o agente, trocando de andar se for preciso. */
  goTo(agentId: string): void;
  /** Lugares para onde o usuário pode mandar um agente. */
  choices(): { key: string; label: string }[];
  /** Fixa o agente num lugar (`key` de `choices`); `null` devolve à regra automática. */
  pin(agentId: string, key: string | null): void;
  subscribe(listener: () => void): () => void;
}

export interface AgentPanel {
  /** Abre a lista; com `agentId`, abre direto a sessão desse agente. */
  open(agentId?: string): void;
  /** Abre a lista de agentes com o foco na busca global. */
  openSearch(): void;
  close(): void;
}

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

const TIMELINE_POLL_MS = 1500;
const RECEIPT_POLL_MS = 1000;
/** Um turno de agente real pode levar minutos: depois do começo, o recibo é conferido mais devagar. */
const RECEIPT_FAST_TRIES = 30;
const RECEIPT_SLOW_MS = 3000;
const RECEIPT_MAX_TRIES = 630;
const QUEUE_POLL_MS = 5000;
const LIVE_STEP_TEXT = 600;
const LONG_TEXT = 700;
const MAX_NODES = 1500;
const TEXT_MAX = 8000;
/** Um pedido de aprovação novo só aceita toque depois deste tempo: evita aprovar sem querer o que acabou de aparecer. */
const APPROVAL_ARM_MS = 700;

const newId = (): string => (crypto.randomUUID ? crypto.randomUUID() : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`);
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

interface Sent {
  command: Command;
  label: string;
  receipt: Receipt;
  /** Agente em cujo painel este recibo é acompanhado. Muda quando o painel segue a conversa que responde. */
  home: string;
}

interface SentOriginal {
  id: string;
  agentId: string;
  label: string;
  receipt: OriginalReceipt;
  checking?: boolean;
  checkNote?: string;
}

type SendTarget = 'copy' | 'original';

interface OriginalReqUi {
  key: string;
  req: OriginalRequest;
  armed: boolean;
  busy: boolean;
  error: string;
  denyReason: string;
  /** Para perguntas sem multiSelect, marca quando o usuário escolheu "Outro". */
  otherSelected: boolean[];
  drafts: OriginalQuestionDraft[];
  dueNode: HTMLElement | null;
}

export function mountAgentPanel(options: AgentPanelOptions): AgentPanel {
  const { source } = options;
  let isOpen = false;
  let current: string | null = null;
  let lastName = '';
  let next = 0;
  let lastSeq = 0;
  let total = 0;
  let pulling = false;
  let timer = 0;
  let refSeq: number | undefined;
  let retry: Command | null = null;
  let origRetry: { id: string; agentId: string; text: string } | null = null;
  let sent: Sent[] = [];
  let sentOriginal: SentOriginal[] = [];
  let sendTarget: SendTarget = 'copy';
  let userPickedTarget = false;
  let origKey = '';
  let origNotice = '';
  const origReqStates = new Map<string, OriginalReqUi>();
  let optionsKey = '';
  let stopArmed = 0;
  let placeKey = '';
  let socialKey = '';
  let socialOpen = false;
  let access: InstructionAccess = 'talk';
  let routeOpen = false;
  /** Conversa que responde à última instrução, quando não é a que está aberta. */
  let follow: string | null = null;
  let feedFilter: FeedFilter = 'all';
  /** Pedido de aprovação que está desenhado. Só refaz o cartão quando o pedido muda. */
  let approvalKey = '';
  let approvalDue: { node: HTMLElement; approval: AgentApproval } | null = null;
  /** Pedidos que você já decidiu aqui: o cartão some sem esperar a próxima leitura da lista. */
  const decided = new Set<string>();
  /** O que o agente aberto escreve e faz agora, antes de entrar na linha do tempo. */
  let trail: LiveTrail = emptyTrail();
  let liveBusy = false;
  let liveKey = '';
  /** Instruções que ficaram paradas quando a central fechou no meio da entrega. */
  let stuck: QueuedInstruction[] = [];
  let stuckBusy = false;
  let stuckNote = '';
  let stuckTimer = 0;
  /** Filtros, busca e ordem manual da lista de agentes (chaves compatíveis com a 2.4.7). */
  const storage = typeof localStorage !== 'undefined' ? localStorage : null;
  let listQuery = '';
  let listProvider = 'all';
  let listAccount = 'all';
  let listStatus: StatusFilter = 'all';
  let roomOrder: string[] = loadRoomOrder(storage);
  let agentOrder: Record<string, string[]> = loadAgentOrder(storage);
  /** Biblioteca local de modelos de fluxo (nunca envia sozinha). */
  let templates: WorkflowTemplate[] = loadTemplates(storage);
  let templatesOpen = false;
  let editingTemplateId: string | null = null;
  let tplNotice = '';

  const find = (id: string | null): AgentSnapshot | undefined => source.list().find((a) => a.id === id);
  const face = (agent: AgentSnapshot): HTMLElement => {
    const character = (agent as AgentSnapshot & { character?: string }).character;
    const canvas = options.portrait?.(agent.appearanceSeed, character);
    if (canvas) {
      canvas.classList.add('ag-face');
      return canvas;
    }
    return el('span', { class: 'ag-face ag-initial', style: `--h:${agent.appearanceSeed % 360}`, 'aria-hidden': 'true' }, agent.name.trim().charAt(0).toUpperCase() || '?');
  };
  const chip = (agent: AgentSnapshot): HTMLElement => el('span', { class: `ag-chip ag-s-${agent.status}` }, STATUS_WORDS[agent.status]);

  // ---------- botão na barra de cima ----------
  const badge = el('span', { class: 'ag-badge' });
  const launcher = el('button', { type: 'button', class: 'ag-launch', 'aria-haspopup': 'dialog', onclick: () => (isOpen ? api.close() : api.open()) }, el('span', { class: 'ag-word' }, 'Agentes'), badge);
  options.slot.append(launcher);

  // ---------- lista ----------
  const linkLine = el('p', { class: 'ag-link' });
  const listSearch = el('input', {
    type: 'search',
    class: 'ag-search ag-list-search',
    placeholder: 'Buscar agente, projeto ou ferramenta (/)',
    'aria-label': 'Buscar agente, projeto ou ferramenta',
    oninput: () => { listQuery = listSearch.value; renderList(); },
  });
  const listFiltersBar = el('div', { class: 'ag-list-filters' });
  const listTools = el('div', { class: 'ag-list-tools' }, listSearch, listFiltersBar);
  const listBody = el('div', { class: 'ag-list' });
  const stuckBox = el('section', { class: 'ag-stuck', 'aria-label': 'Instruções paradas', 'aria-live': 'polite', hidden: true });
  const closeBtn = (): HTMLElement => el('button', { type: 'button', class: 'ag-x', 'aria-label': 'Fechar painel de agentes', onclick: () => api.close() }, '×');
  const listView = el('section', { class: 'ag-view' }, el('header', { class: 'ag-head' }, el('h2', {}, 'Agentes'), closeBtn()), linkLine, listTools, stuckBox, listBody);

  // ---------- sessão ----------
  const sessTitle = el('div', { class: 'ag-title' });
  const sessInfo = el('div', { class: 'ag-info' });
  const sessPlace = el('div', { class: 'ag-place', hidden: true });
  const sessSocial = el('div', { class: 'ag-social-wrap', hidden: true });
  const search = el('input', { type: 'search', class: 'ag-search', placeholder: 'Buscar nesta conversa', 'aria-label': 'Buscar nesta conversa', oninput: () => applyFilter() });
  const counter = el('span', { class: 'ag-count', 'aria-live': 'polite' });
  const filterRow = el('div', { class: 'ag-filter', role: 'group', 'aria-label': 'O que mostrar da conversa' },
    ...FEED_FILTERS.map((f) => el('button', { type: 'button', class: 'ag-pill', 'data-filter': f, 'aria-pressed': String(f === feedFilter), onclick: () => setFilter(f) }, FEED_FILTER_WORDS[f])));
  const approvalBox = el('section', { class: 'ag-approval', 'aria-live': 'polite', 'aria-label': 'Pedido de aprovação', hidden: true });
  const origReqBox = el('section', { class: 'ag-orig-reqs', 'aria-live': 'polite', 'aria-label': 'Pedidos da sessão original', hidden: true });
  const feed = el('ol', { class: 'ag-feed', 'aria-label': 'Linha do tempo do agente' });
  const empty = el('p', { class: 'ag-empty' }, 'Carregando a conversa…');
  const liveBox = el('section', { class: 'ag-live', 'aria-label': 'O que o agente está fazendo agora', hidden: true });
  const refBox = el('div', { class: 'ag-ref', hidden: true });
  const targetRow = el('div', { class: 'ag-target', role: 'radiogroup', 'aria-label': 'Destino da mensagem', hidden: true });
  const destBox = el('div', { class: 'ag-dest', hidden: true });
  const chips = el('div', { class: 'ag-chips', role: 'group', 'aria-label': 'Pedidos prontos', hidden: true });
  const tplBox = el('section', { class: 'ag-tpl-box', 'aria-label': 'Modelos de fluxo', hidden: true });
  const input = el('textarea', { class: 'ag-input', rows: 2, maxlength: TEXT_MAX, placeholder: 'Escreva o que você quer deste agente (Ctrl+Enter envia)', 'aria-label': 'Instrução para o agente' });
  const sendRow = el('div', { class: 'ag-send' });
  const accessRow = el('div', { class: 'ag-access', role: 'radiogroup', 'aria-label': 'O que o agente pode fazer com esta instrução', hidden: true });
  const accessHint = el('p', { class: 'ag-access-hint', hidden: true });
  const route = el('p', { class: 'ag-route', hidden: true });
  const why = el('p', { class: 'ag-why' });
  const problem = el('p', { class: 'ag-problem', role: 'alert', hidden: true });
  const receipts = el('div', { class: 'ag-receipts', 'aria-live': 'polite' });
  const composer = el('footer', { class: 'ag-composer' }, refBox, targetRow, destBox, chips, tplBox, input, accessRow, accessHint, sendRow, route, why, problem, receipts);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    const agent = find(current);
    if (!agent) return;
    if (sendTarget === 'original') {
      if (canSendOriginal(agent)) void sendOriginalText();
      return;
    }
    const first = sendOptions(agent)[0];
    if (first) void sendText(first.mode);
  });
  const sessView = el('section', { class: 'ag-view', hidden: true },
    el('header', { class: 'ag-head' }, el('button', { type: 'button', class: 'ag-back', 'aria-label': 'Voltar para a lista de agentes', onclick: () => showList() }, '‹'), sessTitle, closeBtn()),
    sessInfo,
    sessPlace,
    sessSocial,
    el('div', { class: 'ag-tools' }, filterRow, search, counter),
    el('div', { class: 'ag-scroll' }, empty, feed, liveBox),
    origReqBox,
    approvalBox,
    composer);

  const drawer = el('aside', { class: 'ag-drawer', role: 'dialog', 'aria-label': 'Agentes', hidden: true }, listView, sessView);
  drawer.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (current) showList();
    else api.close();
  });
  document.body.append(drawer);
  const scroller = feed.parentElement as HTMLElement;

  function canSendOriginal(agent: AgentSnapshot | undefined): boolean {
    if (!agent || agent.demo || agent.status === 'offline' || parentIdOf(agent)) return false;
    return !!options.original?.canSendTo(agent.id);
  }

  function renderLauncher(): void {
    const active = source.list().filter((a) => a.status !== 'offline');
    const waitingIds = new Set(active.filter((a) => a.status === 'waiting_user').map((a) => a.id));
    for (const req of options.original?.snapshot().requests ?? []) {
      if (active.some((a) => a.id === req.agentId)) waitingIds.add(req.agentId);
    }
    const waiting = waitingIds.size;
    badge.textContent = String(active.length);
    launcher.classList.toggle('ag-attn', waiting > 0);
    launcher.setAttribute('aria-expanded', String(isOpen));
    launcher.setAttribute('aria-label', `Agentes: ${active.length} no escritório${waiting ? `, ${waiting} ${waiting === 1 ? 'precisa' : 'precisam'} de você` : ''}`);
  }

  function renderListFilters(allAgents: readonly AgentSnapshot[]): void {
    const providers = availableProviders(allAgents);
    const accounts = availableAccounts(allAgents);
    if (listProvider !== 'all' && !providers.includes(listProvider)) listProvider = 'all';
    if (listAccount !== 'all' && !accounts.includes(listAccount)) listAccount = 'all';
    const statusChoices: { key: StatusFilter; label: string }[] = [
      { key: 'all', label: 'Todos' },
      { key: 'attention', label: 'Precisam' },
      { key: 'active', label: 'Ativos' },
      { key: 'idle', label: 'Livres' },
    ];
    const buttons: HTMLElement[] = [
      ...statusChoices.map((s) => el('button', {
        type: 'button',
        class: 'ag-pill',
        'aria-pressed': String(listStatus === s.key),
        onclick: () => { listStatus = s.key; renderList(); },
      }, s.label)),
      ...(providers.length > 1 ? providers.map((p) => el('button', {
        type: 'button',
        class: 'ag-pill ag-pill-prov',
        'aria-pressed': String(listProvider === p),
        onclick: () => { listProvider = listProvider === p ? 'all' : p; renderList(); },
      }, providerName(p))) : []),
      ...(accounts.length > 1 ? accounts.map((acc) => el('button', {
        type: 'button',
        class: 'ag-pill ag-pill-acc',
        'aria-pressed': String(listAccount === acc),
        onclick: () => { listAccount = listAccount === acc ? 'all' : acc; renderList(); },
      }, `Conta: ${acc}`)) : []),
    ];
    listFiltersBar.replaceChildren(...buttons);
  }

  function renderList(): void {
    const allAgents = source.list();
    linkLine.textContent = source.link === 'local'
      ? 'Central desligada. Estes agentes são de demonstração e não recebem instruções.'
      : source.stale() ? 'A central parou de responder. Mostrando a última lista.' : 'Ligado à central nesta máquina.';
    linkLine.classList.toggle('ag-warn', source.link === 'local' || source.stale());
    renderListFilters(allAgents);
    if (!allAgents.length) {
      listBody.replaceChildren(el('p', { class: 'ag-empty' }, 'Nenhum agente ativo agora. Abra uma sessão do Claude Code ou do Codex nesta máquina e ela aparece aqui.'));
      return;
    }
    const groups = groupAndFilterAgents(
      allAgents,
      { query: listQuery, provider: listProvider, account: listAccount, status: listStatus },
      {
        placeLabelOf: (id) => options.place?.of(id)?.label,
        roomOrder,
        agentOrder,
      },
    );
    if (!groups.length) {
      listBody.replaceChildren(
        el('div', { class: 'ag-empty' },
          el('p', {}, 'Nenhum agente encontrado com este filtro.'),
          el('button', {
            type: 'button',
            class: 'ag-pill',
            onclick: () => { listQuery = ''; listSearch.value = ''; listProvider = 'all'; listAccount = 'all'; listStatus = 'all'; renderList(); },
          }, 'Limpar filtros'),
        ),
      );
      return;
    }
    const groupKeys = groups.map((g) => g.key);
    const y = listBody.scrollTop;
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.agent;
    const moveProject = (key: string, delta: -1 | 1): void => {
      roomOrder = moveInOrder(roomOrder, key, delta, groupKeys);
      saveRoomOrder(storage, roomOrder);
      renderList();
    };
    const dropProject = (draggedKey: string, targetKey: string): void => {
      if (!draggedKey || draggedKey === targetKey) return;
      roomOrder = moveBeforeInOrder(roomOrder, draggedKey, targetKey, groupKeys);
      saveRoomOrder(storage, roomOrder);
      renderList();
    };
    const moveAgentInProject = (groupKey: string, agentId: string, delta: -1 | 1, ids: readonly string[]): void => {
      const nextIds = moveInOrder(agentOrder[groupKey] ?? [], agentId, delta, ids);
      agentOrder = { ...agentOrder, [groupKey]: nextIds };
      saveAgentOrder(storage, agentOrder);
      renderList();
    };
    const dropAgentInProject = (groupKey: string, draggedId: string, targetId: string, ids: readonly string[]): void => {
      if (!draggedId || draggedId === targetId) return;
      const nextIds = moveBeforeInOrder(agentOrder[groupKey] ?? [], draggedId, targetId, ids);
      agentOrder = { ...agentOrder, [groupKey]: nextIds };
      saveAgentOrder(storage, agentOrder);
      renderList();
    };

    let dragRoomKey = '';
    let dragAgent: { groupKey: string; agentId: string } | null = null;
    const byId = new Map(allAgents.map((a) => [a.id, a]));
    listBody.replaceChildren(...groups.flatMap((group, gIdx) => {
      const agentIds = group.agents.map((a) => a.id);
      const total = Math.max(1, group.agents.length);
      const pct = (n: number): string => `${Math.round((n / total) * 100)}%`;
      const progParts = [
        group.attention ? `${group.attention} atenção` : '',
        group.working ? `${group.working} trab.` : '',
        group.shells ? `${group.shells} cmd` : '',
        group.done ? `${group.done} concl.` : '',
        group.idle ? `${group.idle} ${group.idle === 1 ? 'livre' : 'livres'}` : '',
      ].filter(Boolean);
      const groupHead = el('div', {
        class: 'ag-group-head',
        draggable: groups.length > 1 ? 'true' : undefined,
        title: groups.length > 1 ? 'Arraste para reordenar o projeto' : undefined,
      },
        el('h3', { class: 'ag-group' },
          group.name,
          el('span', { class: 'ag-group-count' }, String(group.agents.length)),
          group.subagents ? el('span', { class: 'ag-group-subcount', title: `${group.subagents} ${group.subagents === 1 ? 'subagente' : 'subagentes'}` }, `+${group.subagents} sub`) : null,
        ),
        groups.length > 1 ? el('span', { class: 'ag-order-btns' },
          el('button', { type: 'button', class: 'ag-ord', disabled: gIdx === 0, 'aria-label': `Subir projeto ${group.name}`, title: 'Subir projeto', onclick: () => moveProject(group.key, -1) }, '↑'),
          el('button', { type: 'button', class: 'ag-ord', disabled: gIdx === groups.length - 1, 'aria-label': `Descer projeto ${group.name}`, title: 'Descer projeto', onclick: () => moveProject(group.key, 1) }, '↓'),
        ) : null,
      );
      if (groups.length > 1) {
        groupHead.addEventListener('dragstart', (ev) => {
          dragRoomKey = group.key;
          dragAgent = null;
          groupHead.classList.add('ag-dragging');
          ev.dataTransfer?.setData('text/plain', `room:${group.key}`);
        });
        groupHead.addEventListener('dragend', () => { dragRoomKey = ''; groupHead.classList.remove('ag-dragging'); });
        groupHead.addEventListener('dragover', (ev) => {
          if (!dragRoomKey || dragRoomKey === group.key) return;
          ev.preventDefault();
          groupHead.classList.add('ag-drop-over');
        });
        groupHead.addEventListener('dragleave', () => groupHead.classList.remove('ag-drop-over'));
        groupHead.addEventListener('drop', (ev) => {
          ev.preventDefault();
          groupHead.classList.remove('ag-drop-over');
          if (dragRoomKey) dropProject(dragRoomKey, group.key);
        });
      }

      const progressBar = el('div', { class: 'ag-group-prog', 'aria-label': `Andamento em ${group.name}: ${progParts.join(', ')}` },
        el('div', { class: 'ag-prog-bar', 'aria-hidden': 'true' },
          group.attention ? el('span', { class: 'ag-prog-seg ag-prog-attn', style: `width:${pct(group.attention)}` }) : null,
          group.working ? el('span', { class: 'ag-prog-seg ag-prog-work', style: `width:${pct(group.working)}` }) : null,
          group.shells ? el('span', { class: 'ag-prog-seg ag-prog-shell', style: `width:${pct(group.shells)}` }) : null,
          group.done ? el('span', { class: 'ag-prog-seg ag-prog-done', style: `width:${pct(group.done)}` }) : null,
          group.idle ? el('span', { class: 'ag-prog-seg ag-prog-idle', style: `width:${pct(group.idle)}` }) : null,
        ),
        progParts.length ? el('span', { class: 'ag-prog-txt' }, progParts.join(' · ')) : null,
      );

      return [
        groupHead,
        progressBar,
        ...group.agents.map((agent, aIdx) => {
          const pid = parentIdOf(agent);
          const parent = pid ? byId.get(pid) : undefined;
          const wrap = el('div', {
            class: `ag-row-wrap${pid ? ' ag-row-subagent' : ''}`,
            draggable: group.agents.length > 1 ? 'true' : undefined,
          },
            el('button', { type: 'button', class: 'ag-row', 'data-agent': agent.id, onclick: () => openSession(agent.id) },
              face(agent),
              el('span', { class: 'ag-row-main' },
                el('span', { class: 'ag-row-top' },
                  el('strong', {}, agent.name),
                  pid ? el('span', { class: 'ag-sub-tag', title: parent ? `Subagente de ${parent.name}` : 'Subagente' }, 'Subagente') : null,
                  (options.original?.requestsFor(agent.id).length ?? 0) > 0
                    ? el('span', { class: 'ag-orig-tag', title: 'Pedido pendente na sessão original' }, 'Sessão original')
                    : null,
                  chip(agent),
                ),
                el('span', { class: 'ag-row-sub' }, cut(agent.status === 'waiting_user' ? agent.waitingFor ?? 'Espera uma resposta sua.' : agent.activity ?? `${providerName(agent.provider)} · ${since(agent.statusSince)}`, 140)),
                options.place?.of(agent.id) ? el('span', { class: 'ag-row-where' }, options.place.of(agent.id)?.label) : null)),
            group.agents.length > 1 ? el('span', { class: 'ag-row-ord' },
              el('button', { type: 'button', class: 'ag-ord', disabled: aIdx === 0, 'aria-label': `Subir ${agent.name}`, title: 'Subir na sala', onclick: () => moveAgentInProject(group.key, agent.id, -1, agentIds) }, '↑'),
              el('button', { type: 'button', class: 'ag-ord', disabled: aIdx === group.agents.length - 1, 'aria-label': `Descer ${agent.name}`, title: 'Descer na sala', onclick: () => moveAgentInProject(group.key, agent.id, 1, agentIds) }, '↓'),
            ) : null,
          );
          if (group.agents.length > 1) {
            wrap.addEventListener('dragstart', (ev) => {
              dragAgent = { groupKey: group.key, agentId: agent.id };
              dragRoomKey = '';
              wrap.classList.add('ag-dragging');
              ev.dataTransfer?.setData('text/plain', `agent:${agent.id}`);
            });
            wrap.addEventListener('dragend', () => { dragAgent = null; wrap.classList.remove('ag-dragging'); });
            wrap.addEventListener('dragover', (ev) => {
              if (!dragAgent || dragAgent.groupKey !== group.key || dragAgent.agentId === agent.id) return;
              ev.preventDefault();
              wrap.classList.add('ag-drop-over');
            });
            wrap.addEventListener('dragleave', () => wrap.classList.remove('ag-drop-over'));
            wrap.addEventListener('drop', (ev) => {
              ev.preventDefault();
              wrap.classList.remove('ag-drop-over');
              if (dragAgent && dragAgent.groupKey === group.key) dropAgentInProject(group.key, dragAgent.agentId, agent.id, agentIds);
            });
          }
          return wrap;
        }),
      ];
    }));
    listBody.scrollTop = y;
    if (focused) listBody.querySelector<HTMLElement>(`[data-agent="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  /** Onde o agente está, com ir até lá e mandar para outro lugar. Só refaz quando muda, para não fechar a lista aberta. */
  function renderPlace(): void {
    const places = options.place;
    const agentId = current;
    const at = places && agentId && find(agentId) ? places.of(agentId) : null;
    const choices = at && places ? places.choices() : [];
    const key = JSON.stringify([agentId, at, choices]);
    if (key === placeKey) return;
    placeKey = key;
    sessPlace.hidden = !at;
    if (!at || !places || !agentId) {
      sessPlace.replaceChildren();
      return;
    }
    const move = el('select', { class: 'ag-move', 'aria-label': 'Mandar este agente para outro lugar', onchange: () => {
      if (move.value === '-') places.pin(agentId, null);
      else if (move.value) places.pin(agentId, move.value);
    } },
      el('option', { value: '', selected: true }, 'Mandar para…'),
      at.pinned ? el('option', { value: '-' }, 'Soltar: voltar para a regra automática') : null,
      ...choices.map((c) => el('option', { value: c.key }, c.label)));
    sessPlace.replaceChildren(
      el('p', { class: 'ag-where' }, el('strong', {}, at.label), ` ${at.why}`),
      el('div', { class: 'ag-place-row' },
        at.here ? null : el('button', { type: 'button', class: 'ag-btn', onclick: () => places.goTo(agentId) }, 'Ir até lá'),
        move));
  }

  /** Seção "Personagem e Vida social" dentro da gaveta do agente (D14). */
  function renderSocial(): void {
    const social = options.social;
    const agent = find(current);
    if (!social || !agent || agent.status === 'offline') {
      if (socialKey !== '') {
        socialKey = '';
        sessSocial.hidden = true;
        sessSocial.replaceChildren();
      }
      return;
    }
    const wallet = social.wallet(agent.id);
    const others = source.list().filter((o) => o.id !== agent.id && o.status !== 'offline');
    const key = JSON.stringify([
      agent.id,
      agent.appearanceSeed,
      socialOpen,
      wallet?.coins ?? 0,
      wallet?.wins ?? 0,
      wallet?.losses ?? 0,
      wallet?.ledger.length ?? 0,
      wallet?.ledger[0]?.at ?? 0,
      others.map((o) => [o.id, o.name, o.appearanceSeed]),
    ]);
    if (key === socialKey) return;
    socialKey = key;
    sessSocial.hidden = false;

    const persona = personaFor(agent.appearanceSeed);
    const coins = wallet?.coins ?? 0;
    const coinText = `${coins} ${coins === 1 ? 'moeda' : 'moedas'}`;
    const traitsSummary = persona.traits.map((t) => `${TRAITS[t].emoji} ${TRAITS[t].label}`).join(' · ');
    const bondBlock = (kind: Bond): HTMLElement => {
      const matches = others.filter((o) => bondBetween(agent.appearanceSeed, o.appearanceSeed) === kind);
      return el('div', { class: 'ag-social-bond' },
        el('span', { class: 'ag-social-k' }, kind === 'amizade' ? 'Amizades' : 'Rivalidades'),
        matches.length
          ? el('div', { class: 'ag-social-names' }, ...matches.map((o) => {
            const score = wallet?.vs[o.id];
            return el('button', {
              type: 'button',
              class: 'ag-pill',
              onclick: () => openSession(o.id),
            }, `${o.name}${score ? ` (${score[0]}×${score[1]})` : ''}`);
          }))
          : el('span', { class: 'ag-note' }, kind === 'amizade' ? 'Ninguém ainda.' : 'Paz total.'),
      );
    };
    const games = wallet && wallet.wins + wallet.losses
      ? `${wallet.wins}V · ${wallet.losses}D em jogos`
      : `Sem partidas · +${TURN_REWARD} por tarefa`;

    const details = el('details', {
      class: 'ag-social',
      open: socialOpen,
      ontoggle: (event: Event) => {
        socialOpen = (event.currentTarget as HTMLDetailsElement).open;
      },
    },
    el('summary', { class: 'ag-social-sum' },
      el('span', { class: 'ag-social-title' },
        el('strong', {}, 'Vida social'),
        el('span', { class: 'ag-social-pill' }, coinText),
        el('span', { class: 'ag-social-traits' }, traitsSummary),
      ),
      el('button', {
        type: 'button',
        class: 'ag-jump ag-social-edit',
        onclick: (event: Event) => {
          event.preventDefault();
          event.stopPropagation();
          social.openCharacter(agent.id);
        },
      }, 'Editar personagem'),
    ),
    el('div', { class: 'ag-social-body' },
      el('div', { class: 'ag-social-sec' },
        el('div', { class: 'ag-social-traits-full' }, ...persona.traits.map((t) =>
          el('span', { class: 'ag-trait-chip', title: TRAITS[t].desc }, `${TRAITS[t].emoji} ${TRAITS[t].label}`),
        )),
        el('p', { class: 'ag-note' }, 'Bordão: ', el('q', {}, persona.catchphrase)),
      ),
      el('div', { class: 'ag-social-bonds' }, bondBlock('amizade'), bondBlock('rivalidade')),
      el('div', { class: 'ag-social-sec' },
        el('p', { class: 'ag-social-wallet' }, el('strong', {}, coinText), el('span', { class: 'ag-note' }, ` · ${games}`)),
        wallet?.ledger.length
          ? el('ul', { class: 'ag-social-ledger' }, ...wallet.ledger.slice(0, 5).map((entry) =>
            el('li', {},
              el('span', { class: 'ag-note' }, clock(entry.at)),
              el('span', { class: 'ag-social-ltxt' }, entry.text),
              el('strong', { class: entry.delta < 0 ? 'ag-neg' : entry.delta > 0 ? 'ag-pos' : '' }, entry.delta ? `${entry.delta > 0 ? '+' : '−'}${Math.abs(entry.delta)}` : '0'),
            ),
          ))
          : null,
      ),
    ),
    );
    sessSocial.replaceChildren(details);
  }

  function renderSessionHead(): void {
    renderPlace();
    renderSocial();
    const agent = find(current);
    if (!agent) {
      sessTitle.replaceChildren(el('strong', {}, lastName || 'Agente'));
      sessInfo.replaceChildren(el('p', { class: 'ag-note' }, 'Este agente saiu da lista. A conversa abaixo é o que ficou registrado.'));
      return;
    }
    lastName = agent.name;
    sessTitle.replaceChildren(face(agent), el('span', { class: 'ag-title-text' }, el('strong', {}, agent.name), el('small', {}, `${providerName(agent.provider)}${agent.projectName ? ` · ${agent.projectName}` : ''} · ${since(agent.statusSince)}`)), chip(agent));
    const info: HTMLElement[] = [];
    if (agent.demo) info.push(el('p', { class: 'ag-note' }, 'Agente de demonstração: não há uma sessão real por trás dele.'));
    const pid = parentIdOf(agent);
    if (pid) {
      const parent = find(pid);
      info.push(el('p', { class: 'ag-note ag-linked' },
        parent ? `Subagente delegado por ${parent.name}.` : 'Subagente em observação.',
        parent ? el('button', { type: 'button', class: 'ag-jump', onclick: () => openSession(parent.id) }, 'Ver agente pai') : null,
      ));
    }
    // Conversa aberta pela central e o agente de que ela saiu: um aponta para o outro.
    if (agent.continues) {
      const origin = find(agent.continues);
      info.push(el('p', { class: 'ag-note ag-linked' },
        `Conversa aberta por você pela central${origin ? `, a partir de ${origin.name}` : ''}. O agente original não vê o que é dito aqui.`,
        origin ? el('button', { type: 'button', class: 'ag-jump', onclick: () => openSession(origin.id) }, 'Ver o agente original') : null));
    } else {
      const copy = source.list().find((a) => a.continues === agent.id);
      if (copy) info.push(el('p', { class: 'ag-note ag-linked' }, 'Você já tem uma conversa aberta com este agente.', el('button', { type: 'button', class: 'ag-jump', onclick: () => openSession(copy.id) }, 'Abrir a conversa')));
    }
    // Com cartão de aprovação aberto, é ele que diz o que falta.
    if (agent.status === 'waiting_user') info.push(...openApproval(agent) ? [] : [el('p', { class: 'ag-wait' }, el('strong', {}, 'Precisa de você: '), cut(agent.waitingFor ?? 'espera uma resposta sua.', 400))]);
    else if (agent.activity) info.push(el('p', { class: 'ag-now' }, cut(agent.activity, 240)));
    // Só o Claude Code tem terminal, e só uma conversa real que não foi aberta pela central.
    if (options.terminal?.enabled() && agent.provider === 'claude-code' && !agent.demo && agent.status !== 'offline') {
      info.push(el('p', { class: 'ag-note ag-linked' }, 'Dá para continuar esta conversa digitando direto no Claude Code.',
        el('button', { type: 'button', class: 'ag-jump', onclick: () => options.terminal?.takeover(agent.id, agent.name) }, 'Abrir no terminal')));
    }
    sessInfo.replaceChildren(...info);
  }

  /** O pedido de aprovação que este agente tem aberto e que dá para responder daqui. */
  function openApproval(agent: AgentSnapshot | undefined): AgentApproval | undefined {
    const approval = agent?.approval;
    return approval && agent.capabilities.includes('decide') && !decided.has(approval.requestId) ? approval : undefined;
  }

  /** O cartão de aprovação: o que o agente quer fazer, por inteiro, e os dois botões. */
  function renderApproval(): void {
    const agent = find(current);
    const approval = openApproval(agent);
    const key = agent && approval ? `${agent.id}|${approval.requestId}|${approval.actionHash}` : '';
    if (key === approvalKey) {
      if (approvalDue) approvalDue.node.textContent = approvalDeadline(approvalDue.approval);
      return;
    }
    approvalKey = key;
    approvalDue = null;
    approvalBox.hidden = !key;
    if (!agent || !approval) {
      approvalBox.replaceChildren();
      return;
    }
    const due = el('p', { class: 'ag-ap-due' }, approvalDeadline(approval));
    const failed = el('p', { class: 'ag-problem', role: 'alert', hidden: true });
    const yes = el('button', { type: 'button', class: 'ag-btn ag-approve', disabled: true, onclick: () => void decide('approve') }, 'Aprovar esta ação');
    const no = el('button', { type: 'button', class: 'ag-btn', disabled: true, onclick: () => void decide('deny') }, 'Recusar');
    // O que não aparece inteiro não pode ser aprovado (a central também recusa). Recusar continua valendo.
    const partial = !!(approval.redacted || approval.clipped);
    const arm = (on: boolean): void => { yes.disabled = !on || partial; no.disabled = !on; };
    window.setTimeout(() => { if (approvalKey === key) arm(true); }, APPROVAL_ARM_MS);
    async function decide(decision: 'approve' | 'deny'): Promise<void> {
      if (!approval || approvalKey !== key) return;
      arm(false);
      failed.hidden = true;
      let reason = '';
      try {
        const receipt = await source.send({ id: newId(), type: 'approval.decide', agentId: agent!.id, bind: { requestId: approval.requestId, actionHash: approval.actionHash, decision } });
        if (receipt.state === 'applied') {
          decided.add(approval.requestId);
          renderApproval();
          renderSessionHead();
          renderComposer();
          void pull();
          return;
        }
        reason = receipt.reason ?? 'A central não aplicou a decisão.';
      } catch (err) {
        reason = err instanceof Error && err.message && !/abort|fetch/i.test(err.message) ? err.message : 'A central não respondeu.';
      }
      if (approvalKey !== key) return;
      failed.hidden = false;
      failed.textContent = `Sua decisão não valeu. ${reason} Nada foi aprovado.`;
      arm(true);
    }
    approvalDue = { node: due, approval };
    const card: (HTMLElement | null)[] = [
      el('h3', { class: 'ag-ap-title' }, approvalTitle(approval)),
      el('pre', { class: 'ag-ap-what', tabindex: 0, 'aria-label': 'A ação, por inteiro' }, approval.text),
      approval.note ? el('p', { class: 'ag-ap-note' }, `O agente explica: ${approval.note}`) : null,
      approval.preview ? el('details', { class: 'ag-ap-more' }, el('summary', {}, approval.kind === 'file' ? 'Ver o que entra no arquivo' : 'Ver os detalhes'), el('pre', { class: 'ag-ap-what' }, approval.preview)) : null,
      approval.redacted ? el('p', { class: 'ag-hidden-note' }, 'Uma parte foi ocultada por segurança. Por isso só dá para recusar.') : null,
      approval.clipped ? el('p', { class: 'ag-hidden-note' }, 'O texto é longo e foi cortado aqui. Por isso só dá para recusar.') : null,
      el('div', { class: 'ag-ap-row' }, yes, no),
      failed,
      el('p', { class: 'ag-ap-foot' }, 'Vale só para esta ação. A próxima pede de novo.'),
      due,
    ];
    approvalBox.replaceChildren(...card.filter((node): node is HTMLElement => !!node));
  }

  /** Pedidos pendentes de permissão ou pergunta (AskUserQuestion) vindos da sessão original (D16 / C08). */
  function renderOriginalRequests(force = false): void {
    const agentId = current;
    const channel = options.original;
    const list = agentId && channel ? channel.requestsFor(agentId) : [];
    const activeKeys = new Set(list.map((r) => `${r.id}|${r.actionHash}`));
    for (const k of [...origReqStates.keys()]) {
      if (!activeKeys.has(k)) origReqStates.delete(k);
    }
    const key = `${agentId ?? ''}|${[...activeKeys].join(',')}|${origNotice}`;
    if (!force && key === origKey) {
      const now = Date.now();
      for (const st of origReqStates.values()) {
        if (st.dueNode) st.dueNode.textContent = originalDeadline(st.req.expiresAt, now);
      }
      return;
    }
    origKey = key;
    origReqBox.hidden = !list.length && !origNotice;
    if (origReqBox.hidden) {
      origReqBox.replaceChildren();
      return;
    }

    const now = Date.now();
    const cards: HTMLElement[] = [];
    if (origNotice) {
      cards.push(el('p', { class: 'ag-note ag-orig-notice', role: 'status' }, origNotice));
    }

    for (const req of list) {
      const rKey = `${req.id}|${req.actionHash}`;
      let st = origReqStates.get(rKey);
      if (!st) {
        st = {
          key: rKey,
          req,
          armed: false,
          busy: false,
          error: '',
          denyReason: '',
          otherSelected: (req.questions ?? []).map(() => false),
          drafts: (req.questions ?? []).map(() => ({ options: [], other: '' })),
          dueNode: null,
        };
        origReqStates.set(rKey, st);
        window.setTimeout(() => {
          const cur = origReqStates.get(rKey);
          if (cur && !cur.armed) {
            cur.armed = true;
            if (current === req.agentId) renderOriginalRequests(true);
          }
        }, APPROVAL_ARM_MS);
      } else {
        st.req = req;
      }
      const state = st;
      const isQuestions = !!(req.questions && req.questions.length > 0);
      const due = el('p', { class: 'ag-ap-due ag-orig-due' }, originalDeadline(req.expiresAt, now));
      state.dueNode = due;

      const submitDecision = async (behavior: OriginalDecisionPayload['behavior']): Promise<void> => {
        if (!channel || state.busy || !state.armed) return;
        let payload: OriginalDecisionPayload;
        if (behavior === 'answer') {
          if (!req.questions) return;
          const built = buildOriginalAnswers(req.questions, state.drafts);
          if (!built.ok) {
            state.error = built.error;
            renderOriginalRequests(true);
            return;
          }
          payload = { agentId: req.agentId, actionHash: req.actionHash, behavior: 'answer', answers: built.answers };
        } else if (behavior === 'deny') {
          const reason = state.denyReason.trim().slice(0, ORIGINAL_DENY_MAX);
          payload = {
            agentId: req.agentId,
            actionHash: req.actionHash,
            behavior: 'deny',
            ...(reason ? { message: reason } : {}),
          };
        } else if (behavior === 'allow') {
          if (isQuestions) return;
          payload = { agentId: req.agentId, actionHash: req.actionHash, behavior: 'allow' };
        } else {
          payload = { agentId: req.agentId, actionHash: req.actionHash, behavior: 'terminal' };
        }

        state.busy = true;
        state.error = '';
        origNotice = '';
        renderOriginalRequests(true);
        try {
          // Atualiza o pedido antes de decidir para conferir se venceu ou mudou na sessão original.
          const latest = await channel.refresh();
          const stillThere = latest.requests.find(
            (r) => r.id === req.id && r.agentId === req.agentId && r.actionHash === req.actionHash && r.expiresAt > Date.now(),
          );
          if (!stillThere) {
            state.busy = false;
            origNotice = 'Este pedido mudou ou venceu na sessão original antes da decisão. Nada foi aprovado.';
            origReqStates.delete(rKey);
            renderOriginalRequests(true);
            return;
          }
          await channel.decide(req.id, payload);
          origReqStates.delete(rKey);
          origNotice = behavior === 'terminal'
            ? 'Controle devolvido ao terminal original.'
            : behavior === 'deny'
              ? 'Recusa enviada à sessão original.'
              : behavior === 'answer'
                ? 'Respostas enviadas à sessão original.'
                : 'Permissão única enviada à sessão original.';
          renderOriginalRequests(true);
          renderLauncher();
        } catch (err) {
          state.busy = false;
          state.error = err instanceof Error && err.message ? err.message : 'Não foi possível enviar a decisão.';
          renderOriginalRequests(true);
        }
      };

      const answerBtnRef: { btn: HTMLButtonElement | null } = { btn: null };
      const syncAnswerButton = (): void => {
        if (!answerBtnRef.btn || !req.questions) return;
        const valid = buildOriginalAnswers(req.questions, state.drafts).ok;
        answerBtnRef.btn.disabled = !state.armed || state.busy || !valid;
      };

      const questionNodes: HTMLElement[] = [];
      if (req.questions) {
        req.questions.forEach((q, qIdx) => {
          const draft = state.drafts[qIdx] ?? (state.drafts[qIdx] = { options: [], other: '' });
          const groupName = `ag-orig-q-${req.id}-${qIdx}`;
          const otherInput = el('input', {
            type: 'text',
            class: 'ag-search ag-orig-other-in',
            maxlength: ORIGINAL_OTHER_MAX,
            value: draft.other,
            placeholder: q.multiSelect ? 'Outra resposta (opcional)' : 'Escreva sua resposta…',
            'aria-label': `Outra resposta para a pergunta ${qIdx + 1}`,
          }) as HTMLInputElement;

          const optionControls: HTMLElement[] = q.options.map((optLabel, optIdx) => {
            if (q.multiSelect) {
              const cb = el('input', {
                type: 'checkbox',
                checked: draft.options.includes(optIdx),
                disabled: state.busy,
                onchange: () => {
                  if (cb.checked) {
                    if (!draft.options.includes(optIdx)) draft.options = [...draft.options, optIdx].sort((a, b) => a - b);
                  } else {
                    draft.options = draft.options.filter((i) => i !== optIdx);
                  }
                  state.error = '';
                  syncAnswerButton();
                },
              }) as HTMLInputElement;
              return el('label', { class: 'ag-orig-opt' }, cb, el('span', {}, optLabel));
            }
            const rb = el('input', {
              type: 'radio',
              name: groupName,
              checked: !state.otherSelected[qIdx] && draft.options[0] === optIdx,
              disabled: state.busy,
              onchange: () => {
                if (!rb.checked) return;
                state.otherSelected[qIdx] = false;
                draft.options = [optIdx];
                draft.other = '';
                otherInput.value = '';
                state.error = '';
                syncAnswerButton();
              },
            }) as HTMLInputElement;
            return el('label', { class: 'ag-orig-opt' }, rb, el('span', {}, optLabel));
          });

          if (!q.multiSelect) {
            const otherRadio = el('input', {
              type: 'radio',
              name: groupName,
              checked: state.otherSelected[qIdx],
              disabled: state.busy,
              onchange: () => {
                if (!otherRadio.checked) return;
                state.otherSelected[qIdx] = true;
                draft.options = [];
                state.error = '';
                syncAnswerButton();
                otherInput.focus();
              },
            }) as HTMLInputElement;
            otherInput.addEventListener('focus', () => {
              if (!state.otherSelected[qIdx]) {
                state.otherSelected[qIdx] = true;
                otherRadio.checked = true;
                draft.options = [];
                syncAnswerButton();
              }
            });
            otherInput.addEventListener('input', () => {
              state.otherSelected[qIdx] = true;
              otherRadio.checked = true;
              draft.options = [];
              draft.other = otherInput.value;
              state.error = '';
              syncAnswerButton();
            });
            optionControls.push(
              el('label', { class: 'ag-orig-opt' }, otherRadio, el('span', {}, 'Outro (escrever)')),
              otherInput,
            );
          } else {
            otherInput.addEventListener('input', () => {
              draft.other = otherInput.value;
              state.error = '';
              syncAnswerButton();
            });
            optionControls.push(otherInput);
          }

          questionNodes.push(
            el('fieldset', { class: 'ag-orig-q' },
              el('legend', { class: 'ag-orig-q-title' }, `${qIdx + 1}. ${q.question}`),
              el('p', { class: 'ag-note' }, q.multiSelect ? 'Escolha uma ou mais opções (ou escreva em Outro).' : 'Escolha uma opção.'),
              ...optionControls,
            ),
          );
        });
      }

      const denyInput = el('input', {
        type: 'text',
        class: 'ag-search ag-orig-deny-in',
        maxlength: ORIGINAL_DENY_MAX,
        value: state.denyReason,
        disabled: state.busy,
        placeholder: 'Motivo da recusa (opcional)',
        'aria-label': 'Motivo da recusa na sessão original',
        oninput: (ev: Event) => { state.denyReason = (ev.currentTarget as HTMLInputElement).value; },
      });

      const actionButtons: HTMLElement[] = [];
      if (isQuestions) {
        const answerBtn = el('button', {
          type: 'button',
          class: 'ag-btn ag-approve',
          disabled: !state.armed || state.busy || !buildOriginalAnswers(req.questions!, state.drafts).ok,
          onclick: () => void submitDecision('answer'),
        }, state.busy ? 'Enviando…' : 'Enviar respostas') as HTMLButtonElement;
        answerBtnRef.btn = answerBtn;
        actionButtons.push(answerBtn);
      } else {
        actionButtons.push(el('button', {
          type: 'button',
          class: 'ag-btn ag-approve',
          disabled: !state.armed || state.busy,
          onclick: () => void submitDecision('allow'),
        }, state.busy ? 'Enviando…' : 'Permitir uma vez'));
      }
      actionButtons.push(
        el('button', {
          type: 'button',
          class: 'ag-btn',
          disabled: !state.armed || state.busy,
          onclick: () => void submitDecision('deny'),
        }, 'Recusar'),
        el('button', {
          type: 'button',
          class: 'ag-btn',
          disabled: !state.armed || state.busy,
          onclick: () => void submitDecision('terminal'),
        }, 'Devolver ao terminal'),
      );

      cards.push(
        el('article', { class: 'ag-orig-card', 'data-orig-req': req.id },
          el('div', { class: 'ag-orig-head' },
            el('h3', { class: 'ag-ap-title' }, isQuestions ? 'Pergunta da sessão original' : 'Permissão na sessão original'),
            el('span', { class: 'ag-orig-tool' }, req.tool),
          ),
          ...questionNodes,
          el('details', { class: 'ag-ap-more ag-orig-raw', open: !isQuestions },
            el('summary', {}, isQuestions ? 'Ver dados completos recebidos (JSON)' : 'Entrada completa da ferramenta (JSON)'),
            el('pre', { class: 'ag-ap-what', tabindex: 0, 'aria-label': 'Entrada JSON integral da ferramenta' }, formatOriginalInput(req.input)),
          ),
          denyInput,
          el('div', { class: 'ag-ap-row' }, ...actionButtons),
          state.error ? el('p', { class: 'ag-problem', role: 'alert' }, state.error) : null,
          el('p', { class: 'ag-ap-foot' }, isQuestions
            ? 'Nada é respondido sem o seu clique. Sem resposta, a pergunta fica no terminal original.'
            : 'Nada é aprovado sem o seu clique. Permitir vale uma vez; sem decisão, vale o terminal.'),
          due,
        ),
      );
    }

    origReqBox.replaceChildren(...cards);
  }

  /** O nível escolhido, no seletor e na frase que explica o que ele permite. */
  function renderAccess(agent: AgentSnapshot | undefined, levels: InstructionAccess[]): void {
    const many = !!agent && levels.length > 1;
    // Com um nível só não há o que escolher, mas a explicação continua: ela diz até onde o agente alcança.
    const some = !!agent && levels.length > 0;
    accessRow.hidden = !many;
    accessHint.hidden = !some;
    accessRow.replaceChildren(...(many ? levels.map((level) => el('label', { class: 'ag-level' },
      el('input', { type: 'radio', name: 'ag-access', value: level, checked: level === access, onchange: () => { access = level; accessHint.textContent = accessWords(level, agent.provider).hint; } }),
      el('span', {}, accessWords(level, agent.provider).short))) : []));
    accessHint.textContent = some ? accessWords(access, agent.provider).hint : '';
  }

  /** Pedido pronto: preenche a caixa (e sobe o nível, se o pedido exigir). Você ainda confere antes de enviar. */
  function useQuick(order: QuickOrder): void {
    const agent = find(current);
    const levels = agent?.delivery?.access ?? [];
    input.value = input.value.trim() ? `${input.value.replace(/\s+$/, '')}\n${order.text}`.slice(0, TEXT_MAX) : order.text;
    if (order.needs && levels.includes(order.needs) && access !== order.needs) {
      access = order.needs;
      renderAccess(agent, levels);
    }
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  /** Biblioteca editável de modelos de fluxo: preencher ou copiar nunca envia sozinho. */
  function renderTemplates(): void {
    tplBox.hidden = !templatesOpen || input.hidden;
    if (tplBox.hidden) {
      tplBox.replaceChildren();
      return;
    }
    const insertPrompt = (text: string): void => {
      input.value = input.value.trim() ? `${input.value.replace(/\s+$/, '')}\n\n${text}`.slice(0, TEXT_MAX) : text.slice(0, TEXT_MAX);
      templatesOpen = false;
      tplNotice = '';
      renderTemplates();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    };
    const copyPrompt = async (text: string): Promise<void> => {
      try {
        await navigator.clipboard?.writeText(text);
        tplNotice = 'Modelo copiado. Nada foi enviado ao agente.';
      } catch {
        tplNotice = 'Não consegui copiar; use "Preencher" para colocar na caixa.';
      }
      renderTemplates();
    };

    const editing = editingTemplateId ? templates.find((t) => t.id === editingTemplateId) ?? null : null;
    if (editingTemplateId !== null) {
      const titleIn = el('input', { type: 'text', class: 'ag-search', value: editing?.title ?? '', placeholder: 'Título do modelo (ex.: Revisão)', 'aria-label': 'Título do modelo' });
      const promptIn = el('textarea', { class: 'ag-input ag-tpl-ta', rows: 3, placeholder: 'Texto pronto que entra na caixa de mensagem', 'aria-label': 'Texto do modelo' });
      promptIn.value = editing?.prompt ?? '';
      tplBox.replaceChildren(
        el('div', { class: 'ag-tpl-head' },
          el('strong', {}, editing ? 'Editar modelo' : 'Novo modelo'),
          el('button', { type: 'button', class: 'ag-pill', onclick: () => { editingTemplateId = null; renderTemplates(); } }, 'Voltar'),
        ),
        titleIn,
        promptIn,
        el('div', { class: 'ag-tpl-actions' },
          el('button', {
            type: 'button',
            class: 'ag-btn ag-primary',
            onclick: () => {
              const title = titleIn.value.trim();
              const prompt = promptIn.value.trim();
              if (!title || !prompt) { tplNotice = 'Preencha título e texto do modelo.'; renderTemplates(); return; }
              templates = upsertTemplate(templates, { id: editing?.id, title, prompt });
              saveTemplates(storage, templates);
              editingTemplateId = null;
              tplNotice = 'Modelo salvo.';
              renderTemplates();
            },
          }, 'Salvar'),
          editing ? el('button', {
            type: 'button',
            class: 'ag-btn ag-danger',
            onclick: () => {
              templates = removeTemplate(templates, editing.id);
              saveTemplates(storage, templates);
              editingTemplateId = null;
              tplNotice = 'Modelo removido.';
              renderTemplates();
            },
          }, 'Remover') : null,
        ),
        ...(tplNotice ? [el('p', { class: 'ag-note', role: 'status' }, tplNotice)] : []),
      );
      return;
    }

    tplBox.replaceChildren(
      el('div', { class: 'ag-tpl-head' },
        el('strong', {}, 'Modelos de fluxo'),
        el('div', { class: 'ag-tpl-head-btns' },
          el('button', { type: 'button', class: 'ag-pill', onclick: () => { editingTemplateId = ''; tplNotice = ''; renderTemplates(); } }, '+ Novo'),
          el('button', {
            type: 'button',
            class: 'ag-pill',
            onclick: () => { templates = resetTemplates(); saveTemplates(storage, templates); tplNotice = 'Modelos padrão restaurados.'; renderTemplates(); },
          }, 'Restaurar'),
          el('button', { type: 'button', class: 'ag-pill', onclick: () => { templatesOpen = false; renderTemplates(); } }, 'Fechar'),
        ),
      ),
      el('p', { class: 'ag-note' }, 'Preencher ou copiar nunca envia a mensagem sozinho.'),
      ...(tplNotice ? [el('p', { class: 'ag-note', role: 'status' }, tplNotice)] : []),
      el('div', { class: 'ag-tpl-list' }, ...templates.map((tpl) =>
        el('div', { class: 'ag-tpl-item' },
          el('div', { class: 'ag-tpl-meta' },
            el('strong', {}, tpl.title),
            tpl.summary ? el('span', {}, tpl.summary) : null,
          ),
          el('div', { class: 'ag-tpl-row' },
            el('button', { type: 'button', class: 'ag-pill', onclick: () => insertPrompt(tpl.prompt) }, 'Preencher'),
            el('button', { type: 'button', class: 'ag-pill', onclick: () => void copyPrompt(tpl.prompt) }, 'Copiar'),
            el('button', { type: 'button', class: 'ag-pill', onclick: () => { editingTemplateId = tpl.id; tplNotice = ''; renderTemplates(); } }, 'Editar'),
          ),
        ),
      )),
    );
  }

  function renderComposer(force = false): void {
    const agent = find(current);
    const opts: SendOption[] = agent ? sendOptions(agent) : [];
    const canCopy = opts.length > 0;
    const canOrig = canSendOriginal(agent);
    const canStop = !!agent && canInterrupt(agent);
    // Escolha do destino: nunca trocar de "sessão original" para "cópia" automaticamente.
    if (!userPickedTarget) {
      if (canOrig && !canCopy) sendTarget = 'original';
      else if (canCopy) sendTarget = 'copy';
    }
    const useOriginal = sendTarget === 'original' && (canOrig || (userPickedTarget && canCopy));
    const origLostWhileSelected = sendTarget === 'original' && !canOrig && userPickedTarget;
    const showComposerInput = canCopy || canOrig || origLostWhileSelected;
    const levels: InstructionAccess[] = !useOriginal && canCopy && agent?.delivery ? agent.delivery.access : [];
    const quick = !useOriginal && canCopy && agent ? quickOrders(agent) : [];
    const key = `${opts.map((o) => o.mode + o.label).join('|')}#${canOrig}#${sendTarget}#${userPickedTarget}#${canStop}#${agent ? `${agent.status}#${agent.provider}#${parentIdOf(agent) ?? ''}` : 'gone'}#${agent?.delivery?.via ?? ''}#${levels.join()}#${openApproval(agent)?.requestId ?? ''}#${quick.map((q) => q.label).join()}#${templatesOpen}`;
    if (key === optionsKey && !force) return;
    optionsKey = key;

    // Seletor explícito de destino quando ambos os canais existem (ou quando a ponte caiu com original selecionado).
    const showTargetSwitch = !!agent && !agent.demo && !parentIdOf(agent) && agent.status !== 'offline' && canCopy && (canOrig || origLostWhileSelected);
    targetRow.hidden = !showTargetSwitch;
    if (showTargetSwitch) {
      targetRow.replaceChildren(
        el('label', { class: 'ag-level' },
          el('input', {
            type: 'radio',
            name: 'ag-dest-target',
            value: 'copy',
            checked: sendTarget === 'copy',
            onchange: () => {
              sendTarget = 'copy';
              userPickedTarget = true;
              problem.hidden = true;
              renderComposer(true);
            },
          }),
          el('span', {}, 'Cópia da conversa'),
        ),
        el('label', { class: 'ag-level ag-level-orig' },
          el('input', {
            type: 'radio',
            name: 'ag-dest-target',
            value: 'original',
            checked: sendTarget === 'original',
            onchange: () => {
              sendTarget = 'original';
              userPickedTarget = true;
              problem.hidden = true;
              renderComposer(true);
            },
          }),
          el('span', {}, canOrig ? 'Sessão original' : 'Sessão original (indisponível)'),
        ),
      );
    } else {
      targetRow.replaceChildren();
    }

    if (useOriginal) {
      destBox.hidden = false;
      destBox.className = origLostWhileSelected ? 'ag-dest ag-dest-copy' : 'ag-dest ag-dest-original';
      destBox.textContent = origLostWhileSelected
        ? 'Destino: sessão original (ponte indisponível · não foi trocado para cópia)'
        : 'Destino: sessão original (pelo plugin/ponte · vai direto ao terminal)';
    } else {
      const dest = agent ? destinationBadge(agent) : null;
      destBox.hidden = !dest;
      destBox.className = dest ? `ag-dest ag-dest-${dest.tone}` : 'ag-dest';
      destBox.textContent = dest ? dest.label : '';
    }

    sessView.classList.toggle('ag-can-send', showComposerInput);
    input.hidden = !showComposerInput;
    input.maxLength = useOriginal ? ORIGINAL_TEXT_MAX : TEXT_MAX;
    input.placeholder = useOriginal
      ? 'Mensagem para a sessão original (Ctrl+Enter envia · sem reenvio automático)'
      : 'Escreva o que você quer deste agente (Ctrl+Enter envia)';
    chips.hidden = !showComposerInput;
    chips.replaceChildren(
      ...quick.map((order) => el('button', { type: 'button', class: 'ag-pill', title: order.text, onclick: () => useQuick(order) }, order.label)),
      ...(showComposerInput ? [el('button', {
        type: 'button',
        class: 'ag-pill ag-pill-tpl',
        'aria-expanded': String(templatesOpen),
        onclick: () => { templatesOpen = !templatesOpen; editingTemplateId = null; tplNotice = ''; renderTemplates(); renderComposer(true); },
      }, templatesOpen ? 'Modelos ▴' : 'Modelos ▾')] : []),
    );
    renderTemplates();
    // Nível de acesso: só para agente real via cópia/central.
    if (levels.length && !levels.includes(access)) access = levels[0] as InstructionAccess;
    renderAccess(agent, levels);

    if (useOriginal) {
      route.hidden = false;
      route.textContent = origLostWhileSelected
        ? 'A ponte da sessão original não responde agora. O destino continua travado na sessão original (não troca para cópia sozinho). Aguarde a ponte voltar ou selecione Cópia da conversa acima.'
        : 'Vai para a sessão original pelo plugin/ponte (até 6.000 caracteres). Acompanhe o recibo abaixo; em caso de dúvida, confira o terminal original — nada é reenviado sozinho.';
    } else {
      const note = canCopy && agent ? routeNote(agent) : '';
      const brief = note && agent ? routeBrief(agent) : '';
      route.hidden = !note;
      // Aviso longo cabe em uma linha; o botão "?" abre o texto inteiro.
      if (!brief) route.textContent = note;
      else route.replaceChildren(routeOpen ? note : brief, ' ', el('button', {
        type: 'button', class: 'ag-more', 'aria-expanded': String(routeOpen), 'aria-label': routeOpen ? 'Mostrar menos' : 'Saber mais sobre a cópia da conversa',
        onclick: () => { routeOpen = !routeOpen; renderComposer(true); },
      }, routeOpen ? 'menos' : '?'));
    }

    const buttons: HTMLElement[] = [];
    if (useOriginal) {
      buttons.push(el('button', {
        type: 'button',
        class: 'ag-btn ag-primary ag-orig-send',
        disabled: !canOrig,
        onclick: () => void sendOriginalText(),
      }, 'Enviar à sessão original'));
    } else {
      buttons.push(...opts.map((o, i) => el('button', { type: 'button', class: i === 0 ? 'ag-btn ag-primary' : 'ag-btn', onclick: () => void sendText(o.mode) }, o.label)));
    }
    if (canStop) buttons.push(el('button', { type: 'button', class: 'ag-btn ag-danger', onclick: (event) => stop(event.currentTarget as HTMLButtonElement) }, 'Interromper'));
    sendRow.replaceChildren(...buttons);
    why.hidden = showComposerInput;
    why.textContent = showComposerInput ? '' : agent ? whyNoSend(agent) : 'Este agente não está mais ativo.';
    if (!showComposerInput || useOriginal) setRef(undefined);
  }

  function setRef(seq: number | undefined, text = ''): void {
    refSeq = seq;
    refBox.hidden = seq === undefined;
    if (seq === undefined) return;
    refBox.replaceChildren(el('span', {}, `Sobre esta etapa: ${cut(text.replace(/\s+/g, ' '), 90) || `nº ${seq}`}`), el('button', { type: 'button', class: 'ag-x', 'aria-label': 'Tirar a referência à etapa', onclick: () => setRef(undefined) }, '×'));
    input.focus();
  }

  async function checkOriginalReceiptOnce(entry: SentOriginal): Promise<void> {
    if (!options.original || entry.checking) return;
    entry.checking = true;
    entry.checkNote = undefined;
    renderReceipts();
    try {
      entry.receipt = await options.original.getReceipt(entry.id);
    } catch (err) {
      entry.checkNote = err instanceof Error && err.message ? err.message : 'Não consegui consultar o recibo.';
    } finally {
      entry.checking = false;
      renderReceipts();
    }
  }

  function trackOriginal(entry: SentOriginal): void {
    let tries = 0;
    const step = async (): Promise<void> => {
      if (current !== entry.agentId || ORIGINAL_FINAL_STATES.includes(entry.receipt.state) || ++tries > 90) return;
      try {
        if (!options.original) return;
        entry.receipt = await options.original.getReceipt(entry.id);
        entry.checkNote = undefined;
        if (current === entry.agentId) renderReceipts();
      } catch {
        // Falha de leitura do recibo: tenta consultar de novo sem reenviar a mensagem.
      }
      if (!ORIGINAL_FINAL_STATES.includes(entry.receipt.state)) {
        window.setTimeout(() => void step(), tries < 20 ? 1500 : 3000);
      }
    };
    window.setTimeout(() => void step(), 1500);
  }

  async function sendOriginalText(): Promise<void> {
    const channel = options.original;
    const agent = find(current);
    if (!channel || !agent) return;
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    if (text.length > ORIGINAL_TEXT_MAX) {
      problem.hidden = false;
      problem.textContent = `A sessão original aceita até ${ORIGINAL_TEXT_MAX} caracteres (você digitou ${text.length}). Nada foi enviado.`;
      return;
    }
    problem.hidden = true;
    sendRow.querySelectorAll('button').forEach((b) => (b.disabled = true));
    // Reutiliza o mesmo UUID só se o usuário clicar manualmente de novo após queda de rede com o mesmo texto.
    const same = origRetry && origRetry.agentId === agent.id && origRetry.text === text;
    const id = same ? origRetry!.id : newId();
    origRetry = { id, agentId: agent.id, text };
    try {
      const receipt = await channel.sendMessage(id, agent.id, text);
      origRetry = null;
      if (current !== agent.id) return;
      const entry: SentOriginal = {
        id: receipt.id,
        agentId: agent.id,
        label: `Sessão original · “${cut(text.replace(/\s+/g, ' '), 54)}”`,
        receipt,
      };
      const existing = sentOriginal.findIndex((s) => s.id === receipt.id);
      if (existing >= 0) sentOriginal[existing] = entry;
      else sentOriginal.unshift(entry);
      input.value = '';
      renderReceipts();
      if (!ORIGINAL_FINAL_STATES.includes(receipt.state)) trackOriginal(entry);
    } catch (err) {
      // Nunca trocar o destino para cópia em caso de falha!
      if (err instanceof Error && 'status' in err && Number((err as { status?: unknown }).status) !== 0) {
        origRetry = null;
      }
      if (current === agent.id) {
        problem.hidden = false;
        problem.textContent = err instanceof Error && err.message
          ? err.message
          : 'Não consegui enviar à sessão original. Nada foi enviado à cópia nem reenviado sozinho.';
      }
    } finally {
      if (current === agent.id) renderComposer(true);
    }
  }

  function renderReceipts(): void {
    const origNodes = sentOriginal
      .filter((s) => s.agentId === current)
      .slice(0, 4)
      .map((s) => {
        const final = ORIGINAL_FINAL_STATES.includes(s.receipt.state);
        const tone = s.receipt.state === 'delivered'
          ? 'applied'
          : s.receipt.state === 'failed'
            ? 'failed'
            : s.receipt.state === 'expired' || s.receipt.state === 'unknown'
              ? 'unconfirmed'
              : 'open';
        const canRecheck = !final || s.receipt.state === 'unknown';
        return el('p', { class: `ag-receipt ag-r-${tone}${final ? '' : ' ag-r-open'}`, 'data-orig-receipt': s.id },
          el('span', { class: 'ag-r-what' }, s.label),
          el('strong', {}, ORIGINAL_RECEIPT_WORDS[s.receipt.state]),
          canRecheck
            ? el('button', {
              type: 'button',
              class: 'ag-pill ag-r-check',
              disabled: !!s.checking,
              onclick: () => void checkOriginalReceiptOnce(s),
            }, s.checking ? 'Conferindo…' : 'Conferir recibo')
            : null,
          s.checkNote ? el('span', { class: 'ag-r-why' }, s.checkNote) : null,
        );
      });
    const cmdNodes = sent.slice(0, 4).map((s) => {
      const final = FINAL_RECEIPT_STATES.includes(s.receipt.state);
      return el('p', { class: `ag-receipt ag-r-${s.receipt.state}${final ? '' : ' ag-r-open'}` },
        el('span', { class: 'ag-r-what' }, s.label), el('strong', {}, RECEIPT_WORDS[s.receipt.state] ?? s.receipt.state), s.receipt.reason ? el('span', { class: 'ag-r-why' }, cut(s.receipt.reason, 300)) : null);
    });
    receipts.replaceChildren(...origNodes, ...cmdNodes);
  }

  /** Ao vivo: a prévia do que o agente escreve e os últimos passos, até a resposta entrar na conversa. */
  function renderLive(): void {
    const open: string[] = [];
    const closed: string[] = [];
    for (const s of sent) (FINAL_RECEIPT_STATES.includes(s.receipt.state) ? closed : open).push(s.command.id);
    const view = current ? liveView(trail, Date.now(), open, closed) : null;
    const key = view ? `${view.commandId}|${view.steps.at(-1)?.seq ?? 0}|${view.draft.length}|${view.draft.slice(-24)}` : '';
    if (key === liveKey) return;
    liveKey = key;
    liveBox.hidden = !view;
    if (!view) {
      liveBox.replaceChildren();
      return;
    }
    const name = lastName || 'Agente';
    const pinned = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
    const liveParts: (HTMLElement | null)[] = [
      el('h3', { class: 'ag-live-head' }, el('span', { class: 'ag-live-dot', 'aria-hidden': 'true' }), 'Ao vivo'),
      ...view.steps.map((step) => el('div', { class: `ag-live-step ag-k-${step.kind.replace('.', '-')}` },
        el('span', { class: 'ag-who' }, liveStepTitle(step.kind, name)),
        el(step.kind === 'terminal' || step.kind === 'tool.result' ? 'pre' : 'p', { class: 'ag-text' }, cut(step.text, LIVE_STEP_TEXT)))),
      view.draft ? el('div', { class: 'ag-live-step ag-live-draft' }, el('span', { class: 'ag-who' }, `${name} está escrevendo`), el('p', { class: 'ag-text' }, view.draft.length > LONG_TEXT ? `…${view.draft.slice(-LONG_TEXT)}` : view.draft)) : null,
      el('p', { class: 'ag-live-foot' }, 'Ainda não é a resposta final. Ela entra na conversa acima quando o agente terminar.'),
    ];
    liveBox.replaceChildren(...liveParts.filter((node): node is HTMLElement => !!node));
    if (pinned) scroller.scrollTop = scroller.scrollHeight;
  }

  async function pullLive(): Promise<void> {
    const agentId = current;
    if (!agentId || !source.live || liveBusy || document.hidden) return;
    liveBusy = true;
    try {
      const res = await source.live(agentId, trail.next);
      if (current === agentId) trail = advanceTrail(trail, res);
    } catch {
      // Sem leitura agora: o que já estava na tela vence sozinho pelo prazo.
    } finally {
      liveBusy = false;
      if (current === agentId) renderLive();
    }
  }

  /** Instruções paradas: aparecem no alto da lista, com entregar de novo ou descartar. */
  function renderStuck(): void {
    stuckBox.hidden = !stuck.length && !stuckNote;
    if (stuckBox.hidden) {
      stuckBox.replaceChildren();
      return;
    }
    const act = async (item: QueuedInstruction, action: 'resume' | 'cancel'): Promise<void> => {
      if (!source.queueAct || stuckBusy) return;
      stuckBusy = true;
      renderStuck();
      try {
        const receipt = await source.queueAct(item.id, action);
        stuckNote = action === 'cancel' ? 'Instrução descartada. Nada foi enviado ao agente.'
          : receipt.state === 'rejected' || receipt.state === 'failed' ? `Não deu para entregar. ${receipt.reason ?? ''}`.trim()
          : 'Instrução entregue de novo. Acompanhe na conversa do agente.';
        stuck = stuck.filter((q) => q.id !== item.id);
      } catch (err) {
        stuckNote = `Não consegui ${action === 'cancel' ? 'descartar' : 'entregar'}. ${err instanceof Error && err.message && !/abort|fetch/i.test(err.message) ? err.message : 'A central não respondeu.'}`;
      } finally {
        stuckBusy = false;
        renderStuck();
        void pullStuck();
      }
    };
    const stuckParts: (HTMLElement | null)[] = [
      stuck.length ? el('h3', { class: 'ag-stuck-head' }, stuck.length === 1 ? '1 instrução ficou parada' : `${stuck.length} instruções ficaram paradas`) : null,
      stuck.length ? el('p', { class: 'ag-note' }, 'A central fechou antes de entregar. Nada foi repetido sozinho: você decide.') : null,
      ...stuck.map((item) => {
        const agent = find(item.agentId);
        return el('div', { class: 'ag-stuck-item' },
          el('p', { class: 'ag-stuck-text' }, el('strong', {}, agent?.name ?? 'Agente que saiu da lista'), ` · ${clock(item.at)}`, el('span', {}, cut(item.text.replace(/\s+/g, ' '), 160))),
          item.canResume ? null : el('p', { class: 'ag-hidden-note' }, 'Não dá para entregar de novo com segurança. Só descartar.'),
          el('div', { class: 'ag-stuck-row' },
            item.canResume ? el('button', { type: 'button', class: 'ag-btn ag-primary', disabled: stuckBusy, onclick: () => void act(item, 'resume') }, 'Entregar agora') : null,
            el('button', { type: 'button', class: 'ag-btn', disabled: stuckBusy, onclick: () => void act(item, 'cancel') }, 'Descartar')));
      }),
      stuckNote ? el('p', { class: 'ag-note', role: 'status' }, stuckNote) : null,
    ];
    stuckBox.replaceChildren(...stuckParts.filter((node): node is HTMLElement => !!node));
  }

  async function pullStuck(): Promise<void> {
    if (!source.queue || !isOpen || stuckBusy || document.hidden) return;
    try {
      const list = await source.queue();
      const key = (items: QueuedInstruction[]): string => items.map((q) => `${q.id}:${q.canResume}`).join();
      if (key(list) === key(stuck)) return;
      stuck = list;
      renderStuck();
    } catch {
      // Sem leitura agora: mantém o que estava.
    }
  }

  /** Vai para a conversa que responde, assim que ela aparece na lista. Os recibos em aberto vão junto. */
  function tryFollow(): void {
    if (!follow || !current || follow === current) return;
    if (!find(follow)) return;
    const target = follow;
    follow = null;
    openSession(target, { sent, access });
  }

  function track(entry: Sent): void {
    let tries = 0;
    const step = async (): Promise<void> => {
      if (current !== entry.home || FINAL_RECEIPT_STATES.includes(entry.receipt.state) || ++tries > RECEIPT_MAX_TRIES) return;
      try {
        entry.receipt = await source.receipt(entry.command.id);
        if (current === entry.home) {
          renderReceipts();
          renderLive();
          const answers = entry.receipt.continuedAs;
          if (answers && answers !== current) {
            follow = answers;
            tryFollow();
          }
        }
      } catch {
        // Falha de leitura do recibo: tenta de novo no próximo passo. O comando não é reenviado.
      }
      window.setTimeout(() => void step(), tries < RECEIPT_FAST_TRIES ? RECEIPT_POLL_MS : RECEIPT_SLOW_MS);
    };
    window.setTimeout(() => void step(), RECEIPT_POLL_MS);
  }

  async function deliver(command: Command, label: string): Promise<boolean> {
    const agentId = command.agentId;
    problem.hidden = true;
    sendRow.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      const receipt = await source.send(command);
      if (current !== agentId) return true;
      const entry: Sent = { command, label, receipt, home: agentId };
      sent.unshift(entry);
      renderReceipts();
      track(entry);
      void pull();
      void pullLive();
      return true;
    } catch (err) {
      if (current === agentId) {
        problem.hidden = false;
        problem.textContent = `Não consegui enviar. ${err instanceof Error && err.message && !/abort|fetch/i.test(err.message) ? err.message : 'A central não respondeu.'} Nada foi repetido: toque de novo para tentar.`;
      }
      return false;
    } finally {
      if (current === agentId) sendRow.querySelectorAll('button').forEach((b) => (b.disabled = false));
    }
  }

  async function sendText(mode: SendOption['mode']): Promise<void> {
    const text = input.value.trim();
    const agent = find(current);
    if (!agent) return;
    if (!text) {
      input.focus();
      return;
    }
    // Mesma instrução depois de uma falha: reaproveita o id, para a central nunca aplicar duas vezes.
    const level = agent.delivery ? access : undefined;
    const same = retry && retry.text === text && retry.mode === mode && retry.refSeq === refSeq && retry.agentId === agent.id && retry.access === level;
    const command: Command = same && retry ? retry : { id: newId(), type: 'instruction.send', agentId: agent.id, mode, text, ...(refSeq !== undefined ? { refSeq } : {}), ...(level ? { access: level } : {}) };
    retry = command;
    const tag = level ? ACCESS_WORDS[level].tag : '';
    if (await deliver(command, `“${cut(text.replace(/\s+/g, ' '), 60)}”${tag ? ` (${tag})` : ''}`)) {
      retry = null;
      if (current === agent.id) {
        input.value = '';
        setRef(undefined);
      }
    }
  }

  function stop(button: HTMLButtonElement): void {
    const agent = find(current);
    if (!agent) return;
    if (Date.now() > stopArmed) {
      stopArmed = Date.now() + 4000;
      button.textContent = 'Confirmar: interromper agora';
      window.setTimeout(() => { if (button.isConnected) button.textContent = 'Interromper'; }, 4000);
      return;
    }
    stopArmed = 0;
    void deliver({ id: newId(), type: 'session.interrupt', agentId: agent.id }, 'Interromper');
  }

  // ---------- linha do tempo ----------
  function eventNode(ev: TimelineEvent): HTMLElement {
    const name = lastName || 'Agente';
    let who = '';
    const parts: Child[] = [];
    const body = (text: string | undefined, tag: 'p' | 'pre' = 'p'): void => {
      if (!text) return;
      if (text.length <= LONG_TEXT) {
        parts.push(el(tag, { class: 'ag-text' }, text));
        return;
      }
      const node = el(tag, { class: 'ag-text' }, `${text.slice(0, LONG_TEXT)}…`);
      const more = el('button', { type: 'button', class: 'ag-more', onclick: () => { node.textContent = text; more.remove(); } }, 'Mostrar tudo');
      parts.push(node, more);
    };
    switch (ev.kind) {
      case 'message.user': who = 'Você pediu'; body(ev.text); break;
      case 'message.agent': who = `${name} disse`; body(ev.text); break;
      case 'tool.call': who = `Usou: ${ev.tool?.name ?? 'ferramenta'}`; body(ev.tool?.summary ?? ev.text); break;
      case 'tool.result':
        who = `Resultado${ev.tool?.name ? ` de ${ev.tool.name}` : ''}${ev.tool?.ok === false ? ': deu erro' : ev.tool?.ok ? ': deu certo' : ''}`;
        body(ev.tool?.summary ?? ev.text);
        break;
      case 'file.change':
        who = 'Alterou arquivo';
        parts.push(el('p', { class: 'ag-text ag-file' }, ev.file?.path ?? ev.text ?? '', ev.file && (ev.file.added !== undefined || ev.file.removed !== undefined) ? el('span', { class: 'ag-diff' }, ` +${ev.file.added ?? 0} −${ev.file.removed ?? 0}`) : null));
        break;
      case 'terminal': who = 'Terminal'; body(ev.text, 'pre'); break;
      case 'approval.requested': who = 'Pediu sua aprovação'; body(ev.text); break;
      case 'approval.resolved': who = 'Aprovação resolvida'; body(ev.text); break;
      case 'command.receipt':
        who = 'Sua instrução';
        body([ev.receipt ? RECEIPT_WORDS[ev.receipt.state] ?? ev.receipt.state : '', ev.receipt?.reason ?? ev.text ?? ''].filter(Boolean).join('. '));
        break;
      case 'status': who = `Estado: ${ev.status ? STATUS_WORDS[ev.status] ?? ev.status : ev.text ?? ''}`; break;
      case 'error': who = 'Erro'; body(ev.text); break;
      default: who = String(ev.kind); body(ev.text);
    }
    if (ev.tool?.durationMs !== undefined) who += ` (${ev.tool.durationMs < 1000 ? `${ev.tool.durationMs} ms` : `${(ev.tool.durationMs / 1000).toFixed(1)} s`})`;
    const plain = [who, ev.text, ev.tool?.name, ev.tool?.summary, ev.file?.path].filter(Boolean).join(' ');
    const quotable = ev.kind !== 'status' && ev.kind !== 'command.receipt';
    return el('li', { class: `ag-ev ag-k-${ev.kind.replace('.', '-')}`, 'data-find': plain.toLowerCase(), 'data-kind': ev.kind },
      el('div', { class: 'ag-ev-head' }, el('span', { class: 'ag-who' }, who), el('time', {}, clock(ev.at))),
      ...parts,
      ev.redacted ? el('p', { class: 'ag-hidden-note' }, 'Uma parte foi ocultada por segurança.') : null,
      quotable ? el('button', { type: 'button', class: 'ag-quote', onclick: () => setRef(ev.seq, ev.text ?? ev.tool?.summary ?? ev.file?.path ?? who) }, 'Comentar esta etapa') : null);
  }

  function applyFilter(): void {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const node of feed.children as HTMLCollectionOf<HTMLElement>) {
      const hit = (!q || (node.dataset.find ?? '').includes(q)) && inFeedFilter(node.dataset.kind as TimelineEvent['kind'], feedFilter);
      node.hidden = !hit;
      if (hit) shown += 1;
    }
    counter.textContent = q || feedFilter !== 'all' ? `${shown} de ${feed.children.length}` : '';
  }

  function setFilter(filter: FeedFilter): void {
    feedFilter = filter;
    for (const button of filterRow.children) button.setAttribute('aria-pressed', String((button as HTMLElement).dataset.filter === filter));
    applyFilter();
    scroller.scrollTop = scroller.scrollHeight;
  }

  async function pull(): Promise<void> {
    const agentId = current;
    if (!agentId || pulling || document.hidden) return;
    pulling = true;
    try {
      for (let round = 0; round < 20 && current === agentId; round++) {
        const res = await source.timeline(agentId, next, 200);
        if (current !== agentId) return;
        if (res.reset) {
          feed.replaceChildren();
          lastSeq = 0;
          total = 0;
        }
        const fresh = (Array.isArray(res.events) ? res.events : []).filter((ev) => ev.seq > lastSeq);
        if (fresh.length) {
          const pinned = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
          feed.append(...fresh.map(eventNode));
          lastSeq = fresh[fresh.length - 1].seq;
          total += fresh.length;
          while (feed.children.length > MAX_NODES) feed.firstElementChild?.remove();
          if (search.value || feedFilter !== 'all') applyFilter();
          if (pinned) scroller.scrollTop = scroller.scrollHeight;
        }
        next = res.next;
        empty.hidden = total > 0;
        empty.textContent = 'Ainda não há nada registrado para este agente.';
        if (!res.more) break;
      }
    } catch {
      if (current === agentId && total === 0) {
        empty.hidden = false;
        empty.textContent = 'Não consegui carregar a conversa. Tentando de novo…';
      }
    } finally {
      pulling = false;
    }
  }

  function openSession(agentId: string, carry?: { sent: Sent[]; access: InstructionAccess }): void {
    current = agentId;
    next = 0; lastSeq = 0; total = 0; retry = null; origRetry = null; optionsKey = ''; stopArmed = 0; follow = null; approvalKey = ''; origKey = ''; origNotice = ''; socialKey = ''; socialOpen = false;
    sendTarget = 'copy';
    userPickedTarget = false;
    // Abrir um agente à mão começa do zero, no nível mais contido. Seguir a conversa que responde mantém os recibos.
    sent = carry?.sent ?? [];
    for (const entry of sent) entry.home = agentId;
    access = carry?.access ?? 'talk';
    lastName = find(agentId)?.name ?? '';
    trail = emptyTrail();
    renderLive();
    feed.replaceChildren();
    empty.hidden = false;
    empty.textContent = 'Carregando a conversa…';
    input.value = ''; search.value = ''; counter.textContent = ''; problem.hidden = true;
    // Seguir a conversa que responde mantém o filtro; abrir à mão volta a mostrar tudo.
    if (!carry && feedFilter !== 'all') setFilter('all');
    refSeq = undefined;
    refBox.hidden = true;
    renderReceipts(); renderOriginalRequests(true); renderApproval(); renderSessionHead(); renderComposer(true);
    listView.hidden = true;
    sessView.hidden = false;
    options.onFocus(agentId);
    clearInterval(timer);
    timer = window.setInterval(() => { void pull(); void pullLive(); renderApproval(); renderOriginalRequests(); }, TIMELINE_POLL_MS);
    void options.original?.refresh();
    void pull();
    void pullLive();
    // Clicou no agente, já sai escrevendo. No toque, não: o teclado taparia a conversa.
    const typing = !input.hidden && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    (typing ? input : sessView.querySelector<HTMLElement>('.ag-back'))?.focus();
  }

  function showList(): void {
    const from = current;
    current = null;
    clearInterval(timer);
    sessView.hidden = true;
    listView.hidden = false;
    renderList();
    options.onFocus(null);
    (from ? listBody.querySelector<HTMLElement>(`[data-agent="${CSS.escape(from)}"]`) : null)?.focus();
  }

  const api: AgentPanel = {
    open(agentId) {
      isOpen = true;
      drawer.hidden = false;
      document.body.classList.add('ag-open');
      if (agentId) openSession(agentId);
      else if (current) sessView.querySelector<HTMLElement>('.ag-back')?.focus();
      else {
        renderList();
        listView.querySelector<HTMLElement>('.ag-x')?.focus();
      }
      renderLauncher();
      clearInterval(stuckTimer);
      stuckTimer = window.setInterval(() => void pullStuck(), QUEUE_POLL_MS);
      void pullStuck();
    },
    openSearch() {
      isOpen = true;
      drawer.hidden = false;
      document.body.classList.add('ag-open');
      if (current) showList();
      else renderList();
      renderLauncher();
      clearInterval(stuckTimer);
      stuckTimer = window.setInterval(() => void pullStuck(), QUEUE_POLL_MS);
      void pullStuck();
      listSearch.focus();
      listSearch.select();
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      clearInterval(stuckTimer);
      stuckNote = '';
      drawer.hidden = true;
      document.body.classList.remove('ag-open');
      if (current) {
        current = null;
        clearInterval(timer);
        sessView.hidden = true;
        listView.hidden = false;
        options.onFocus(null);
      }
      renderLauncher();
      launcher.focus();
    },
  };

  source.subscribe(() => {
    renderLauncher();
    if (!isOpen) return;
    if (current) {
      tryFollow();
      renderOriginalRequests();
      renderApproval();
      renderSessionHead();
      renderComposer();
    } else {
      renderList();
      if (stuck.length) renderStuck();
    }
  });
  options.terminal?.subscribe(() => {
    if (isOpen && current) renderSessionHead();
  });
  options.original?.subscribe(() => {
    renderLauncher();
    if (!isOpen) return;
    if (current) {
      renderOriginalRequests();
      renderComposer();
    } else {
      renderList();
    }
  });
  options.place?.subscribe(() => {
    if (!isOpen) return;
    if (current) renderPlace();
    else renderList();
  });
  document.addEventListener('visibilitychange', () => { void pull(); void pullLive(); void pullStuck(); });
  renderLauncher();
  return api;
}
