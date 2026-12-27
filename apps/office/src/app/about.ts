/**
 * Bloco "Sobre": versão em uso, situação da atualização e o botão de verificar, como na linha 2.x.
 * Dentro do aplicativo de computador o estado vem pela ponte `window.aiofficeDesktop`. No navegador
 * só há a versão da central: quem atualiza é o aplicativo.
 * Nada é baixado nem instalado por aqui: o botão só pede ao aplicativo, que pergunta antes de cada passo.
 */
import './about.css';
import { desktopBridge, type DesktopBridge } from './desktop.ts';

export type AboutTone = 'new' | 'ok' | 'busy' | 'warn' | 'off';

export interface AboutStatus {
  tone: AboutTone;
  text: string;
  /** Texto do botão. `null`: não há o que pedir neste estado. */
  action: string | null;
  /** Página da versão no GitHub, quando o aplicativo informou uma. */
  releaseUrl?: string;
}

export interface DesktopInfo {
  version: string;
  system: string;
  /** Como esta instalação recebe versão nova, em uma frase. */
  how: string;
}

export const RELEASES_URL = 'https://github.com/IAPro-Community/AIOffice/releases';
export const SITE_URL = 'https://github.com/IAPro-Community/AIOffice';

const CHECK = 'Verificar agora';
const version = (value: unknown): string => (typeof value === 'string' && /^[0-9][0-9A-Za-z.+-]{0,30}$/.test(value) ? value : '');
const message = (value: unknown): string => (typeof value === 'string' ? value.trim().slice(0, 200) : '');

