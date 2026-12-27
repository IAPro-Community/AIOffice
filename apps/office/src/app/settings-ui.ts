/**
 * Painel unificado de Configurações (Geral, Cena, Extensão, Ferramentas e Sobre).
 * Concentra avisos do sistema, sons e cenários ao vivo, guia interativo da Extensão do Chrome,
 * gestão de Ferramentas de IA (Codex CLI, Claude Code, oh-my-pi), Orquestrador-Maestro e Sobre.
 */
import type { AgentSnapshot, QuotaAccount } from '@aioffice3/protocol';
import { createAboutSection, type AboutSection } from './about.ts';
import type { DesktopBridge, DesktopFeatures } from './desktop.ts';
import { parentIdOf, providerName } from '../agents/words.ts';
import {
  CHROME_EXTENSIONS_PAGE,
  CHROME_EXTENSION_ZIP_URL,
  CHROME_INSTALL_GUIDE_URL,
  RELEASES_URL,
  createChromeExtensionController,
  resolveChromeExtensionBridge,
  summarizeExtensionConnection,
} from './settings-extension.ts';
import {
  INTEGRATION_CAPABILITIES,
  buildIntegrationsModel,
} from './settings-integrations.ts';
import {
  createHubIntegrationsController,
  formatHubIntegrationBadge,
  formatHubIntegrationDetail,
  type HubIntegration,
  type HubIntegrationId,
} from './settings-hub-integrations.ts';
import {
  createToolsController,
  formatMaestroSummary,
  formatToolStatus,
  formatToolVersion,
  resolveToolsBridge,
  type MaestroFetch,
  type ProviderToolItem,
} from './settings-tools.ts';

export { CHROME_EXTENSION_ZIP_URL, RELEASES_URL, CHROME_EXTENSIONS_PAGE };

export type SettingsTab = 'general' | 'scene' | 'extension' | 'tools' | 'about';

export interface SettingsDialogOptions {
  link: 'hub' | 'local';
  /** Versão da central que respondeu, para a aba Sobre. */
  hubVersion?: string;
  agents(): readonly AgentSnapshot[];
  /** Estado ao vivo da conexão (para o quadro "O que cada fonte oferece", separado do replay). */
  stale?: () => boolean;
  isReplaying?: () => boolean;
  quotas?: () => readonly QuotaAccount[];
  quotasNow?: () => number;
  desktop?: DesktopBridge | null;
  fetchImpl?: MaestroFetch;
  notifyEnabled(): boolean;
  toggleNotify(): Promise<void>;
  onTestNotify(): void;
  onOpenCharacters?: () => void;
  /** Abre o painel de acesso pelo celular (parear, aparelhos, encerrar). Só existe com a central ligada. */
  onOpenPhone?: () => void;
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
  let features: DesktopFeatures | null = null;
  // Aba Sobre: o mesmo bloco do botão da versão na barra de cima (about.ts), criado na primeira vez que a aba abre.
  let aboutSection: AboutSection | null = null;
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
  const toolsBridge = resolveToolsBridge(options.desktop);
  const extBridge = resolveChromeExtensionBridge(options.desktop);
  let toolsManagedHost: HTMLElement | null = null;
  let toolsHubIntHost: HTMLElement | null = null;
  let toolsSessionHost: HTMLElement | null = null;
  let extStatusHost: HTMLElement | null = null;
  let lastSessionKey = '';
  let confirmIntegration: { id: HubIntegrationId; action: 'install' | 'remove' } | null = null;

  const toolsCtrl = createToolsController({
    link: options.link,
    desktop: options.desktop,
    fetchImpl: options.fetchImpl,
    onChange: () => {
      if (openState && activeTab === 'tools') renderToolsManaged();
    },
  });

  const hubIntCtrl = createHubIntegrationsController({
    link: options.link,
    fetchImpl: options.fetchImpl,
    onChange: () => {
      if (openState && activeTab === 'tools') renderToolsHubIntegrations();
    },
  });

