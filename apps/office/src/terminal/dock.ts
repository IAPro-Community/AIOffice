/**
 * Terminal interativo na tela: botão na barra de cima e uma gaveta embaixo, com uma aba por terminal.
 * Cada terminal roda o Claude Code numa pasta do computador, pela central. Vem desligado.
 */
import './dock.css';
import type { DesktopBridge } from '../app/desktop.ts';
import { TerminalFailure, type TerminalClient, type TerminalStream } from './client.ts';
import { createInputQueue, folderName, isAbsoluteFolder, readFolders, rememberFolder, tabTitle, type InputQueue, type PtyInfo, type PtyStatus } from './model.ts';
import type { TerminalScreen } from './screen.ts';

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

export interface TerminalDockOptions {
  client: TerminalClient;
  /** Barra de cima, onde entra o botão. */
  slot: HTMLElement;
  /** Nome do agente do escritório, para dar nome à aba. */
  agentName(agentId: string): string | undefined;
  /** Aplicativo de computador, quando a tela roda dentro dele. */
  desktop: DesktopBridge | null;
}

export interface TerminalDock {
  open(): void;
  close(): void;
  /** A central está com o terminal ligado. */
  enabled(): boolean;
  /** Pede para trazer a conversa de um agente para um terminal daqui. Pergunta antes de encerrar o outro processo. */
  takeover(agentId: string, name: string): void;
  subscribe(listener: () => void): () => void;
}

interface Tab {
  info: PtyInfo;
  host: HTMLElement;
  queue: InputQueue;
  screen?: TerminalScreen;
  stream?: TerminalStream;
  opening?: Promise<void>;
  ended: boolean;
  sizeKey: string;
  note: string;
}

const FOLDERS_KEY = 'aioffice3.terminal.folders.v1';
const POLL_MS = 4000;
const ARM_MS = 4000;
/** Largura e altura aproximadas de uma letra, só para pedir um tamanho inicial próximo do certo. */
const CELL_W = 8.5, CELL_H = 17;

const OFF_WORDS: Record<string, string> = {
  'Terminal desligado.': 'Ele vem desligado. Ligado, esta tela pode abrir o Claude Code nas pastas do computador e digitar nele.',
  'Claude Code não encontrado.': 'Não achei o Claude Code neste computador. Instale o Claude Code e abra o AiOffice de novo.',
  'Módulo node-pty ausente ou incompatível.': 'A peça que abre o terminal não carregou nesta instalação. Reinstalar o AiOffice costuma resolver.',
};