/** Só endereço do próprio GitHub vira link na página. */
export function safeGithubUrl(url: unknown): string | undefined {
  return typeof url === 'string' && /^https:\/\/github\.com\/[^\s"'<>]+$/.test(url) ? url : undefined;
}

/** O que dizer e o que oferecer em cada estado do atualizador do aplicativo. */
export function aboutStatus(raw: unknown): AboutStatus {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const latest = version(s.latestVersion);
  const mine = version(s.currentVersion);
  const releaseUrl = safeGithubUrl(s.releaseUrl);
  const name = latest ? `versão ${latest}` : 'versão nova';
  switch (s.state) {
    case 'idle':
      return { tone: 'off', text: 'Ainda não verifiquei desde que o aplicativo abriu. Ele confere sozinho, de tempos em tempos.', action: CHECK };
    case 'checking':
      return { tone: 'busy', text: 'Verificando se há versão nova…', action: null };
    case 'current':
      return { tone: 'ok', text: latest ? `Você está na versão mais recente (${latest}).` : 'Você está na versão mais recente.', action: CHECK, releaseUrl };
    case 'ahead':
      return { tone: 'ok', text: mine && latest ? `Esta cópia (${mine}) está à frente da última versão publicada (${latest}).` : 'Esta cópia está à frente da última versão publicada.', action: CHECK, releaseUrl };
    case 'available':
      return { tone: 'new', text: `Há uma ${name} disponível. Nada é baixado sem você confirmar.`, action: latest ? `Baixar a versão ${latest}` : 'Baixar a versão nova', releaseUrl };
    case 'downloading': {
      const pct = typeof s.progress === 'number' && Number.isFinite(s.progress) ? Math.max(0, Math.min(100, Math.round(s.progress))) : 0;
      return { tone: 'busy', text: `Baixando a ${name}: ${pct}%. Você pode continuar usando.`, action: null, releaseUrl };
    }
    case 'downloaded':
      return { tone: 'new', text: `A ${name} foi baixada e conferida. Falta só você confirmar a instalação.`, action: 'Instalar agora', releaseUrl };
    case 'installing':
      return { tone: 'busy', text: 'Instalando. O aplicativo fecha e abre de novo; seus escritórios ficam.', action: null, releaseUrl };
    case 'error':
      return { tone: 'warn', text: `${message(s.message) || 'Não foi possível atualizar.'} A versão instalada continua funcionando.`, action: 'Tentar de novo', releaseUrl };
    case 'disabled':
      return { tone: 'off', text: message(s.message) || 'Esta cópia não consulta versões novas sozinha.', action: null };
    case 'manual':
      return { tone: 'off', text: 'Esta cópia não se atualiza sozinha. Baixe a versão nova na página de versões.', action: null };
    default:
      return { tone: 'off', text: 'O aplicativo não informou a situação da atualização.', action: null };
  }
}

const SYSTEMS: Record<string, string> = { linux: 'Linux', win32: 'Windows', darwin: 'macOS' };
const HOW: Record<string, string> = {
  automatic: 'Baixa a versão nova pelo aplicativo e pede sua confirmação antes de instalar.',
  'github-installer': 'Baixa o instalador oficial, confere se o arquivo é o publicado e pede sua confirmação antes de instalar.',
  'linux-portable': 'Baixa o pacote oficial, confere o arquivo e troca a pasta do aplicativo. A versão anterior fica guardada ao lado, com o final ".anterior".',
  'linux-deb': 'Baixa o pacote oficial, confere o arquivo e instala pelo sistema, que pede a sua senha.',
  manual: 'Você baixa o pacote novo na página de versões e instala por cima. Seus dados ficam na pasta de usuário.',
  disabled: 'A verificação de versão nova está desligada nesta cópia.',
};

export interface ChipWords {
  label: string;
  /** O mesmo aviso em uma palavra, para janela estreita. */
  short: string;
  tone: AboutTone;
  /** Há algo novo a dizer além do número da versão. */
  news: boolean;
}

/** O que o botão da barra de cima mostra: o número da versão ou, quando há novidade, a novidade em poucas palavras. */
export function chipWords(raw: unknown, shown: string): ChipWords {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const latest = version(s.latestVersion);
  switch (s.state) {
    case 'available':
      return { label: latest ? `Nova versão ${latest}` : 'Nova versão', short: 'Nova', tone: 'new', news: true };
    case 'downloading': {
      const pct = typeof s.progress === 'number' && Number.isFinite(s.progress) ? Math.max(0, Math.min(100, Math.round(s.progress))) : 0;
      return { label: `Baixando ${pct}%`, short: `${pct}%`, tone: 'busy', news: true };
    }
    case 'downloaded':
      return { label: latest ? `Instalar a ${latest}` : 'Instalar a versão nova', short: 'Nova', tone: 'new', news: true };
    case 'installing':
      return { label: 'Instalando…', short: '…', tone: 'busy', news: true };
    case 'error':
      return { label: 'Atualização falhou', short: '!', tone: 'warn', news: true };
    default:
      return { label: shown ? `v${shown}` : 'Sobre', short: 'i', tone: 'off', news: false };
  }
}

/** Lê a resposta de `getStatus` do aplicativo. `null`: resposta estranha ou sem versão. */
export function desktopInfo(raw: unknown): DesktopInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const v = version(s.version);
  if (!v) return null;
  return { version: v, system: SYSTEMS[String(s.platform)] ?? '', how: HOW[String(s.updateMode)] ?? '' };
}

/** Hora da última verificação, em palavras. */
export function checkedWords(at: number | null, now: number): string {
  if (at === null) return '';
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return 'Verificado agora há pouco.';
  if (minutes < 60) return `Verificado há ${minutes} min.`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `Verificado há ${hours} h.` : 'Verificado há mais de um dia.';
}

export interface AboutUi {
  open(): void;
  close(refocus?: boolean): void;
}

export interface AboutSourceOptions {
  /** `local`: central desligada. */
  link: 'hub' | 'local';
  /** Versão da central que respondeu. */
  hubVersion?: string;
  /** Só nos testes: troca a ponte do aplicativo. */
  desktop?: DesktopBridge | null;
}

export interface AboutOptions extends AboutSourceOptions {
  /** Barra de cima, onde entra o botão com o número da versão. */
  slot: HTMLElement;
}

/** O mesmo bloco, para caber dentro de outro painel (aba Sobre das Configurações). */
export interface AboutSection {
  readonly el: HTMLElement;
  /** Pergunta de novo ao aplicativo a versão e a situação da atualização. */
  refresh(): void;
}

/** Tudo o que o bloco mostra. O cartão da barra e a aba Sobre leem daqui, para dizerem sempre a mesma coisa. */
export interface AboutModel {
  link: 'hub' | 'local';
  hubVersion: string;
  hasDesktop: boolean;
  canUpdate: boolean;
  info: DesktopInfo | null;
  update: unknown;
  checkedAt: number | null;
  asking: boolean;
}