  const extCtrl = createChromeExtensionController({
    desktop: options.desktop,
    onChange: () => {
      if (openState && activeTab === 'extension') renderExtensionStatus();
    },
  });

  function refreshDesktop(): void {
    aboutSection?.refresh();
    if (desktop?.getFeatures) {
      void desktop.getFeatures().then((f) => {
        features = f;
        if (openState && activeTab === 'general') render();
        else if (openState && activeTab === 'tools') renderToolsSession(true);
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
              const prev = activeTab;
              activeTab = t.key;
              if (prev === 'tools' && activeTab !== 'tools') {
                toolsCtrl.stopPolling();
                hubIntCtrl.stopPolling();
                confirmIntegration = null;
              }
              if (activeTab === 'tools') {
                void toolsCtrl.load();
                void hubIntCtrl.load();
              }
              if (activeTab === 'extension') void extCtrl.load();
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
      options.onOpenPhone
        ? el(
          'section',
          { class: 'ws-set-sec', 'data-sec': 'phone' },
          el('h3', {}, 'Acesso pelo celular'),
          el(
            'p',
            { class: 'ws-set-hint' },
            'Parear um celular, ver os aparelhos com acesso e encerrar o acesso. Vem desligado e nada abre sem o seu pedido.',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              onclick: () => {
                api.close(false);
                options.onOpenPhone?.();
              },
            },
            'Abrir Acesso pelo celular',
          ),
        )
        : null,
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

  function renderExtensionStatus(): void {
    if (!extStatusHost) return;
    const st = extCtrl.state();
    const summary = summarizeExtensionConnection(st, options.link);
    const canCheck = st.bridgeAvailable;
    const canRepairBtn = summary.canRepair && typeof extBridge?.repairChromeExtensionHost === 'function';

    const children: (HTMLElement | null)[] = [
      el('h3', {}, 'Estado da ligação com o aplicativo'),
      el(
        'div',
        { class: `ws-ext-status ws-tone-${summary.tone}`, role: summary.tone === 'warn' ? 'alert' : 'status' },
        el('strong', {}, summary.headline),
        el('p', { class: 'ws-set-hint' }, summary.detail),
      ),
      st.notice ? el('p', { class: 'ws-set-status', role: 'status' }, st.notice) : null,
      canCheck
        ? el(
          'div',
          { class: 'ws-set-row' },
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              disabled: st.loading || st.repairing,
              onclick: () => void extCtrl.load(),
            },
            st.loading ? 'Verificando…' : 'Verificar ligação',
          ),
          canRepairBtn
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action ws-primary',
                disabled: st.loading || st.repairing,
                onclick: () => void extCtrl.repair(),
              },
              st.repairing ? 'Configurando…' : 'Configurar conector',
            )
            : null,
        )
        : !st.inDesktopApp
          ? el(
            'div',
            { class: 'ws-set-row' },
            el(
              'a',
              {
                class: 'ws-action ws-link-btn',
                href: RELEASES_URL,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              'Baixar AIOffice de computador',
            ),
          )
          : null,
    ];
    extStatusHost.replaceChildren(...children.filter((n): n is HTMLElement => n !== null));
  }

