/**
 * Barra de status/atenção, fila de atenção, faixa inferior de Atividade ao vivo,
 * notificações nativas e painel de Ajuda ("?"). Tudo com prefixo ws- para conviver com o editor e a gaveta.
 */
import './workspace.css';
import type { AgentSnapshot } from '@aioffice3/protocol';
import type { AgentsSource } from './contracts.ts';
import { STATUS_WORDS, clock, since } from '../agents/words.ts';
import {
  MAX_ACTIVITY_ENTRIES,
  buildAttentionQueue,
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
  onOpenAgent(agentId: string): void;
  onFocusAgent(agentId: string): void;
  onOpenSearch?: () => void;
}

export interface WorkspaceUi {
  openAttention(): void;
  openActivity(): void;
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
  let feedOpen = false;
  let helpOpen = false;
  let feedFilter: 'all' | ActivityCategory = 'all';
  let unreadFeed = 0;
  let activitySeq = 0;
  let activity: ActivityEntry[] = [];
  let prevMap: Map<string, AgentSignature> = new Map();
  let attnCursor = 0;
  let notifyOn = loadNotifyPref();
  const notified = new Set<string>();

  // ---------- botões na barra superior ----------
  const workPill = el('span', { class: 'ws-stat ws-stat-work' });
  const shellPill = el('span', { class: 'ws-stat ws-stat-shell', hidden: true });
  const attnBadge = el('span', { class: 'ws-badge' }, '0');
  const attnText = el('span', { class: 'ws-word' }, 'Precisam');
  const attnBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-attn-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Fila de atenção e contadores do escritório',
      onclick: () => (attnOpen ? closeAttention() : openAttention()),
    },
    attnBadge,
    attnText,
    workPill,
    shellPill,
  );

  const feedDot = el('span', { class: 'ws-dot', hidden: true });
  const feedBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-feed-btn',
      'aria-expanded': 'false',
      title: 'Mostrar ou esconder o fluxo de atividade ao vivo',
      onclick: () => (feedOpen ? closeActivity() : openActivity()),
    },
    el('span', { class: 'ws-word' }, 'Atividade'),
    feedDot,
  );

  const helpBtn = el(
    'button',
    {
      type: 'button',
      class: 'ws-btn ws-help-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-label': 'Ajuda e atalhos',
      title: 'Ajuda, legenda de estados e atalhos (?)',
      onclick: () => (helpOpen ? closeHelp() : openHelp()),
    },
    '?',
  );

  options.slot.append(attnBtn, feedBtn, helpBtn);

  // ---------- cartão: Fila de Atenção ----------
  const attnMeta = el('p', { class: 'ws-meta' });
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
  const attnList = el('div', { class: 'ws-list' });
  const attnCard = el(
    'aside',
    { class: 'ws-card ws-attn-card', role: 'dialog', 'aria-label': 'Fila de atenção', hidden: true },
    el(
      'header',
      { class: 'ws-head' },
      el('h2', {}, 'Fila de atenção'),
      el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Fechar fila de atenção', onclick: () => closeAttention() }, '×'),
    ),
    attnMeta,
    el('div', { class: 'ws-actions' }, attnNextBtn, notifyBtn),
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
    const queue = buildAttentionQueue(source.list());
    if (!queue.length) return;
    const item = queue[attnCursor % queue.length];
    attnCursor = (attnCursor + 1) % queue.length;
    jumpToAgent(item.agentId);
  }

  function renderTopAndAttention(): void {
    const agents = source.list();
    const c = computeTopCounters(agents);
    const queue = buildAttentionQueue(agents);

    attnBadge.textContent = String(c.attention);
    attnText.textContent = c.attention === 1 ? 'precisa' : 'precisam';
    attnBtn.classList.toggle('ws-has-attn', c.attention > 0);
    workPill.textContent = `${c.working} trab.`;
    workPill.hidden = c.working === 0;
    shellPill.textContent = `${c.shells} cmd`;
    shellPill.hidden = c.shells === 0;
    attnBtn.setAttribute(
      'aria-label',
      `Fila de atenção: ${c.attention} ${c.attention === 1 ? 'precisa' : 'precisam'} de você, ${c.working} trabalhando, ${c.rooms} ${c.rooms === 1 ? 'projeto' : 'projetos'}`,
    );

    if (!attnOpen) return;
    const linkWord = options.link === 'local' ? 'Modo demonstração (central desligada)' : source.stale() ? 'Central sem resposta' : 'Central ativa';
    attnMeta.textContent = `${linkWord} · ${c.rooms} ${c.rooms === 1 ? 'projeto' : 'projetos'} · ${c.agents} ${c.agents === 1 ? 'agente' : 'agentes'} · ${c.working} trabalhando`;
    attnNextBtn.disabled = queue.length === 0;
    updateNotifyButton();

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
            el('span', { class: 'ws-time' }, since(item.since)),
          ),
          el('div', { class: 'ws-item-meta' }, `${item.project} · ${item.provider}`),
          el('div', { class: 'ws-item-msg' }, item.summary),
        ),
      ),
    );
  }

  function renderFeed(): void {
    feedDot.hidden = feedOpen || unreadFeed === 0;
    feedDot.textContent = unreadFeed > 9 ? '9+' : String(unreadFeed);
    if (!feedOpen) return;
    const visible = feedFilter === 'all' ? activity : activity.filter((entry) => entry.category === feedFilter);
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

  function openAttention(): void {
    closeHelp(false);
    attnOpen = true;
    attnCard.hidden = false;
    attnBtn.setAttribute('aria-expanded', 'true');
    renderTopAndAttention();
    attnCard.querySelector<HTMLElement>('.ws-x')?.focus();
  }

  function closeAttention(refocus = true): void {
    if (!attnOpen) return;
    attnOpen = false;
    attnCard.hidden = true;
    attnBtn.setAttribute('aria-expanded', 'false');
    if (refocus) attnBtn.focus();
  }

  function openActivity(): void {
    feedOpen = true;
    unreadFeed = 0;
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
  }

  // Clique fora fecha os cartões flutuantes.
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node | null;
    if (attnOpen && target && !attnCard.contains(target) && !attnBtn.contains(target)) closeAttention(false);
    if (helpOpen && target && !helpDialog.contains(target) && !helpBtn.contains(target)) closeHelp(false);
  });

  // Atalhos globais: "/" abre busca de agentes, "?" abre Ajuda, "Escape" fecha cartões.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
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
      options.onOpenSearch();
    }
  });

  source.subscribe(syncFromSource);
  syncFromSource();

  return {
    openAttention,
    openActivity,
    openHelp,
    closeAll() {
      closeAttention(false);
      closeHelp(false);
      closeActivity(false);
    },
  };
}
