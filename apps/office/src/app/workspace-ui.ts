/**
 * Barra de status/atenção, fila de atenção, faixa inferior de Atividade ao vivo,
 * notificações nativas e painel de Ajuda ("?"). Tudo com prefixo ws- para conviver com o editor e a gaveta.
 */
import './workspace.css';
import type { AgentSnapshot, QuotaAccount } from '@aioffice3/protocol';
import type { AgentsSource, EditorAgent, ReplayInfo, RoomInfo } from './contracts.ts';
import type { DesktopBridge } from './desktop.ts';
import { STATUS_WORDS, clock, parentIdOf, providerName, since } from '../agents/words.ts';
import { formatClockFull, formatClockShort, type ReplayFrame } from './history-model.ts';
import { createHistoryUi, type HistoryTab } from './history-ui.ts';
import { createSettingsDialog, type SettingsTab } from './settings-ui.ts';
import {
  MAX_ACTIVITY_ENTRIES,
  buildAttentionQueue,
  buildProjectSummaries,
  computeTopCounters,
  detectNotifyEvents,
  diffActivityEvents,
  type ActivityCategory,
  type ActivityEntry,
  type AgentSignature,
  type AttentionItem,
} from './workspace-model.ts';

export interface WorkspaceUiOptions {
  source: AgentsSource;
  slot: HTMLElement;
  link: 'hub' | 'local';
  /** Versão da central que respondeu, para a aba Sobre das Configurações. */
  hubVersion?: string;
  desktop?: DesktopBridge | null;
  floorRooms?: () => readonly RoomInfo[];
  onOpenAgent(agentId: string): void;
  onFocusAgent(agentId: string): void;
  onOpenSearch?: () => void;
  onOpenCharacters?: () => void;
  /** Abre o painel de acesso pelo celular; ausente sem central. */
  onOpenPhone?: () => void;
  renderSceneSettings?: (host: HTMLElement, section: 'appearance' | 'season' | 'sound') => void;
  onReplayAgents?: (agents: EditorAgent[] | null, how?: ReplayInfo) => void;
  /** Quadro bruto do replay (ou `null` ao voltar ao vivo), para sincronizar listas e salas do topo. */
  onReplayFrame?: (frame: ReplayFrame | null, how?: ReplayInfo) => void;
  /** Leitura ao vivo separada do replay, usada pelo quadro de integrações em Configurações. */
  liveAgents?: () => readonly AgentSnapshot[];
  liveStale?: () => boolean;
  quotas?: () => readonly QuotaAccount[];
  quotasNow?: () => number;
}

export interface WorkspaceUi {
  openAttention(): void;
  openProjects(): void;
  openActivity(): void;
  openHistory(tab?: HistoryTab): void;
  openSettings(tab?: SettingsTab): void;
  openHelp(): void;
  closeAll(): void;
}

type Attr = string | number | boolean | undefined | ((event: Event) => void);
type Child = Node | string | null | undefined | false;