  function renderExtension(): HTMLElement[] {
    extStatusHost = el('section', { class: 'ws-set-sec', 'data-sec': 'chrome-extension-status' });
    renderExtensionStatus();
    return [
      extStatusHost,
      el(
        'section',
        { class: 'ws-set-sec', 'data-sec': 'chrome-extension-download' },
        el('h3', {}, 'Pacote da Extensão do Chrome'),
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
          el(
            'a',
            {
              class: 'ws-action ws-link-btn',
              href: CHROME_INSTALL_GUIDE_URL,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            'Ver guia oficial do Chrome',
          ),
        ),
        el(
          'p',
          { class: 'ws-set-hint' },
          'Instalação em modo de desenvolvedor: o Chrome não carrega a extensão diretamente do ZIP.',
        ),
      ),
      el(
        'section',
        { class: 'ws-set-sec', 'data-sec': 'chrome-extension-steps' },
        el('h3', {}, 'Como instalar no Chrome'),
        el(
          'ol',
          { class: 'ws-steps' },
          el('li', {}, 'Baixe o ZIP pelo botão acima e extraia para uma pasta permanente (o Chrome lê dessa pasta sempre que abre).'),
          el(
            'li',
            {},
            el('span', {}, 'No Chrome, abra este endereço:'),
            el(
              'div',
              { class: 'ws-copy-row' },
              el('code', { class: 'ws-code' }, CHROME_EXTENSIONS_PAGE),
              el(
                'button',
                {
                  type: 'button',
                  class: 'ws-action',
                  'aria-label': 'Copiar endereço chrome://extensions',
                  onclick: () => void copyChromeAddress(),
                },
                'Copiar endereço',
              ),
            ),
            copyStatusText ? el('p', { class: 'ws-set-status', role: 'status', 'aria-live': 'polite' }, copyStatusText) : null,
          ),
          el('li', {}, 'Ative o Modo do desenvolvedor no canto superior direito da página de Extensões.'),
          el('li', {}, 'Clique em Carregar sem compactação e escolha a pasta extraída que contém manifest.json.'),
          el('li', {}, 'Fixe o ícone do AIOffice na barra do Chrome e abra o painel lateral.'),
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

  function renderToolCard(tool: ProviderToolItem, anyBusy: boolean, cancellingInstall: boolean): HTMLElement {
    const status = formatToolStatus(tool);
    const installing = tool.state === 'installing';
    const canInstallFn = typeof toolsBridge?.installProviderTool === 'function';
    const canCancelFn = typeof toolsBridge?.cancelProviderInstall === 'function';
    const canLoginFn = typeof toolsBridge?.openProviderLogin === 'function';

    const progressNode = installing
      ? el(
        'div',
        { class: 'ws-progress-wrap' },
        el(
          'div',
          {
            class: 'ws-progress-track',
            role: 'progressbar',
            'aria-label': `Andamento da instalação de ${tool.name}`,
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-valuenow': tool.progress,
          },
          el('div', { class: 'ws-progress-fill', style: `width:${tool.progress}%` }),
        ),
        el('span', { class: 'ws-progress-pct' }, `${tool.progress}%`),
        el(
          'button',
          {
            type: 'button',
            class: 'ws-action',
            disabled: cancellingInstall || !canCancelFn,
            onclick: () => void toolsCtrl.cancelInstall(),
          },
          cancellingInstall ? 'Cancelando…' : 'Cancelar',
        ),
      )
      : null;

    const actionsRow = !installing
      ? el(
        'div',
        { class: 'ws-set-row ws-tool-actions' },
        tool.supported && tool.canInstall && canInstallFn
          ? el(
            'button',
            {
              type: 'button',
              class: `ws-action${tool.installed ? '' : ' ws-primary'}`,
              disabled: anyBusy,
              onclick: () => void toolsCtrl.installTool(tool.id),
            },
            tool.installed ? 'Atualizar' : 'Instalar',
          )
          : null,
        tool.installed && canLoginFn
          ? el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              disabled: anyBusy,
              onclick: () => void toolsCtrl.openLogin(tool.id),
            },
            'Abrir login',
          )
          : null,
      )
      : null;

    return el(
      'li',
      { class: `ws-tool-card ws-tool-${status.tone}`, 'data-tool-id': tool.id },
      el(
        'div',
        { class: 'ws-tool-card-head' },
        el('strong', {}, tool.name),
        el('span', { class: `ws-tool-ver${tool.installed ? ' ws-ver-ok' : ''}` }, formatToolVersion(tool)),
      ),
      el(
        'p',
        { class: `ws-tool-status ws-tool-status-${status.tone}`, role: tool.state === 'error' ? 'alert' : 'status' },
        status.text,
      ),
      progressNode,
      actionsRow && actionsRow.childNodes.length ? actionsRow : null,
    );
  }

  function renderToolsManaged(): void {
    if (!toolsManagedHost) return;
    const st = toolsCtrl.state();
    const anyBusy = st.activeToolAction !== null || st.tools.some((t) => t.state === 'installing');
    const canRestartFn = typeof toolsBridge?.restartAfterProviderInstall === 'function';

    const cliSection = el(
      'section',
      { class: 'ws-set-sec', 'data-sec': 'provider-tools' },
      el('h3', {}, 'Ferramentas de IA (CLIs)'),
      !st.desktopAvailable
        ? el(
          'p',
          { class: 'ws-set-hint' },
          'Instalar, atualizar ou abrir o login das ferramentas (Codex CLI, Claude Code e oh-my-pi) funciona apenas no aplicativo de computador.',
        )
        : null,
      st.desktopAvailable && st.restartRequired
        ? el(
          'div',
          { class: 'ws-set-banner ws-tone-info', role: 'status' },
          el(
            'div',
            { class: 'ws-set-banner-copy' },
            el('strong', {}, 'Reiniciar a central para ativar'),
            el('span', {}, 'Reinicie a central para ativar a ferramenta instalada nas sessões.'),
          ),
          canRestartFn
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action ws-primary',
                disabled: anyBusy,
                onclick: () => void toolsCtrl.restartApp(),
              },
              st.activeToolAction?.kind === 'restart' ? 'Reiniciando…' : 'Reiniciar a central',
            )
            : null,
        )
        : null,
      st.desktopAvailable && st.toolsNotice ? el('p', { class: 'ws-set-status', role: 'status' }, st.toolsNotice) : null,
      st.desktopAvailable && st.toolsError ? el('p', { class: 'ws-set-badge ws-tone-warn', role: 'alert' }, st.toolsError) : null,
      st.desktopAvailable && st.toolsLoading && !st.tools.length
        ? el('p', { class: 'ws-set-hint' }, 'Consultando ferramentas instaladas…')
        : null,
      st.desktopAvailable && st.tools.length
        ? el(
          'ul',
          { class: 'ws-tool-list' },
          ...st.tools.map((tool) => renderToolCard(tool, anyBusy, st.cancellingInstall)),
        )
        : null,
      st.desktopAvailable
        ? el(
          'p',
          { class: 'ws-set-hint' },
          'Uma instalação por vez. Abrir login inicia um terminal para entrar na sua conta; o AIOffice não vê sua senha.',
        )
        : null,
    );

    const maestroSummary = st.maestroStatus ? formatMaestroSummary(st.maestroStatus) : null;
    const maestroBusy =
      st.maestroRequesting ||
      st.maestroLoading ||
      st.maestroStatus?.state === 'checking' ||
      st.maestroStatus?.state === 'updating';

    const maestroSection = el(
      'section',
      { class: 'ws-set-sec', 'data-sec': 'maestro' },
      el('h3', {}, 'Orquestrador-Maestro'),
      st.maestroUnavailable
        ? el('p', { class: 'ws-set-hint' }, 'Orquestrador-Maestro indisponível nesta central.')
        : null,
      !st.maestroUnavailable && st.maestroLoading && !st.maestroStatus
        ? el('p', { class: 'ws-set-hint' }, 'Consultando Orquestrador-Maestro…')
        : null,
      !st.maestroUnavailable && (st.maestroError || maestroSummary)
        ? el(
          'p',
          {
            class: `ws-set-badge ws-tone-${st.maestroError ? 'warn' : maestroSummary!.tone}`,
            role: st.maestroError ? 'alert' : 'status',
          },
          st.maestroError ?? maestroSummary!.text,
        )
        : null,
      !st.maestroUnavailable && maestroSummary
        ? el('p', { class: 'ws-set-hint ws-maestro-ver' }, maestroSummary.versions)
        : null,
      // Aviso do Arquiteto na integração: o instalador oficial do Maestro escreve fora do AIOffice.
      !st.maestroUnavailable && (maestroSummary?.action === 'install' || maestroSummary?.action === 'update')
        ? el(
          'p',
          { class: 'ws-set-hint', 'data-hint': 'maestro-home' },
          'Instalar ou atualizar grava as regras do Maestro na sua pasta pessoal (.orquestrador) e ajusta as pastas das ferramentas de IA que ele configura. Nada é instalado sem o seu clique.',
        )
        : null,
      !st.maestroUnavailable
        ? el(
          'div',
          { class: 'ws-set-row' },
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              disabled: maestroBusy,
              onclick: () => void toolsCtrl.checkMaestro(),
            },
            st.maestroStatus?.state === 'checking' ? 'Verificando…' : 'Verificar no NPM',
          ),
          maestroSummary?.action === 'install'
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action ws-primary',
                disabled: maestroBusy,
                onclick: () => void toolsCtrl.installMaestro(),
              },
              'Instalar',
            )
            : null,
          maestroSummary?.action === 'update'
            ? el(
              'button',
              {
                type: 'button',
                class: 'ws-action ws-primary',
                disabled: maestroBusy,
                onclick: () => void toolsCtrl.updateMaestro(),
              },
              'Atualizar',
            )
            : null,
        )
        : null,
    );

    toolsManagedHost.replaceChildren(cliSection, maestroSection);
  }

  function renderHubIntegrationCard(item: HubIntegration, requestingId: HubIntegrationId | null, itemError?: string): HTMLElement {
    const badge = formatHubIntegrationBadge(item);
    const detail = formatHubIntegrationDetail(item);
    const working = item.state === 'working';
    const busy = working || requestingId !== null;
    const pending = confirmIntegration?.id === item.id ? confirmIntegration : null;
    const installWord = item.state === 'outdated' ? 'Atualizar' : 'Instalar';

    const confirmBox = pending && !working
      ? el(
        'div',
        { class: 'ws-int-confirm', role: 'region', 'aria-label': `Confirmar ação em ${item.name}` },
        el(
          'p',
          { class: 'ws-set-hint' },
          pending.action === 'install'
            ? `Confirmar instalação de ${item.name}? A central grava apenas os arquivos desta integração na pasta da ferramenta, sem alterar suas sessões.`
            : `Confirmar remoção de ${item.name}? A central desfaz apenas o que ela instalou e preserva o restante da sua configuração.`,
        ),
        el(
          'div',
          { class: 'ws-set-row' },
          el(
            'button',
            {
              type: 'button',
              class: `ws-action ${pending.action === 'install' ? 'ws-primary' : 'ws-danger-btn'}`,
              disabled: busy,
              onclick: () => {
                const chosen = pending;
                confirmIntegration = null;
                if (chosen.action === 'install') void hubIntCtrl.install(chosen.id);
                else void hubIntCtrl.remove(chosen.id);
              },
            },
            pending.action === 'install' ? `Confirmar: ${installWord}` : 'Confirmar: Remover',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'ws-action',
              disabled: busy,
              onclick: () => {
                confirmIntegration = null;
                renderToolsHubIntegrations();
              },
            },
            'Cancelar',
          ),
        ),
      )
      : null;

    const actions = !working && !pending && (item.canInstall || item.canRemove)
      ? el(
        'div',
        { class: 'ws-set-row ws-tool-actions' },
        item.canInstall
          ? el(
            'button',
            {
              type: 'button',
              class: `ws-action${item.state === 'missing' || item.state === 'outdated' ? ' ws-primary' : ''}`,
              disabled: busy,
              onclick: () => {
                confirmIntegration = { id: item.id, action: 'install' };
                renderToolsHubIntegrations();
              },
            },
            installWord,
          )
          : null,
        item.canRemove
          ? el(
            'button',
            {
              type: 'button',
              class: 'ws-action ws-danger-btn',
              disabled: busy,
              onclick: () => {
                confirmIntegration = { id: item.id, action: 'remove' };
                renderToolsHubIntegrations();
              },
            },
            'Remover',
          )
          : null,
      )
      : null;

    return el(
      'li',
      { class: `ws-tool-card ws-tool-${badge.tone}`, 'data-hub-int': item.id, 'data-hub-int-state': item.state },
      el(
        'div',
        { class: 'ws-tool-card-head' },
        el('strong', {}, item.name),
        el('span', { class: `ws-tool-ver${badge.tone === 'ok' ? ' ws-ver-ok' : ''}` }, badge.label),
      ),
      el(
        'p',
        { class: `ws-tool-status ws-tool-status-${badge.tone}`, role: item.state === 'error' ? 'alert' : 'status' },
        detail,
      ),
      item.accounts?.length
        ? el('p', { class: 'ws-set-hint' }, `Perfis: ${item.accounts.join(', ')}`)
        : null,
      itemError
        ? el('p', { class: 'ws-tool-status ws-tool-status-warn', role: 'alert' }, itemError)
        : null,
      confirmBox,
      actions,
    );
  }

  function renderToolsHubIntegrations(): void {
    if (!toolsHubIntHost) return;
    const st = hubIntCtrl.state();
    if (confirmIntegration && !st.items.some((i) => i.id === confirmIntegration?.id)) {
      confirmIntegration = null;
    }
    const children: (HTMLElement | null)[] = [
      el('h3', {}, 'Integrações'),
      el(
        'p',
        { class: 'ws-set-hint' },
        'Plugins, ganchos e pontes locais para falar com a sessão original. No aplicativo instalado, cada integração liga sozinha ao abrir quando a ferramenta está neste computador, como na 2.x. O que você remover aqui fica desligado até você ligar de novo.',
      ),
      st.unavailable
        ? el('p', { class: 'ws-set-hint', 'data-hub-int-unavailable': 'true' }, 'Integrações não disponíveis nesta central.')
        : null,
      !st.unavailable && st.loading && !st.items.length
        ? el('p', { class: 'ws-set-hint' }, 'Consultando integrações…')
        : null,
      !st.unavailable && st.error
        ? el('p', { class: 'ws-set-badge ws-tone-warn', role: 'alert' }, st.error)
        : null,
      !st.unavailable && st.items.length
        ? el(
          'ul',
          { class: 'ws-tool-list' },
          ...st.items.map((item) => renderHubIntegrationCard(item, st.requestingId, st.itemErrors[item.id])),
        )
        : null,
      !st.unavailable && !st.loading && !st.error && !st.items.length
        ? el('p', { class: 'ws-set-hint' }, 'Nenhuma integração informada pela central.')
        : null,
    ];
    toolsHubIntHost.replaceChildren(...children.filter((n): n is HTMLElement => n !== null));
  }

  function renderToolsSession(force = false): void {
    if (!toolsSessionHost) return;
    const agents = options.agents();
    const quotas = options.quotas?.() ?? [];
    const quotasNow = options.quotasNow?.() ?? Date.now();
    const stale = options.stale?.() ?? false;
    const replaying = options.isReplaying?.() ?? false;
    const model = buildIntegrationsModel({
      link: options.link,
      stale,
      replaying,
      agents,
      quotas,
      quotasNow,
      features,
    });
    const key = JSON.stringify([
      model.connection,
      model.providers.map((p) => [p.provider, p.statusLabel, p.sessionsLabel, p.capabilities]),
      model.inactive,
    ]);
    if (!force && key === lastSessionKey) return;
    lastSessionKey = key;

    toolsSessionHost.replaceChildren(
      el('h3', {}, 'O que cada fonte oferece'),
      el(
        'p',
        { class: 'ws-set-hint' },
        'Descoberta, mensagens, terminal, histórico, aprovações e uso por ferramenta. Uma fonte sem sessões observadas continua pronta para detectar a próxima.',
      ),
      el(
        'div',
        { class: `ws-int-conn ws-tone-${model.connection.tone}` },
        el(
          'div',
          { class: 'ws-int-conn-head' },
          el('strong', {}, 'Central local'),
          el('span', { class: `ws-tool-ver${model.connection.tone === 'ok' ? ' ws-ver-ok' : ''}` }, model.connection.label),
        ),
        el('p', { class: 'ws-set-hint' }, model.connection.note),
      ),
      el(
        'div',
        { class: 'ws-int-grid' },
        ...model.providers.map((prov) =>
          el(
            'article',
            { class: `ws-int-card ws-tool-${prov.statusTone}`, 'data-int-provider': prov.provider },
            el(
              'div',
              { class: 'ws-tool-card-head' },
              el('strong', {}, prov.name),
              el('span', { class: `ws-tool-ver${prov.statusTone === 'ok' ? ' ws-ver-ok' : ''}` }, prov.statusLabel),
            ),
            el('p', { class: 'ws-int-sessions' }, prov.sessionsLabel),
            el(
              'dl',
              { class: 'ws-int-caps' },
              ...INTEGRATION_CAPABILITIES.flatMap(({ key: capKey, label }) => [
                el('dt', {}, label),
                el('dd', {}, prov.capabilities[capKey]),
              ]),
            ),
            el(
              'details',
              { class: 'ws-details ws-int-notes' },
              el('summary', {}, 'Requisitos e observações'),
              el('p', { class: 'ws-set-hint' }, prov.notes),
            ),
          ),
        ),
      ),
      el(
        'div',
        { class: 'ws-int-subsec', 'data-sec': 'integrations-mcp' },
        el('h4', { class: 'ws-int-subtitle' }, 'Clientes MCP · ainda não nesta versão'),
        el('p', { class: 'ws-set-hint' }, model.mcp.summary),
        el(
          'dl',
          { class: 'ws-int-caps' },
          ...INTEGRATION_CAPABILITIES.flatMap(({ key: capKey, label }) => [
            el('dt', {}, label),
            el('dd', {}, model.mcp.capabilities[capKey]),
          ]),
        ),
        el('p', { class: 'ws-set-hint' }, model.mcp.note),
      ),
      el(
        'div',
        { class: 'ws-int-subsec', 'data-sec': 'integrations-inactive' },
        el('h4', { class: 'ws-int-subtitle' }, 'Integrações ainda incompletas'),
        el(
          'ul',
          { class: 'ws-tool-list' },
          ...model.inactive.map((item) =>
            el(
              'li',
              { class: 'ws-tool-row' },
              el('strong', {}, item.name),
              el('span', { class: 'ws-tool-meta' }, item.note),
            ),
          ),
        ),
      ),
    );
  }

  function renderTools(): HTMLElement[] {
    toolsManagedHost = el('div', { class: 'ws-tools-managed' });
    toolsHubIntHost = el('section', { class: 'ws-set-sec', 'data-sec': 'hub-integrations' });
    toolsSessionHost = el('section', { class: 'ws-set-sec', 'data-sec': 'session-providers' });
    renderToolsManaged();
    renderToolsHubIntegrations();
    renderToolsSession(true);
    return [toolsManagedHost, toolsHubIntHost, toolsSessionHost];
  }

  function renderAbout(): HTMLElement[] {
    aboutSection ??= createAboutSection({ link: options.link, hubVersion: options.hubVersion, desktop: options.desktop });
    return [el('section', { class: 'ws-set-sec', 'data-sec': 'about' }, el('h3', {}, 'Sobre o AIOffice'), aboutSection.el)];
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
      if (activeTab === 'tools') {
        void toolsCtrl.load();
        void hubIntCtrl.load();
      }
      if (activeTab === 'extension') void extCtrl.load();
      render();
      card.querySelector<HTMLElement>('.ws-x')?.focus();
    },
    close(refocus = true) {
      if (!openState) return;
      openState = false;
      card.hidden = true;
      toolsCtrl.stopPolling();
      hubIntCtrl.stopPolling();
      confirmIntegration = null;
      options.onClose?.();
      if (refocus && opener?.isConnected) opener.focus();
    },
    refresh() {
      // Não recria controles interativos enquanto o usuário usa Cena, Geral ou Ferramentas.
      if (!openState || activeTab === 'scene' || activeTab === 'general') return;
      if (activeTab === 'tools') {
        renderToolsSession();
        return;
      }
      render();
    },
  };

  return api;
}
