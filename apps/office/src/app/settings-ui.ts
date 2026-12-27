/**
 * Painel unificado de Configurações (D05, D08, D13 e slots prontos para D06/D07).
 * Concentra avisos do sistema, guia interativo da Extensão do Chrome, leitura real das ferramentas
 * conectadas, atalhos de aparência/personagens e estado de atualização quando no aplicativo.
 */
import type { AgentSnapshot } from '@aioffice3/protocol';
import type { DesktopBridge, DesktopFeatures } from './desktop.ts';
import { parentIdOf, providerName } from '../agents/words.ts';

function formatUpdateState(raw: unknown): { label: string; title: string; tone: 'info' | 'busy' | 'warn' } | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const v = typeof s.latestVersion === 'string' && /^[0-9][0-9A-Za-z.+-]{0,30}$/.test(s.latestVersion) ? s.latestVersion : '';
  const name = v ? `Versão ${v}` : 'Versão nova';
  switch (s.state) {
    case 'available':
      return { label: `${name} disponível`, title: 'Nada baixa nem instala sem sua confirmação.', tone: 'info' };
    case 'downloading': {
      const pct = typeof s.progress === 'number' && Number.isFinite(s.progress) ? Math.max(0, Math.min(100, Math.round(s.progress))) : 0;
      return { label: `Baixando atualização: ${pct}%`, title: 'Download em andamento em segundo plano.', tone: 'busy' };
    }
    case 'downloaded':
      return { label: `${name} pronta para instalar`, title: 'Requer sua confirmação para instalar.', tone: 'info' };
    case 'installing':
      return { label: 'Instalando atualização…', title: 'O aplicativo vai fechar para concluir.', tone: 'busy' };
    case 'error':
      return { label: 'A atualização não funcionou', title: typeof s.message === 'string' && s.message ? s.message.slice(0, 200) : 'A versão instalada continua funcionando.', tone: 'warn' };
    default:
      return null;
  }
}

export const CHROME_EXTENSION_ZIP_URL =
  'https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Chrome-Extension.zip';
export const RELEASES_URL = 'https://github.com/IAPro-Community/AIOffice/releases';
export const CHROME_EXTENSIONS_PAGE = 'chrome://extensions';

export type SettingsTab = 'general' | 'scene' | 'extension' | 'tools' | 'about';

export interface SettingsDialogOptions {
  link: 'hub' | 'local';
  agents(): readonly AgentSnapshot[];
  desktop?: DesktopBridge | null;
  notifyEnabled(): boolean;
  toggleNotify(): Promise<void>;
  onTestNotify(): void;
  onOpenCharacters?: () => void;
  renderSceneSettings?: (host: HTMLElement, section: 'appearance' | 'season' | 'sound') => void;
  onClose?: () => void;
}

export interface SettingsDialog {
  open(tab?: SettingsTab): void;
  close(refocus?: boolean): void;
  isOpen(): boolean;
  refresh(): void;
  readonly el: HTMLElement;
}

type Attr = string | number | boolean | undefined | ((event: Event) => void);
type Child = Node | string | null | undefined | false;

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

const TABS: { key: SettingsTab; label: string }[] = [
  { key: 'general', label: 'Geral' },
  { key: 'scene', label: 'Cena' },
  { key: 'extension', label: 'Extensão' },
  { key: 'tools', label: 'Ferramentas' },
  { key: 'about', label: 'Sobre' },
];

export interface ProviderSummary {
  provider: string;
  label: string;
  count: number;
  interactive: number;
  subagents: number;
}

/** Resume os provedores vistos agora na sessão, sem inventar ferramentas não detectadas. */
export function summarizeProviders(agents: readonly AgentSnapshot[]): ProviderSummary[] {
  const map = new Map<string, ProviderSummary>();
  for (const agent of agents) {
    if (agent.status === 'offline') continue;
    let row = map.get(agent.provider);
    if (!row) {
      row = { provider: agent.provider, label: providerName(agent.provider), count: 0, interactive: 0, subagents: 0 };
      map.set(agent.provider, row);
    }
    row.count += 1;
    if (agent.delivery) row.interactive += 1;
    if (parentIdOf(agent)) row.subagents += 1;
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));
}