type Child = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (key === 'class') node.className = String(value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}
const link = (href: string, text: string): HTMLAnchorElement => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

/** Lê o aplicativo uma vez e acompanha os avisos dele. `onChange` é chamado a cada novidade, nunca dentro desta chamada. */
export function aboutSource(options: AboutSourceOptions, onChange: () => void): { model(): AboutModel; ask(): void; refresh(): void } {
  const desktop = options.desktop === undefined ? desktopBridge() : options.desktop;
  const { getStatus, getUpdateState, onUpdateState, checkForUpdates } = desktop ?? {};
  const canUpdate = !!desktop && typeof getUpdateState === 'function' && typeof onUpdateState === 'function' && typeof checkForUpdates === 'function';
  const hubVersion = version(options.hubVersion);
  let info: DesktopInfo | null = null;
  let update: unknown = null;
  let checkedAt: number | null = null;
  let asking = false;

  const take = (state: unknown): void => {
    const before = update && typeof update === 'object' ? (update as { state?: unknown }).state : undefined;
    const now = state && typeof state === 'object' ? (state as { state?: unknown }).state : undefined;
    if (before === 'checking' && now !== 'checking' && now !== 'error') checkedAt = Date.now();
    update = state;
    onChange();
  };
  function refresh(): void {
    if (canUpdate) void getUpdateState!.call(desktop).then(take).catch(() => undefined);
    if (desktop && typeof getStatus === 'function') {
      void getStatus.call(desktop).then((raw) => {
        info = desktopInfo(raw);
        onChange();
      }).catch(() => undefined);
    }
  }
  if (canUpdate) onUpdateState!.call(desktop, take);
  refresh();

  return {
    model: () => ({ link: options.link, hubVersion, hasDesktop: !!desktop, canUpdate, info, update, checkedAt, asking }),
    ask() {
      if (!canUpdate || asking) return;
      asking = true;
      onChange();
      void checkForUpdates!.call(desktop, { quiet: true }).catch(() => undefined).finally(() => {
        asking = false;
        onChange();
      });
    },
    refresh,
  };
}

/** As partes do bloco: versões, situação da atualização com o botão, e o rodapé. */
function aboutParts(m: AboutModel, ask: () => void): Node[] {
  const facts = el('dl', { class: 'ab-facts' });
  const fact = (name: string, value: string): void => { facts.append(el('dt', {}, name), el('dd', {}, value)); };
  if (m.info) fact('Aplicativo', m.info.system ? `${m.info.version} para ${m.info.system}` : m.info.version);
  if (m.hubVersion) fact('Central', m.hubVersion);
  if (!m.info && !m.hubVersion) fact('Versão', m.link === 'local' ? 'A central está desligada; a tela está no modo de exemplo.' : 'A central não informou a versão.');

  const parts: Child[] = [facts];
  const status = m.canUpdate ? aboutStatus(m.update) : null;
  if (status) {
    const button = status.action ? el('button', { type: 'button', class: 'ab-do', disabled: m.asking }, status.action) : null;
    button?.addEventListener('click', ask);
    const checked = status.tone === 'ok' || status.tone === 'new' ? checkedWords(m.checkedAt, Date.now()) : '';
    parts.push(el('section', { class: 'ab-up', 'data-tone': status.tone },
      el('h3', {}, 'Atualização'),
      el('p', { class: 'ab-state', role: 'status' }, el('span', { class: 'ab-dot', 'aria-hidden': 'true' }), status.text),
      checked ? el('p', { class: 'ab-note' }, checked) : null,
      el('div', { class: 'ab-row' }, button, link(status.releaseUrl ?? RELEASES_URL, status.releaseUrl ? 'Ver o que mudou' : 'Página de versões')),
      m.info?.how ? el('p', { class: 'ab-note' }, `Como esta cópia se atualiza: ${m.info.how.charAt(0).toLowerCase()}${m.info.how.slice(1)}`) : null));
  } else {
    parts.push(el('section', { class: 'ab-up', 'data-tone': 'off' },
      el('h3', {}, 'Atualização'),
      el('p', { class: 'ab-state' }, m.hasDesktop
        ? 'Este aplicativo é de uma versão que ainda não mostra a atualização na tela. Use o menu Ajuda.'
        : 'Você está vendo pelo navegador. Quem verifica e instala versão nova é o aplicativo de computador.'),
      el('div', { class: 'ab-row' }, link(RELEASES_URL, 'Página de versões'))));
  }
  parts.push(el('p', { class: 'ab-foot' }, 'Seus escritórios e conversas ficam na pasta de dados e não mudam na atualização. ', link(SITE_URL, 'Site do projeto')));
  return parts.filter((p): p is Node => p instanceof Node);
}