export function mountTerminalDock(options: TerminalDockOptions): TerminalDock {
  const { client, desktop } = options;
  const listeners = new Set<() => void>();
  const tabs = new Map<string, Tab>();
  let status: PtyStatus | null = null;
  let isOpen = false;
  let isMax = false;
  let active: string | null = null;
  let showNew = false;
  let poll = 0;
  let refreshing = false;
  let busy = false;
  let formNote = '';
  let armed: { id: string; timer: number } | null = null;
  let ask: { agentId: string; name: string; note: string } | null = null;
  let featureOn: boolean | null = null;
  let resizeTimer = 0;
  let tabsKey = '';
  let cardKey = '';
  let folders: string[] = [];
  try {
    folders = readFolders(localStorage.getItem(FOLDERS_KEY));
  } catch {
    folders = [];
  }

  const count = el('span', { class: 'tm-count', hidden: true });
  const launcher = el('button', { type: 'button', class: 'tm-launch', 'aria-expanded': 'false', title: 'Terminal do Claude Code', onclick: () => (isOpen ? dock.close() : dock.open()) },
    el('span', { class: 'tm-glyph', 'aria-hidden': 'true' }, '>_'), el('span', { class: 'tm-word' }, 'Terminal'), count);
  options.slot.append(launcher);

  const tabList = el('div', { class: 'tm-tabs', role: 'tablist', 'aria-label': 'Terminais abertos' });
  const addButton = el('button', { type: 'button', class: 'tm-tool', 'aria-label': 'Novo terminal', title: 'Novo terminal', onclick: () => { showNew = true; ask = null; formNote = ''; render(); folderInput.focus(); } }, '+');
  const maxButton = el('button', { type: 'button', class: 'tm-tool', onclick: () => { isMax = !isMax; render(); queueFit(); } });
  const hideButton = el('button', { type: 'button', class: 'tm-tool', 'aria-label': 'Esconder o terminal', title: 'Esconder (os terminais continuam abertos)', onclick: () => dock.close() }, '×');
  const stage = el('div', { class: 'tm-stage' });
  const overlay = el('div', { class: 'tm-over', hidden: true });
  const foot = el('p', { class: 'tm-foot', role: 'status' });
  const root = el('section', { class: 'tm-dock', 'aria-label': 'Terminal', hidden: true },
    el('header', { class: 'tm-head' }, tabList, addButton, el('span', { class: 'tm-gap' }), maxButton, hideButton),
    el('div', { class: 'tm-body' }, stage, overlay), foot);
  document.body.append(root);

  // O que se digita no terminal não pode virar atalho do editor.
  for (const type of ['keydown', 'keyup', 'keypress'] as const) root.addEventListener(type, (event) => event.stopPropagation());

  const folderInput = el('input', { type: 'text', class: 'tm-folder', id: 'tm-folder', autocomplete: 'off', spellcheck: 'false', placeholder: '/home/voce/projeto', 'aria-describedby': 'tm-folder-help' });

  const live = (): Tab[] => [...tabs.values()].filter((t) => !t.ended);
  const emit = (): void => listeners.forEach((listener) => listener());
  const said = (error: unknown): string => (error instanceof TerminalFailure ? error.message : 'Não deu certo. Tente de novo.');

  function wantedSize(): { cols: number; rows: number } {
    const box = stage.getBoundingClientRect();
    return { cols: Math.floor((box.width - 20) / CELL_W) || 100, rows: Math.floor((box.height - 12) / CELL_H) || 30 };
  }

  function fitActive(): void {
    const tab = active ? tabs.get(active) : undefined;
    const size = tab?.screen?.fit();
    if (!tab || !size || tab.ended) return;
    const key = `${size.cols}x${size.rows}`;
    if (key === tab.sizeKey) return;
    tab.sizeKey = key;
    void client.resize(tab.info.id, size.cols, size.rows).catch(() => {
      tab.sizeKey = '';
    });
  }

  function queueFit(): void {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(fitActive, 80);
  }

  function addTab(info: PtyInfo): Tab {
    const known = tabs.get(info.id);
    if (known) {
      known.info = info;
      if (info.exitedAt) known.ended = true;
      return known;
    }
    const host = el('div', { class: 'tm-screen', hidden: true });
    stage.append(host);
    const tab: Tab = {
      info, host, ended: !!info.exitedAt, sizeKey: `${info.cols}x${info.rows}`, note: '',
      queue: createInputQueue((data) => client.input(info.id, data), (error) => {
        tab.note = error instanceof TerminalFailure && error.status === 409 ? '' : `O que você digitou não chegou: ${said(error)}`;
        render();
      }),
    };
    tabs.set(info.id, tab);
    return tab;
  }

  function removeTab(id: string): void {
    const tab = tabs.get(id);
    if (!tab) return;
    tab.queue.clear();
    tab.stream?.close();
    tab.screen?.dispose();
    tab.host.remove();
    tabs.delete(id);
    if (active === id) {
      const rest = [...tabs.values()];
      active = (rest.filter(tab => !tab.info.exitedAt).at(-1) ?? rest.at(-1))?.info.id ?? null;
    }
  }

  function ensureScreen(tab: Tab): Promise<void> {
    tab.opening ??= (async () => {
      const { openScreen } = await import('./screen.ts');
      if (!tabs.has(tab.info.id)) return;
      const screen = tab.screen = openScreen(tab.host, (data) => {
        if (!tab.ended) tab.queue.push(data);
      });
      tab.stream = client.stream(tab.info.id, {
        reset: (text) => screen.reset(text),
        data: (text) => screen.write(text),
        exit(code) {
          tab.ended = true;
          tab.info = { ...tab.info, exitedAt: Date.now(), ...(code === null ? {} : { exitCode: code }) };
          tab.queue.clear();
          render();
          emit();
        },
        lost() {
          removeTab(tab.info.id);
          render();
          emit();
        },
      });
    })().catch(() => {
      tab.opening = undefined;
      tab.note = 'Não consegui desenhar o terminal. Feche a aba e abra de novo.';
      render();
    });
    return tab.opening;
  }

  function select(id: string): void {
    const tab = tabs.get(id);
    if (!tab) return;
    active = id;
    showNew = false;
    ask = null;
    render();
    void ensureScreen(tab).then(() => {
      if (active !== id || !isOpen) return;
      fitActive();
      tab.screen?.focus();
    });
  }

  async function closeTab(id: string): Promise<void> {
    const tab = tabs.get(id);
    if (!tab) return;
    if (!tab.ended && armed?.id !== id) {
      if (armed) clearTimeout(armed.timer);
      armed = { id, timer: window.setTimeout(() => { armed = null; render(); }, ARM_MS) };
      render();
      return;
    }
    if (armed) clearTimeout(armed.timer);
    armed = null;
    try {
      await client.close(id);
    } catch (error) {
      if (!(error instanceof TerminalFailure) || error.status !== 404) {
        tab.note = `Não consegui fechar: ${said(error)}`;
        render();
        return;
      }
    }
    removeTab(id);
    if (active) select(active);
    else render();
    emit();
  }

  async function refresh(): Promise<void> {
    if (refreshing) return;
    refreshing = true;
    try {
      const was = status?.enabled ?? false;
      const list = await client.list();
      status = list.status;
      const there = new Set(list.ptys.map((p) => p.id));
      for (const info of list.ptys) addTab(info);
      for (const id of [...tabs.keys()]) if (!there.has(id)) removeTab(id);
      if (active && !tabs.has(active)) active = null;
      if (!active && tabs.size && !showNew && isOpen) {
        // Ao reabrir, prefere um terminal vivo; os encerrados ficam só para leitura.
        const all = [...tabs.values()];
        const pick = all.filter(tab => !tab.info.exitedAt).at(-1) ?? all.at(-1)!;
        select(pick.info.id);
      }
      else render();
      if (was !== status.enabled) emit();
    } catch {
      if (!status) status = { enabled: false, reason: 'A central não respondeu.' };
      render();
    } finally {
      refreshing = false;
    }
  }

  async function create(cwd: string): Promise<void> {
    const folder = cwd.trim();
    if (!isAbsoluteFolder(folder)) {
      formNote = 'Escreva o caminho inteiro da pasta, por exemplo /home/voce/projeto.';
      render();
      return;
    }
    if (busy) return;
    busy = true;
    formNote = '';
    render();
    try {
      const size = wantedSize();
      const info = await client.create(folder, size.cols, size.rows);
      folders = rememberFolder(folders, info.cwd);
      try {
        localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
      } catch {
        // Sem espaço para lembrar a pasta: segue sem lembrar.
      }
      folderInput.value = '';
      addTab(info);
      busy = false;
      select(info.id);
      emit();
    } catch (error) {
      busy = false;
      formNote = said(error);
      render();
    }
  }

  async function confirmTakeover(): Promise<void> {
    if (!ask || busy) return;
    const pending = ask;
    busy = true;
    pending.note = '';
    render();
    try {
      const size = wantedSize();
      const info = await client.takeover(pending.agentId, size.cols, size.rows);
      folders = rememberFolder(folders, info.cwd);
      addTab(info);
      busy = false;
      ask = null;
      select(info.id);
      emit();
    } catch (error) {
      busy = false;
      pending.note = said(error);
      render();
    }
  }

  async function pick(): Promise<void> {
    try {
      const folder = await desktop?.pickFolder?.();
      if (folder) folderInput.value = folder;
    } catch {
      formNote = 'Não consegui abrir a janela de pastas. Escreva o caminho.';
      render();
    }
    folderInput.focus();
  }

  async function turnOn(): Promise<void> {
    if (busy || !desktop?.setFeature) return;
    busy = true;
    render();
    try {
      // O aplicativo pergunta antes; aceitando, ele reabre a central e esta tela recarrega sozinha.
      await desktop.setFeature('terminal', true);
    } catch {
      // Recusado ou falhou: o cartão continua como estava.
    }
    busy = false;
    void refresh();
  }

  function offCard(): HTMLElement {
    const reason = status?.reason ?? 'Terminal desligado.';
    const plain = OFF_WORDS[reason] ?? reason;
    const canSwitch = !!desktop?.setFeature && reason === 'Terminal desligado.' && featureOn !== true;
    return el('div', { class: 'tm-card' },
      el('h3', {}, 'O terminal está desligado'),
      el('p', {}, plain),
      canSwitch
        ? el('button', { type: 'button', class: 'tm-main', disabled: busy, onclick: () => void turnOn() }, busy ? 'Ligando…' : 'Ligar o terminal')
        : null,
      !desktop && reason === 'Terminal desligado.'
        ? el('p', { class: 'tm-hint' }, 'Para ligar, abra a central com ', el('code', {}, 'AIOFFICE_V3_PTY=1'), '. No aplicativo de computador, use o menu Recursos.')
        : null,
      el('p', { class: 'tm-hint' }, 'Ligado, ele só atende esta tela, neste computador. Nada dele sai para a rede.'));
  }

  function newCard(): HTMLElement {
    return el('form', { class: 'tm-card', onsubmit: (event) => { event.preventDefault(); void create(folderInput.value); } },
      el('h3', {}, 'Abrir o Claude Code numa pasta'),
      el('label', { for: 'tm-folder' }, 'Pasta do projeto'),
      el('div', { class: 'tm-line' }, folderInput,
        desktop?.pickFolder ? el('button', { type: 'button', class: 'tm-ghost', onclick: () => void pick() }, 'Escolher…') : null),
      el('p', { class: 'tm-hint', id: 'tm-folder-help' }, 'Caminho inteiro. O Claude Code abre nessa pasta, com a sua conta: o uso conta na sua cota como em qualquer terminal.'),
      folders.length
        ? el('div', { class: 'tm-recent' }, el('span', {}, 'Usadas há pouco'),
          ...folders.map((folder) => el('button', { type: 'button', class: 'tm-chip', title: folder, disabled: busy, onclick: () => void create(folder) }, folderName(folder))))
        : null,
      formNote ? el('p', { class: 'tm-error', role: 'alert' }, formNote) : null,
      el('div', { class: 'tm-actions' },
        el('button', { type: 'submit', class: 'tm-main', disabled: busy }, busy ? 'Abrindo…' : 'Abrir terminal'),
        tabs.size ? el('button', { type: 'button', class: 'tm-ghost', onclick: () => { showNew = false; formNote = ''; if (active) select(active); else render(); } }, 'Voltar') : null));
  }

  function askCard(pending: { agentId: string; name: string; note: string }): HTMLElement {
    return el('div', { class: 'tm-card', role: 'alertdialog', 'aria-label': 'Trazer a conversa para o terminal' },
      el('h3', {}, `Trazer ${pending.name} para este terminal?`),
      el('p', {}, 'Esta conversa do Claude Code está aberta em outro lugar deste computador. Para continuar aqui, a central encerra aquele programa e reabre a mesma conversa nesta tela.'),
      el('p', { class: 'tm-hint' }, 'O que ele estiver fazendo agora é interrompido. A conversa em si não se perde. Se a central não tiver certeza de qual é o programa, ela não encerra nada.'),
      pending.note ? el('p', { class: 'tm-error', role: 'alert' }, pending.note) : null,
      el('div', { class: 'tm-actions' },
        el('button', { type: 'button', class: 'tm-danger', disabled: busy, onclick: () => void confirmTakeover() }, busy ? 'Trazendo…' : 'Encerrar lá e continuar aqui'),
        el('button', { type: 'button', class: 'tm-ghost', disabled: busy, onclick: () => { ask = null; if (active) select(active); else render(); } }, 'Cancelar')));
  }

  function render(): void {
    const open = live().length;
    count.textContent = String(open);
    count.hidden = open === 0;
    launcher.classList.toggle('tm-on', open > 0);
    launcher.setAttribute('aria-expanded', String(isOpen));
    launcher.setAttribute('aria-label', open ? `Terminal: ${open} ${open === 1 ? 'aberto' : 'abertos'}` : 'Terminal');
    root.hidden = !isOpen;
    // O painel de agentes encolhe para caber acima do terminal: a caixa de instrução não fica escondida.
    document.body.classList.toggle('tm-docked', isOpen && !isMax);
    if (!isOpen) return;
    root.classList.toggle('tm-max', isMax);
    maxButton.textContent = isMax ? '▾' : '▴';
    maxButton.title = isMax ? 'Diminuir' : 'Aumentar';
    maxButton.setAttribute('aria-label', maxButton.title);

    const on = status?.enabled === true;
    addButton.hidden = !on;
    const selected = !showNew && !ask ? active : null;
    const names = [...tabs.values()].map((tab) => tabTitle(tab.info, tab.info.agentId ? options.agentName(tab.info.agentId) : undefined));
    // Só refaz o que mudou: refazer a cada leitura tiraria o foco de quem está digitando.
    const nextTabs = JSON.stringify([names, [...tabs.keys()], selected, armed?.id ?? '']);
    if (nextTabs !== tabsKey) {
      tabsKey = nextTabs;
      tabList.replaceChildren(...[...tabs.values()].map((tab, index) => {
        const id = tab.info.id;
        const title = names[index] as string;
        const isArmed = armed?.id === id;
        return el('span', { class: `tm-tab${id === selected ? ' tm-sel' : ''}${tab.ended ? ' tm-ended' : ''}` },
          el('button', { type: 'button', role: 'tab', class: 'tm-tab-name', 'aria-selected': String(id === selected), title: tab.info.cwd, onclick: () => select(id) },
            el('span', { class: 'tm-dot', 'aria-hidden': 'true' }), title),
          el('button', { type: 'button', class: `tm-tab-x${isArmed ? ' tm-armed' : ''}`, 'aria-label': isArmed ? `Confirmar: encerrar ${title}` : `Fechar ${title}`, title: tab.ended ? 'Fechar a aba' : 'Encerra o Claude Code deste terminal', onclick: () => void closeTab(id) },
            isArmed ? 'Encerrar?' : '×'));
      }));
    }

    const kind = !status ? 'wait' : !on ? 'off' : ask ? 'ask' : showNew || !tabs.size ? 'new' : '';
    const nextCard = JSON.stringify([kind, busy, status?.reason ?? '', featureOn, ask?.agentId ?? '', ask?.note ?? '', formNote, kind === 'new' ? folders : 0, tabs.size > 0]);
    if (nextCard !== cardKey) {
      cardKey = nextCard;
      const hadFocus = overlay.contains(document.activeElement) && document.activeElement === folderInput;
      const card = kind === 'wait' ? el('div', { class: 'tm-card' }, el('p', {}, 'Procurando o terminal…'))
        : kind === 'off' ? offCard()
          : kind === 'ask' && ask ? askCard(ask)
            : kind === 'new' ? newCard()
              : null;
      overlay.replaceChildren(...(card ? [card] : []));
      if (hadFocus && kind === 'new') folderInput.focus();
    }
    const card = kind !== '';
    overlay.hidden = !card;
    for (const tab of tabs.values()) tab.host.hidden = card || tab.info.id !== active;

    const tab = !card && active ? tabs.get(active) : undefined;
    foot.textContent = !tab ? ''
      : tab.note ? tab.note
        : tab.ended ? `Este terminal encerrou${typeof tab.info.exitCode === 'number' && tab.info.exitCode !== 0 ? ` (código ${tab.info.exitCode})` : ''}. O que ficou na tela some em 10 minutos.`
          : `${tab.info.cwd}${tab.info.resumed ? ' · conversa retomada' : ''}`;
    foot.classList.toggle('tm-warn', !!tab && (!!tab.note || tab.ended));
  }

  const dock: TerminalDock = {
    open() {
      isOpen = true;
      render();
      void refresh().then(() => {
        if (status?.enabled && !tabs.size && !ask) folderInput.focus();
      });
      void desktop?.getFeatures?.().then((features) => {
        featureOn = features?.terminal === true;
        render();
      }).catch(() => undefined);
      clearInterval(poll);
      poll = window.setInterval(() => {
        if (!document.hidden) void refresh();
      }, POLL_MS);
      queueFit();
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      clearInterval(poll);
      render();
      launcher.focus();
    },
    enabled: () => status?.enabled === true,
    takeover(agentId, name) {
      ask = { agentId, name, note: '' };
      showNew = false;
      if (!isOpen) dock.open();
      else render();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  new ResizeObserver(queueFit).observe(stage);
  // Uma leitura ao abrir a tela: diz se há terminal e quantos já estão abertos.
  void refresh();
  return dock;
}