export function createSettingsDialog(options: SettingsDialogOptions): SettingsDialog {
  let openState = false;
  let activeTab: SettingsTab = 'general';
  let copyStatusText = '';
  let updateState: unknown = null;
  let features: DesktopFeatures | null = null;
  let checkingUpdate = false;
  let opener: HTMLElement | null = null;

  const tabsRow = el('div', { class: 'ws-tabs', role: 'tablist', 'aria-label': 'Seções de configurações' });
  const body = el('div', { class: 'ws-set-body' });
  const card = el(
    'aside',
    { class: 'ws-card ws-set-card', role: 'dialog', 'aria-label': 'Configurações do AiOffice', hidden: true },
    el(
      'header',
      { class: 'ws-head' },
      el('h2', {}, 'Configurações'),
      el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Fechar configurações', onclick: () => api.close() }, '×'),
    ),
    tabsRow,
    body,
  );
  document.body.append(card);

  const desktop = options.desktop ?? null;
  if (desktop?.onUpdateState) {
    desktop.onUpdateState((state) => {
      updateState = state;
      checkingUpdate = false;
      if (openState && activeTab === 'about') render();
    });
  }

  function refreshDesktop(): void {
    if (desktop?.getUpdateState) {
      void desktop.getUpdateState().then((s) => {
        updateState = s;
        if (openState && activeTab === 'about') render();
      }).catch(() => undefined);
    }
    if (desktop?.getFeatures) {
      void desktop.getFeatures().then((f) => {
        features = f;
        if (openState && activeTab === 'general') render();
      }).catch(() => undefined);
    }
  }

  async function copyChromeAddress(): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('sem clipboard');
      await navigator.clipboard.writeText(CHROME_EXTENSIONS_PAGE);
      copyStatusText = 'Endereço copiado. Cole na barra de endereços do Chrome.';
    } catch {
      copyStatusText = 'Não foi possível copiar sozinho. Digite chrome://extensions na barra do Chrome.';
    }
    render();
  }

  function renderTabs(): void {
    tabsRow.replaceChildren(
      ...TABS.map((t) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'ws-tab',
            'aria-selected': String(activeTab === t.key),
            onclick: () => {
              activeTab = t.key;
              render();
            },
          },
          t.label,
        ),
      ),
    );
  }

  function sceneEmbed(section: 'appearance' | 'season' | 'sound'): HTMLElement | null {
    if (!options.renderSceneSettings) return null;
    const host = el('div', { class: `ws-scene-embed ws-scene-${section}` });
    options.renderSceneSettings(host, section);
    return host;
  }

  function renderGeneral(): HTMLElement[] {
    const supported = typeof Notification !== 'undefined';
    const perm = supported ? Notification.permission : 'unsupported';
    const on = options.notifyEnabled() && perm === 'granted';
    const permNote = !supported
      ? 'Este navegador não oferece notificações nativas.'
      : perm === 'denied'
        ? 'Notificações bloqueadas nas permissões do navegador.'
        : on
          ? 'Ativas: avisa quando um agente pedir aprovação, resposta ou concluir com a janela em segundo plano.'
          : 'Desligadas: você acompanha os avisos apenas dentro da tela do escritório.';

    const soundHost = sceneEmbed('sound');

    const sections: HTMLElement[] = [
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Avisos e notificações'),
        el('p', { class: 'ws-set-hint' }, permNote),
        el(
          'div',
          { class: 'ws-set-row' },
          el(
            'button',
            {
              type: 'button',
              class: `ws-action${on ? ' ws-on' : ''}`,
              disabled: !supported || perm === 'denied',
              onclick: () => void options.toggleNotify().then(() => render()),
            },
            on ? 'Avisos do sistema: ligados' : 'Ligar avisos do sistema',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              onclick: () => options.onTestNotify(),
            },
            'Testar aviso',
          ),
        ),
      ),
      soundHost
        ? el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Sons do escritório'),
          soundHost,
        )
        : null,
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Personagens e cena'),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Luz pelo relógio, balões, agitação e os 11 cenários de época ficam na aba "Cena" acima (e continuam acessíveis pelo menu ☰).',
        ),
        options.onOpenCharacters
          ? el(
            'div',
            { class: 'ws-set-row' },
            el(
              'button',
              {
                type: 'button',
                class: 'ws-action',
                onclick: () => {
                  api.close(false);
                  options.onOpenCharacters?.();
                },
              },
              'Abrir Personagens e vida social',
            ),
          )
          : null,
      ),
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Conexão local'),
        el(
          'p',
          { class: 'ws-set-hint' },
          options.link === 'hub'
            ? 'Ligado à central local neste computador (127.0.0.1). Nenhum dado sai para fora sem você abrir o acesso pelo celular.'
            : 'Central desligada: você está vendo o modo de demonstração com dados locais do navegador.',
        ),
        features
          ? el(
            'p',
            { class: 'ws-set-hint' },
            `Recursos do aplicativo: Terminal ${features.terminal ? 'ligado' : 'desligado'} · Celular ${features.phone ? 'habilitado' : 'desligado'} (alteração no menu Recursos do app).`,
          )
          : null,
      ),
    ].filter((n): n is HTMLElement => !!n);
    return sections;
  }

  function renderScene(): HTMLElement[] {
    const appearanceHost = sceneEmbed('appearance');
    const seasonHost = sceneEmbed('season');
    if (!appearanceHost && !seasonHost) {
      return [
        el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Cena 3D'),
          el('p', { class: 'ws-set-hint' }, 'O editor 3D não está ativo nesta janela, então os controles de luz, balões e cenários ficam indisponíveis.'),
        ),
      ];
    }
    return [
      appearanceHost
        ? el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Aparência, iluminação e comportamento'),
          appearanceHost,
        )
        : null,
      seasonHost
        ? el(
          'section',
          { class: 'ws-set-sec' },
          el('h3', {}, 'Cenários de época (11 temas + horários)'),
          seasonHost,
        )
        : null,
    ].filter((n): n is HTMLElement => !!n);
  }

  function renderExtension(): HTMLElement[] {
    return [
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Extensão do Chrome (painel lateral)'),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Acompanhe os agentes, cotas e notificações direto no painel lateral do Chrome. Fala apenas com a central deste computador (127.0.0.1, portas 4850 a 4859).',
        ),
        el(
          'div',
          { class: 'ws-set-row' },
          el(
            'a',
            {
              class: 'ws-action ws-primary ws-link-btn',
              href: CHROME_EXTENSION_ZIP_URL,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            'Baixar extensão (.zip)',
          ),
        ),
      ),
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Como instalar no Chrome'),
        el(
          'ol',
          { class: 'ws-steps' },
          el('li', {}, 'Baixe o ZIP acima e extraia em uma pasta fixa (o Chrome lê dessa pasta sempre que abre).'),
          el(
            'li',
            {},
            el('span', {}, 'Abra este endereço no Chrome:'),
            el(
              'div',
              { class: 'ws-copy-row' },
              el('code', { class: 'ws-code' }, CHROME_EXTENSIONS_PAGE),
              el(
                'button',
                {
                  type: 'button',
                  class: 'ws-action',
                  onclick: () => void copyChromeAddress(),
                },
                'Copiar endereço',
              ),
            ),
            copyStatusText ? el('p', { class: 'ws-set-status', role: 'status' }, copyStatusText) : null,
          ),
          el('li', {}, 'Ative o Modo do desenvolvedor no canto superior direito da página de Extensões.'),
          el('li', {}, 'Clique em Carregar sem compactação e escolha a pasta extraída (com manifest.json).'),
          el('li', {}, 'Fixe o ícone do AIOffice na barra do Chrome para abrir o painel lateral.'),
        ),
      ),
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Atualizando da versão 2.x?'),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Não remova a extensão antiga (remover apaga preferências). Feche o Chrome, extraia o novo ZIP por cima da mesma pasta e abra o Chrome de novo.',
        ),
      ),
    ];
  }

  function renderTools(): HTMLElement[] {
    const providers = summarizeProviders(options.agents());
    return [
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Ferramentas de IA vistas nesta sessão'),
        providers.length
          ? el(
            'ul',
            { class: 'ws-tool-list' },
            ...providers.map((p) =>
              el(
                'li',
                { class: 'ws-tool-row' },
                el('strong', {}, p.label),
                el(
                  'span',
                  { class: 'ws-tool-meta' },
                  `${p.count} ${p.count === 1 ? 'agente' : 'agentes'}${p.subagents ? ` (${p.subagents} sub)` : ''} · ${
                    p.interactive > 0 ? 'conversa por cópia' : 'somente observação'
                  }`,
                ),
              ),
            ),
          )
          : el('p', { class: 'ws-set-hint' }, 'Nenhum agente ativo detectado agora. Abra uma sessão do Claude Code, Codex, OMP ou Antigravity nesta máquina.'),
      ),
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Instalação de CLIs e Orquestrador-Maestro'),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Hoje o AIOffice usa as ferramentas já instaladas nesta máquina, inclusive as que a versão 2 baixou. Instalar e atualizar Codex, Claude Code e OMP por aqui, e conferir o Orquestrador-Maestro, ainda não estão prontos nesta versão.',
        ),
      ),
    ];
  }

  function renderAbout(): HTMLElement[] {
    const words = formatUpdateState(updateState);
    const hasDesktopCheck = !!desktop?.checkForUpdates;
    return [
      el(
        'section',
        { class: 'ws-set-sec' },
        el('h3', {}, 'Sobre o AiOffice'),
        el(
          'p',
          { class: 'ws-set-hint' },
          hasDesktopCheck
            ? 'Rodando no aplicativo de computador. Atualizações são sempre conferidas e só baixam/instalam com a sua confirmação.'
            : 'Rodando pelo navegador. A atualização automática fica disponível quando o AiOffice abre pelo aplicativo instalado.',
        ),
        words
          ? el('p', { class: `ws-set-badge ws-tone-${words.tone}` }, `${words.label} — ${words.title}`)
          : hasDesktopCheck
            ? el('p', { class: 'ws-set-hint' }, checkingUpdate ? 'Verificando se há versão nova…' : 'Nenhuma atualização pendente informada no momento.')
            : null,
        el(
          'div',
          { class: 'ws-set-row' },
          hasDesktopCheck
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action ws-primary',
                disabled: checkingUpdate,
                onclick: () => {
                  checkingUpdate = true;
                  render();
                  void desktop?.checkForUpdates?.().finally(() => {
                    checkingUpdate = false;
                    render();
                  });
                },
              },
              checkingUpdate ? 'Verificando…' : 'Verificar atualizações',
            )
            : null,
          el(
            'a',
            {
              class: 'ws-action ws-link-btn',
              href: RELEASES_URL,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            'Ver versões no GitHub',
          ),
        ),
      ),
    ];
  }

  function render(): void {
    if (!openState) return;
    renderTabs();
    const nodes =
      activeTab === 'general'
        ? renderGeneral()
        : activeTab === 'scene'
          ? renderScene()
          : activeTab === 'extension'
            ? renderExtension()
            : activeTab === 'tools'
              ? renderTools()
              : renderAbout();
    body.replaceChildren(...nodes);
  }

  const api: SettingsDialog = {
    el: card,
    isOpen: () => openState,
    open(tab) {
      if (!openState) opener = document.activeElement as HTMLElement | null;
      if (tab) activeTab = tab;
      openState = true;
      card.hidden = false;
      refreshDesktop();
      render();
      card.querySelector<HTMLElement>('.ws-x')?.focus();
    },
    close(refocus = true) {
      if (!openState) return;
      openState = false;
      card.hidden = true;
      options.onClose?.();
      if (refocus && opener?.isConnected) opener.focus();
    },
    refresh() {
      // Não recria a aba Cena/Geral enquanto o usuário ajusta controles interativos (volume/horários).
      if (openState && activeTab !== 'scene' && activeTab !== 'general') render();
    },
  };

  return api;
}