/** Troca o conteúdo sem perder o foco de quem estava no botão. */
function paint(host: HTMLElement, parts: Node[], fallback?: HTMLElement): void {
  const focused = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) && document.activeElement.classList.contains('ab-do');
  host.replaceChildren(...parts);
  if (focused) (host.querySelector<HTMLElement>('.ab-do:not([disabled])') ?? fallback)?.focus();
}

/** O bloco "Sobre" sem botão nem cartão próprios, para a aba Sobre das Configurações. */
export function createAboutSection(options: AboutSourceOptions): AboutSection {
  const host = el('div', { class: 'ab-body ab-embed' });
  const source = aboutSource(options, () => paint(host, aboutParts(source.model(), source.ask)));
  paint(host, aboutParts(source.model(), source.ask));
  return { el: host, refresh: () => source.refresh() };
}

/** Põe o botão da versão em `slot` e o painel "Sobre" na página. */
export function mountAbout(options: AboutOptions): AboutUi {
  const source = aboutSource(options, () => render());
  const hubVersion = version(options.hubVersion);
  let isOpen = false;

  const label = el('span', { class: 'ab-ver' }, hubVersion ? `v${hubVersion}` : 'Sobre');
  const mini = el('span', { class: 'ab-mini', 'aria-hidden': 'true' }, 'i');
  const launcher = el('button', { type: 'button', class: 'ab-launch', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', title: 'Sobre o AIOffice: versão e atualização' }, label, mini);
  launcher.setAttribute('aria-live', 'polite');
  launcher.addEventListener('click', () => (isOpen ? ui.close() : ui.open()));
  options.slot.append(launcher);

  const close = el('button', { type: 'button', class: 'ab-x', 'aria-label': 'Fechar' }, '×');
  close.addEventListener('click', () => ui.close());
  const body = el('div', { class: 'ab-body' });
  const card = el('aside', { class: 'ab-card', role: 'dialog', 'aria-label': 'Sobre o AIOffice', hidden: true },
    el('header', { class: 'ab-head' }, el('h2', {}, 'Sobre o AIOffice'), close), body);
  document.body.append(card);

  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    ui.close();
  });
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node | null;
    if (isOpen && target && !card.contains(target) && !launcher.contains(target)) ui.close(false);
  });

  function render(): void {
    const m = source.model();
    const shown = m.info?.version || hubVersion;
    const chip = chipWords(m.canUpdate ? m.update : null, shown);
    label.textContent = chip.label;
    mini.textContent = chip.short;
    launcher.title = chip.news ? `${chip.label} (clique para ver)` : 'Sobre o AIOffice: versão e atualização';
    launcher.dataset.tone = chip.tone;
    launcher.setAttribute('aria-label', `Sobre o AIOffice${shown ? `, versão ${shown}` : ''}${chip.news ? `. ${chip.label}` : ''}`);
    if (isOpen) paint(body, aboutParts(m, source.ask), close);
  }

  function position(): void {
    const box = launcher.getBoundingClientRect();
    const width = Math.min(380, innerWidth - 16);
    card.style.width = `${width}px`;
    card.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, box.right - width))}px`;
    card.style.top = `${Math.round(box.bottom + 8)}px`;
  }

  const ui: AboutUi = {
    open() {
      isOpen = true;
      card.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      position();
      render();
      close.focus();
    },
    close(refocus = true) {
      if (!isOpen) return;
      isOpen = false;
      card.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      if (refocus) launcher.focus();
    },
  };

  addEventListener('resize', () => {
    if (isOpen) position();
  });
  render();
  return ui;
}