const NOTIFY_PREF_KEY = 'aioffice.notify.enabled.v1';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, Attr> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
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

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function loadNotifyPref(): boolean {
  try {
    return localStorage.getItem(NOTIFY_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

function saveNotifyPref(on: boolean): void {
  try {
    localStorage.setItem(NOTIFY_PREF_KEY, on ? '1' : '0');
  } catch {
    // Sem armazenamento disponível.
  }
}

const ATTENTION_LABEL: Record<AttentionItem['kind'], string> = {
  approval: 'Aprovação',
  waiting: 'Resposta',
  long_shell: 'Comando longo',
};

const FEED_FILTERS: { key: 'all' | ActivityCategory; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'attention', label: 'Atenção' },
  { key: 'work', label: 'Trabalho' },
  { key: 'done', label: 'Concluídos' },
];

export function mountWorkspaceUi(options: WorkspaceUiOptions): WorkspaceUi {
  const { source } = options;

  let attnOpen = false;
  let attnTab: 'queue' | 'projects' = 'queue';
  let selectedProject = '';
  let feedOpen = false;
  let helpOpen = false;
  let feedFilter: 'all' | ActivityCategory = 'all';
  let unreadFeed = 0;
  let activitySeq = 0;
  let activity: ActivityEntry[] = [];
  let prevMap: Map<string, AgentSignature> = new Map();
  // Estado separado para o Replay (D11): preserva Atividade e avisos ao vivo intactos ao voltar ao vivo.
  let replayActive = false;
  let replayAt: number | null = null;
  let replayLabel = '';
  let replayUnread = 0;
  let replayActivitySeq = 0;
  let replayActivity: ActivityEntry[] = [];
  let replayPrevMap: Map<string, AgentSignature> = new Map();
  let attnCursor = 0;
  let notifyOn = loadNotifyPref();
  const notified = new Set<string>();
  let toastTimer = 0;

  // ---------- botões na barra superior ----------
  const connDot = el('span', { class: 'ws-conn-dot ws-conn-hub', 'aria-hidden': 'true' });
  const workPill = el('span', { class: 'ws-stat ws-stat-work' });
  const shellPill = el('span', { class: 'ws-stat ws-stat-shell', hidden: true });
  const subPill = el('span', { class: 'ws-stat ws-stat-sub', hidden: true });
  const attnBadge = el('span', { class: 'ws-badge' }, '0');
  const attnText = el('span', { class: 'ws-word' }, 'Precisam');
  const attnBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-attn-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Status da central, fila de atenção, central por projeto e contadores do escritório',
      onclick: () => (attnOpen ? closeAttention() : openAttention()),
    },
    connDot,
    attnBadge,
    attnText,
    workPill,
    shellPill,
    subPill,
  );

  const feedDot = el('span', { class: 'ws-dot', hidden: true });
  const feedBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-feed-btn',
      'aria-expanded': 'false',
      'aria-label': 'Atividade ao vivo',
      title: 'Mostrar ou esconder o fluxo de atividade ao vivo',
      onclick: () => (feedOpen ? closeActivity() : openActivity()),
    },
    el('span', { class: 'ws-word' }, 'Atividade'),
    el('span', { class: 'ws-short', 'aria-hidden': 'true' }, 'Ativ.'),
    feedDot,
  );

  const histReplayDot = el('span', { class: 'ws-dot ws-dot-replay', hidden: true }, '▶');
  const histBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-hist-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-label': 'Histórico de 7 dias, Meu dia e Replay',
      title: 'Histórico de sessões (7 dias), Meu dia e Replay do escritório',
      onclick: () => (history.isOpen() ? history.close() : openHistory()),
    },
    el('span', { class: 'ws-word' }, 'Histórico'),
    el('span', { class: 'ws-short', 'aria-hidden': 'true' }, 'Hist.'),
    el('span', { class: 'ws-tiny', 'aria-hidden': 'true' }, '◷'),
    histReplayDot,
  );

  const settingsBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-icon-btn ws-set-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-label': 'Configurações',
      title: 'Configurações (avisos, extensão do Chrome, ferramentas e sobre)',
      onclick: () => (settings.isOpen() ? settings.close() : openSettings()),
    },
    '⚙',
  );

  const helpBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-icon-btn ws-help-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-label': 'Ajuda e atalhos',
      title: 'Ajuda, legenda de estados e atalhos (?)',
      onclick: () => (helpOpen ? closeHelp() : openHelp()),
    },
    '?',
  );

  options.slot.append(attnBtn, feedBtn, histBtn, settingsBtn, helpBtn);

  // ---------- toast curto (avisos na tela) ----------
  const toastEl = el('div', { class: 'ws-toast', role: 'status', 'aria-live': 'polite', hidden: true });
  document.body.append(toastEl);

  function showToast(title: string, body: string): void {
    toastEl.replaceChildren(el('strong', {}, title), el('span', {}, body));
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 5000);
  }

  // ---------- diálogo: Histórico (7 dias), Meu dia e Replay (D09–D11) ----------
  const history = createHistoryUi({
    link: options.link,
    floorRooms: options.floorRooms,
    onOpenAgent: options.onOpenAgent,
    onReplayAgents: options.onReplayAgents,
    onReplayFrame: (frame, how) => {
      if (frame) {
        replayActive = true;
        replayAt = how?.at ?? frame.at;
      } else {
        replayActive = false;
        replayAt = null;
        replayLabel = '';
        replayUnread = 0;
        replayActivity = [];
        replayPrevMap = new Map();
      }
      options.onReplayFrame?.(frame, how);
      renderTopAndAttention();
      renderFeed();
      settings.refresh();
    },
    onReplayStateChange: (active, label) => {
      replayActive = active;
      replayLabel = active ? (label ?? '') : '';
      if (!active) {
        replayAt = null;
        replayUnread = 0;
        replayActivity = [];
        replayPrevMap = new Map();
      }
      histReplayDot.hidden = !active;
      histBtn.classList.toggle('ws-has-attn', active);
      histBtn.title = active
        ? `Replay ativo (${label ?? ''}) — clique para trocar o dia ou voltar ao vivo`
        : 'Histórico de sessões (7 dias), Meu dia e Replay do escritório';
    },
    onClose: () => histBtn.setAttribute('aria-expanded', 'false'),
  });

  // ---------- diálogo unificado: Configurações (D05, D07, D08, A11, D13) ----------
  const settings = createSettingsDialog({
    link: options.link,
    hubVersion: options.hubVersion,
    agents: () => (options.liveAgents ? options.liveAgents() : source.list()),
    stale: () => (options.liveStale ? options.liveStale() : source.stale()),
    isReplaying: () => replayActive,
    quotas: options.quotas,
    quotasNow: options.quotasNow,
    desktop: options.desktop,
    notifyEnabled: () => notifyOn,
    toggleNotify: () => toggleNotify(),
    onTestNotify: () => {
      showToast('Aviso de teste do AiOffice', 'Os avisos na tela estão ativos.');
      if (notifyOn && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('AiOffice · Aviso de teste', { body: 'As notificações do sistema estão funcionando.' });
        } catch {
          // Alguns ambientes bloqueiam notificações em foco.
        }
      }
    },
    onOpenCharacters: options.onOpenCharacters,
    onOpenPhone: options.onOpenPhone,
    renderSceneSettings: options.renderSceneSettings,
    onClose: () => settingsBtn.setAttribute('aria-expanded', 'false'),
  });

  // ---------- cartão: Fila de Atenção + Central de Trabalho por Projeto (D04) ----------
  const attnMeta = el('p', { class: 'ws-meta' });
  const attnTabsRow = el('div', { class: 'ws-tabs', role: 'tablist', 'aria-label': 'Visões de acompanhamento' });
  const attnNextBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-action ws-primary',
      onclick: () => jumpNextAttention(),
    },
    'Ir ao próximo',
  );
  const notifyBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-action',
      onclick: () => void toggleNotify(),
    },
    'Avisos: desligados',
  );
  const attnActions = el('div', { class: 'ws-actions' }, attnNextBtn, notifyBtn);
  const attnList = el('div', { class: 'ws-list' });
  const attnCard = el(
    'aside',
    { class: 'ws-card ws-attn-card', role: 'dialog', 'aria-label': 'Fila de atenção e central de trabalho', hidden: true },
    el(
      'header',
      { class: 'ws-head' },
      el('h2', {}, 'Central de trabalho'),
      el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Fechar central de trabalho', onclick: () => closeAttention() }, '×'),
    ),
    attnTabsRow,
    attnMeta,
    attnActions,
    attnList,
  );
  document.body.append(attnCard);

  // ---------- faixa inferior: Atividade ao vivo ----------
  const feedFilterRow = el(
    'div',
    { class: 'ws-filters', role: 'group', 'aria-label': 'Filtrar atividade' },
    ...FEED_FILTERS.map((f) =>
      el(
        'button',
        {
          type: 'button',
          class: 'ws-pill',
          'data-cat': f.key,
          'aria-pressed': String(f.key === feedFilter),
          onclick: () => setFeedFilter(f.key),
        },
        f.label,
      ),
    ),
  );
  const feedBody = el('ol', { class: 'ws-feed-list', 'aria-label': 'Atividade recente do escritório' });
  const feedBar = el(
    'section',
    { class: 'ws-feed', 'aria-label': 'Atividade ao vivo', hidden: true },
    el(
      'header',
      { class: 'ws-feed-head' },
      el('strong', {}, 'Atividade'),
      feedFilterRow,
      el(
        'button',
        {
          type: 'button',
          class: 'ws-x',
          'aria-label': 'Recolher atividade',
          onclick: () => closeActivity(),
        },
        '×',
      ),
    ),
    feedBody,
  );
  document.body.append(feedBar);

  // ---------- diálogo: Ajuda ("?") ----------
  const helpDialog = el(
    'aside',
    { class: 'ws-card ws-help-card', role: 'dialog', 'aria-label': 'Ajuda do AiOffice', hidden: true },
    el(
      'header',
      { class: 'ws-head' },
      el('h2', {}, 'Ajuda rápida'),
      el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Fechar ajuda', onclick: () => closeHelp() }, '×'),
    ),
    el(
      'div',
      { class: 'ws-help-body' },
      el(
        'section',
        { class: 'ws-help-sec' },
        el('h3', {}, 'O que os bonecos mostram'),
        el(
          'ul',
          { class: 'ws-help-list' },
          el('li', {}, el('strong', {}, 'Trabalhando: '), 'na mesa, digitando uma resposta ou rodando ferramentas.'),
          el('li', {}, el('strong', {}, 'Precisa de você: '), 'mão levantada esperando permissão, pergunta ou decisão sua.'),
          el('li', {}, el('strong', {}, 'Esperando comando: '), 'ampulheta no início, depois pipoca, braços cruzados (3 min), teia (10 min) e cochilo (25 min).'),
          el('li', {}, el('strong', {}, 'Concluído / Livre: '), 'terminou a tarefa e circula pelas áreas comuns ou espera novo pedido.'),
        ),
      ),
      el(
        'section',
        { class: 'ws-help-sec' },
        el('h3', {}, 'Permissões e limites'),
        el(
          'ul',
          { class: 'ws-help-list' },
          el('li', {}, el('strong', {}, 'Só conversar: '), 'responde sem alterar arquivos nem rodar comandos.'),
          el('li', {}, el('strong', {}, 'Editar arquivos: '), 'pode propor e aplicar alterações dentro da pasta do projeto.'),
          el('li', {}, el('strong', {}, 'Rodar comandos: '), 'exige sua aprovação explícita no cartão antes de executar.'),
          el('li', {}, el('strong', {}, 'Codex: '), 'permanece em modo só conversa enquanto não há controle fino por comando.'),
        ),
      ),
      el(
        'section',
        { class: 'ws-help-sec' },
        el('h3', {}, 'Atalhos de teclado'),
        el(
          'dl',
          { class: 'ws-keys' },
          el('dt', {}, el('kbd', {}, '/')), el('dd', {}, 'Abrir a lista de agentes e focar a busca'),
          el('dt', {}, el('kbd', {}, '?')), el('dd', {}, 'Abrir ou fechar esta ajuda'),
          el('dt', {}, el('kbd', {}, 'Esc')), el('dd', {}, 'Fechar o painel ou cartão aberto'),
          el('dt', {}, el('kbd', {}, 'Ctrl+Enter')), el('dd', {}, 'Enviar a instrução escrita na gaveta do agente'),
          el('dt', {}, el('kbd', {}, 'Ctrl+Z / Ctrl+Y')), el('dd', {}, 'Desfazer ou refazer no editor 3D'),
          el('dt', {}, el('kbd', {}, 'R')), el('dd', {}, 'Girar o móvel selecionado no editor 3D'),
        ),
      ),
      el(
        'section',
        { class: 'ws-help-sec' },
        el('h3', {}, 'Cotas e quadro de parede'),
        el('p', {}, 'O botão Cotas na barra superior e o quadro dentro do escritório 3D mostram o uso das contas conectadas (janelas de 5h e semanal) e há quanto tempo a leitura foi feita.'),
      ),
    ),
  );
  document.body.append(helpDialog);

  function updateNotifyButton(): void {
    const supported = typeof Notification !== 'undefined';
    if (!supported) {
      notifyBtn.textContent = 'Avisos indisponíveis';
      notifyBtn.disabled = true;
      return;
    }
    if (Notification.permission === 'denied') {
      notifyBtn.textContent = 'Avisos bloqueados';
      notifyBtn.disabled = true;
      return;
    }
    notifyBtn.disabled = false;
    notifyBtn.textContent = notifyOn && Notification.permission === 'granted' ? 'Avisos: ligados' : 'Avisos: desligados';
    notifyBtn.classList.toggle('ws-on', notifyOn && Notification.permission === 'granted');
  }

  async function toggleNotify(): Promise<void> {
    if (typeof Notification === 'undefined') return;
    if (notifyOn && Notification.permission === 'granted') {
      notifyOn = false;
      saveNotifyPref(false);
      updateNotifyButton();
      return;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    notifyOn = perm === 'granted';
    saveNotifyPref(notifyOn);
    updateNotifyButton();
  }

  function maybeNotify(agents: readonly AgentSnapshot[]): void {
    if (replayActive) return;
    if (!notifyOn || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    if (!document.hidden) return;
    const candidates = detectNotifyEvents(prevMap, agents);
    for (const item of candidates) {
      if (notified.has(item.key)) continue;
      notified.add(item.key);
      if (notified.size > 200) notified.clear();
      try {
        const n = new Notification(item.title, { body: item.body });
        n.onclick = () => {
          window.focus();
          options.onOpenAgent(item.agentId);
          n.close();
        };
      } catch {
        // Alguns ambientes Linux bloqueiam notificações fora de foco.
      }
    }
  }

  function jumpToAgent(agentId: string): void {
    closeAttention(false);
    options.onFocusAgent(agentId);
    options.onOpenAgent(agentId);
  }

  function jumpNextAttention(): void {
    const clockNow = replayActive && replayAt ? replayAt : Date.now();
    const queue = buildAttentionQueue(source.list(), clockNow);
    if (!queue.length) return;
    const item = queue[attnCursor % queue.length];
    attnCursor = (attnCursor + 1) % queue.length;
    jumpToAgent(item.agentId);
  }

  function renderTopAndAttention(): void {
    const agents = source.list();
    const clockNow = replayActive && replayAt ? replayAt : Date.now();
    const c = computeTopCounters(agents);
    const queue = buildAttentionQueue(agents, clockNow);

    const connState = replayActive ? 'replay' : options.link === 'local' ? 'local' : source.stale() ? 'stale' : 'hub';
    connDot.className = `ws-conn-dot ws-conn-${connState}`;
    const connWord = replayActive
      ? `Replay (${replayAt ? formatClockShort(replayAt) : 'passado'})`
      : connState === 'hub'
        ? 'Central ativa'
        : connState === 'stale'
          ? 'Central sem resposta'
          : 'Modo demonstração';
    attnBadge.textContent = String(c.attention);
    attnText.textContent = c.attention === 1 ? 'precisa' : 'precisam';
    attnBtn.classList.toggle('ws-has-attn', c.attention > 0);
    workPill.textContent = `${c.working} trab.`;
    workPill.hidden = c.working === 0;
    shellPill.textContent = `${c.shells} cmd`;
    shellPill.hidden = c.shells === 0;
    subPill.textContent = `${c.subagents} sub`;
    subPill.hidden = c.subagents === 0;
    attnBtn.title = `${connWord} · ${c.rooms} ${c.rooms === 1 ? 'projeto' : 'projetos'} · ${c.attention} precisam de você · ${c.working} trabalhando`;
    attnBtn.setAttribute(
      'aria-label',
      `${connWord}. Central de trabalho: ${c.attention} ${c.attention === 1 ? 'precisa' : 'precisam'} de você, ${c.working} trabalhando, ${c.subagents} subagentes, ${c.rooms} ${c.rooms === 1 ? 'projeto' : 'projetos'}`,
    );

    if (!attnOpen) return;
    attnTabsRow.replaceChildren(
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'ws-tab',
          'aria-selected': String(attnTab === 'queue'),
          onclick: () => {
            attnTab = 'queue';
            renderTopAndAttention();
          },
        },
        `Fila de atenção (${queue.length})`,
      ),
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'ws-tab',
          'aria-selected': String(attnTab === 'projects'),
          onclick: () => {
            attnTab = 'projects';
            renderTopAndAttention();
          },
        },
        `Por projeto (${c.rooms})`,
      ),
    );
    const linkWord = replayActive
      ? `Replay${replayLabel ? ` · ${replayLabel}` : ''}${replayAt ? ` · ${formatClockFull(replayAt)}` : ''}`
      : options.link === 'local'
        ? 'Modo demonstração (central desligada)'
        : source.stale()
          ? 'Central sem resposta'
          : 'Central ativa';
    attnMeta.textContent = `${linkWord} · ${c.rooms} ${c.rooms === 1 ? 'projeto' : 'projetos'} · ${c.agents} ${c.agents === 1 ? 'agente' : 'agentes'} · ${c.working} trabalhando${c.subagents ? ` · ${c.subagents} sub` : ''}`;
    attnActions.hidden = attnTab !== 'queue';
    attnNextBtn.disabled = queue.length === 0;
    updateNotifyButton();

    if (attnTab === 'projects') {
      const projects = buildProjectSummaries(agents);
      if (!projects.length) {
        attnList.replaceChildren(el('p', { class: 'ws-empty' }, 'Nenhum projeto ativo no escritório agora.'));
        return;
      }
      if (!projects.some((p) => p.key === selectedProject)) selectedProject = projects[0].key;
      const focusedProj = projects.find((p) => p.key === selectedProject) ?? projects[0];
      const select = el(
        'select',
        {
          class: 'ws-proj-select',
          'aria-label': 'Escolher projeto em foco',
          onchange: () => {
            selectedProject = select.value;
            renderTopAndAttention();
          },
        },
        ...projects.map((p) =>
          el('option', { value: p.key, selected: p.key === focusedProj.key }, `${p.name} (${p.total})`),
        ),
      );
      attnList.replaceChildren(
        el(
          'div',
          { class: 'ws-proj-head' },
          select,
          el(
            'div',
            { class: 'ws-proj-stats' },
            focusedProj.attention ? el('span', { class: 'ws-tag' }, `${focusedProj.attention} atenção`) : null,
            focusedProj.working ? el('span', { class: 'ws-stat ws-stat-work' }, `${focusedProj.working} trab.`) : null,
            focusedProj.shells ? el('span', { class: 'ws-stat ws-stat-shell' }, `${focusedProj.shells} cmd`) : null,
            focusedProj.subagents ? el('span', { class: 'ws-stat ws-stat-sub' }, `${focusedProj.subagents} sub`) : null,
            focusedProj.done ? el('span', { class: 'ws-proj-ok' }, `${focusedProj.done} concl.`) : null,
          ),
        ),
        ...(focusedProj.highlight ? [el('p', { class: 'ws-proj-hi' }, focusedProj.highlight)] : []),
        ...focusedProj.agents.map((agent) =>
          el(
            'button',
            {
              type: 'button',
              class: `ws-item ws-item-proj${agent.approval ? ' ws-item-approval' : agent.status === 'waiting_user' ? '' : ' ws-item-neutral'}`,
              onclick: () => jumpToAgent(agent.id),
            },
            el(
              'div',
              { class: 'ws-item-top' },
              el('strong', {}, agent.name),
              parentIdOf(agent) ? el('span', { class: 'ws-tag ws-tag-long_shell' }, 'Subagente') : null,
              el('span', { class: 'ws-time' }, `${STATUS_WORDS[agent.status]} · ${since(agent.statusSince, clockNow)}`),
            ),
            el('div', { class: 'ws-item-meta' }, providerName(agent.provider)),
            el(
              'div',
              { class: 'ws-item-msg' },
              agent.approval
                ? `Aprovação: ${agent.approval.note || agent.approval.text}`
                : agent.status === 'waiting_user'
                  ? agent.waitingFor || 'Espera sua resposta.'
                  : agent.activity || 'Aguardando próximo comando.',
            ),
          ),
        ),
      );
      return;
    }

    if (!queue.length) {
      attnList.replaceChildren(
        el('p', { class: 'ws-empty' }, 'Ninguém está esperando sua aprovação ou resposta agora.'),
      );
      return;
    }

    attnList.replaceChildren(
      ...queue.map((item) =>
        el(
          'button',
          {
            type: 'button',
            class: `ws-item ws-item-${item.kind}`,
            onclick: () => jumpToAgent(item.agentId),
          },
          el(
            'div',
            { class: 'ws-item-top' },
            el('strong', {}, item.name),
            el('span', { class: `ws-tag ws-tag-${item.kind}` }, ATTENTION_LABEL[item.kind]),
            el('span', { class: 'ws-time' }, since(item.since, clockNow)),
          ),
          el('div', { class: 'ws-item-meta' }, `${item.project} · ${item.provider}`),
          el('div', { class: 'ws-item-msg' }, item.summary),
        ),
      ),
    );
  }

  function renderFeed(): void {
    const activeUnread = replayActive ? replayUnread : unreadFeed;
    const activeList = replayActive ? replayActivity : activity;
    feedDot.hidden = feedOpen || activeUnread === 0;
    feedDot.textContent = activeUnread > 9 ? '9+' : String(activeUnread);
    if (!feedOpen) return;
    const visible = feedFilter === 'all' ? activeList : activeList.filter((entry) => entry.category === feedFilter);
    if (!visible.length) {
      feedBody.replaceChildren(el('li', { class: 'ws-feed-empty' }, 'Nenhuma atividade registrada para este filtro ainda.'));
      return;
    }
    feedBody.replaceChildren(
      ...visible.map((entry) =>
        el(
          'li',
          { class: `ws-feed-row ws-cat-${entry.category}` },
          el(
            'button',
            {
              type: 'button',
              class: 'ws-feed-btn-row',
              onclick: () => {
                options.onFocusAgent(entry.agentId);
                options.onOpenAgent(entry.agentId);
              },
            },
            el('time', { class: 'ws-feed-time' }, clock(entry.at)),
            el('span', { class: 'ws-feed-who' }, entry.agentName),
            el('span', { class: 'ws-feed-proj' }, entry.project),
            el('span', { class: `ws-feed-state ws-st-${entry.status}` }, STATUS_WORDS[entry.status]),
            el('span', { class: 'ws-feed-txt' }, entry.text),
          ),
        ),
      ),
    );
  }

  function setFeedFilter(nextFilter: 'all' | ActivityCategory): void {
    feedFilter = nextFilter;
    for (const btn of feedFilterRow.children) {
      btn.setAttribute('aria-pressed', String((btn as HTMLElement).dataset.cat === nextFilter));
    }
    renderFeed();
  }

  function openAttention(tab: 'queue' | 'projects' = 'queue'): void {
    closeHelp(false);
    settings.close(false);
    history.close(false);
    attnTab = tab;
    attnOpen = true;
    attnCard.hidden = false;
    attnBtn.setAttribute('aria-expanded', 'true');
    renderTopAndAttention();
    attnCard.querySelector<HTMLElement>('.ws-x')?.focus();
  }

  function openProjects(): void {
    openAttention('projects');
  }

  function closeAttention(refocus = true): void {
    if (!attnOpen) return;
    attnOpen = false;
    attnCard.hidden = true;
    attnBtn.setAttribute('aria-expanded', 'false');
    if (refocus) attnBtn.focus();
  }

  function openHistory(tab?: HistoryTab): void {
    closeAttention(false);
    closeHelp(false);
    settings.close(false);
    histBtn.setAttribute('aria-expanded', 'true');
    history.open(tab);
  }

  function openSettings(tab?: SettingsTab): void {
    closeAttention(false);
    closeHelp(false);
    history.close(false);
    settingsBtn.setAttribute('aria-expanded', 'true');
    settings.open(tab);
  }

  function openActivity(): void {
    feedOpen = true;
    if (replayActive) replayUnread = 0;
    else unreadFeed = 0;
    feedBar.hidden = false;
    document.body.classList.add('ws-feed-open');
    feedBtn.setAttribute('aria-expanded', 'true');
    renderFeed();
  }

  function closeActivity(refocus = true): void {
    if (!feedOpen) return;
    feedOpen = false;
    feedBar.hidden = true;
    document.body.classList.remove('ws-feed-open');
    feedBtn.setAttribute('aria-expanded', 'false');
    if (refocus) feedBtn.focus();
  }

  function openHelp(): void {
    closeAttention(false);
    settings.close(false);
    history.close(false);
    helpOpen = true;
    helpDialog.hidden = false;
    helpBtn.setAttribute('aria-expanded', 'true');
    helpDialog.querySelector<HTMLElement>('.ws-x')?.focus();
  }

  function closeHelp(refocus = true): void {
    if (!helpOpen) return;
    helpOpen = false;
    helpDialog.hidden = true;
    helpBtn.setAttribute('aria-expanded', 'false');
    if (refocus) helpBtn.focus();
  }

  function syncFromSource(): void {
    const agents = source.list();
    if (replayActive) {
      const clockNow = replayAt ?? Date.now();
      const diff = diffActivityEvents(replayPrevMap, agents, clockNow, replayActivitySeq);
      replayPrevMap = diff.nextMap;
      replayActivitySeq = diff.nextSeq;
      if (diff.entries.length) {
        const hadEntries = replayActivity.length > 0;
        replayActivity = [...diff.entries.slice().reverse(), ...replayActivity].slice(0, MAX_ACTIVITY_ENTRIES);
        if (hadEntries && !feedOpen) replayUnread += diff.entries.length;
      }
      renderTopAndAttention();
      renderFeed();
      settings.refresh();
      return;
    }
    maybeNotify(agents);
    const diff = diffActivityEvents(prevMap, agents, Date.now(), activitySeq);
    prevMap = diff.nextMap;
    activitySeq = diff.nextSeq;
    if (diff.entries.length) {
      const hadEntries = activity.length > 0;
      activity = [...diff.entries.slice().reverse(), ...activity].slice(0, MAX_ACTIVITY_ENTRIES);
      if (hadEntries && !feedOpen) unreadFeed += diff.entries.length;
    }
    renderTopAndAttention();
    renderFeed();
    settings.refresh();
  }

  // Clique fora fecha os cartões flutuantes.
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node | null;
    if (attnOpen && target && !attnCard.contains(target) && !attnBtn.contains(target)) closeAttention(false);
    if (helpOpen && target && !helpDialog.contains(target) && !helpBtn.contains(target)) closeHelp(false);
    if (settings.isOpen() && target && !settings.el.contains(target) && !settingsBtn.contains(target)) settings.close(false);
    if (history.isOpen() && target && !history.el.contains(target) && !histBtn.contains(target)) history.close(false);
  });

  // Atalhos globais: "/" abre busca de agentes, "?" abre Ajuda, "Escape" fecha cartões ou sai do replay.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (history.isOpen()) {
        event.stopPropagation();
        history.close();
        return;
      }
      if (settings.isOpen()) {
        event.stopPropagation();
        settings.close();
        return;
      }
      if (helpOpen) {
        event.stopPropagation();
        closeHelp();
        return;
      }
      if (attnOpen) {
        event.stopPropagation();
        closeAttention();
        return;
      }
      if (history.isReplaying()) {
        event.stopPropagation();
        history.stopReplay();
        return;
      }
      if (feedOpen && !document.body.classList.contains('ag-open')) {
        closeActivity();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
    if (event.key === '?') {
      event.preventDefault();
      if (helpOpen) closeHelp();
      else openHelp();
    } else if (event.key === '/' && options.onOpenSearch) {
      event.preventDefault();
      closeAttention(false);
      closeHelp(false);
      settings.close(false);
      history.close(false);
      options.onOpenSearch();
    }
  });

  source.subscribe(syncFromSource);
  syncFromSource();

  return {
    openAttention: () => openAttention('queue'),
    openProjects,
    openActivity,
    openHistory,
    openSettings,
    openHelp,
    closeAll() {
      closeAttention(false);
      closeHelp(false);
      closeActivity(false);
      settings.close(false);
      history.close(false);
    },
  };
}
