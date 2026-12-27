/**
 * Modelo, ponte de Ferramentas (Codex CLI, Claude Code, oh-my-pi) e cliente do Orquestrador-Maestro
 * para a aba Ferramentas das Configurações (D07 e D08).
 */

export type ProviderToolId = 'codex' | 'claude' | 'omp';
export type ProviderToolStateKind = 'missing' | 'installed' | 'installing' | 'error' | 'cancelled';
export type ProviderToolPhase = 'preparing' | 'downloading' | 'verifying' | 'activating' | 'complete';

export interface ProviderToolItem {
  id: ProviderToolId;
  name: string;
  supported: boolean;
  canInstall: boolean;
  installed: boolean;
  version?: string;
  state: ProviderToolStateKind;
  phase?: ProviderToolPhase;
  progress: number;
  error?: string;
  errorCode?: string;
}

export interface ProviderToolEvent {
  id: ProviderToolId;
  state: ProviderToolStateKind | 'settled';
  phase?: ProviderToolPhase;
  progress?: number;
  version?: string;
  error?: string;
  restartRequired?: boolean;
}

export interface ProviderToolsBridge {
  getProviderTools?(): Promise<unknown>;
  installProviderTool?(id: ProviderToolId): Promise<unknown>;
  cancelProviderInstall?(): Promise<unknown>;
  openProviderLogin?(id: ProviderToolId): Promise<unknown>;
  restartAfterProviderInstall?(): Promise<unknown>;
  onProviderToolsState?(listener: (event: unknown) => void): () => void;
}

export type MaestroState = 'checking' | 'ok' | 'missing' | 'updating' | 'blocked' | 'error';

export interface MaestroStatus {
  state: MaestroState;
  installed: boolean;
  installedVersion?: string;
  latestVersion?: string;
  checkedAt?: number;
  available: boolean;
  canUpdate?: boolean;
  message?: string;
  error?: string;
}

export type MaestroFetch = (input: string, init?: RequestInit) => Promise<Response>;

export const PROVIDER_TOOL_IDS: readonly ProviderToolId[] = ['codex', 'claude', 'omp'];

export const PROVIDER_TOOL_NAMES: Record<ProviderToolId, string> = {
  codex: 'Codex CLI',
  claude: 'Claude Code',
  omp: 'oh-my-pi (OMP)',
};

const VALID_TOOL_STATES: ReadonlySet<string> = new Set(['missing', 'installed', 'installing', 'error', 'cancelled']);
const VALID_TOOL_PHASES: ReadonlySet<string> = new Set(['preparing', 'downloading', 'verifying', 'activating', 'complete']);
const VALID_MAESTRO_STATES: ReadonlySet<string> = new Set(['checking', 'ok', 'missing', 'updating', 'blocked', 'error']);

function isToolId(value: unknown): value is ProviderToolId {
  return value === 'codex' || value === 'claude' || value === 'omp';
}

function clampProgress(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function cleanText(value: unknown, max = 300): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanVersion(value: unknown): string | undefined {
  const text = cleanText(value, 48);
  if (!text) return undefined;
  return /^[0-9A-Za-z._+-]+$/.test(text) ? text : undefined;
}

export function resolveToolsBridge(desktop?: unknown): ProviderToolsBridge | null {
  if (desktop === null) return null;
  const candidate = desktop ?? (globalThis as { aiofficeDesktop?: unknown }).aiofficeDesktop;
  return candidate && typeof candidate === 'object' ? (candidate as ProviderToolsBridge) : null;
}

export function hasProviderToolsBridge(bridge: ProviderToolsBridge | null): boolean {
  return !!bridge && typeof bridge.getProviderTools === 'function';
}

export function parseProviderTools(raw: unknown): ProviderToolItem[] | null {
  if (!Array.isArray(raw)) return null;
  const byId = new Map<ProviderToolId, ProviderToolItem>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (!isToolId(rec.id)) continue;
    const id = rec.id;
    const state: ProviderToolStateKind =
      typeof rec.state === 'string' && VALID_TOOL_STATES.has(rec.state)
        ? (rec.state as ProviderToolStateKind)
        : rec.installed === true
          ? 'installed'
          : 'missing';
    const phase =
      typeof rec.phase === 'string' && VALID_TOOL_PHASES.has(rec.phase)
        ? (rec.phase as ProviderToolPhase)
        : undefined;
    const version = cleanVersion(rec.version);
    const error = cleanText(rec.error);
    const errorCode = cleanText(rec.errorCode, 80);
    byId.set(id, {
      id,
      name: cleanText(rec.name, 60) ?? PROVIDER_TOOL_NAMES[id],
      supported: rec.supported === true,
      canInstall: rec.canInstall === true,
      installed: rec.installed === true,
      ...(version ? { version } : {}),
      state,
      ...(phase ? { phase } : {}),
      progress: clampProgress(rec.progress),
      ...(error ? { error } : {}),
      ...(errorCode ? { errorCode } : {}),
    });
  }
  const ordered: ProviderToolItem[] = [];
  for (const id of PROVIDER_TOOL_IDS) {
    const found = byId.get(id);
    if (found) ordered.push(found);
  }
  return ordered;
}

export function parseProviderToolEvent(raw: unknown): ProviderToolEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (!isToolId(rec.id)) return null;
  const stateRaw = typeof rec.state === 'string' ? rec.state : '';
  if (stateRaw !== 'settled' && !VALID_TOOL_STATES.has(stateRaw)) return null;
  const phase =
    typeof rec.phase === 'string' && VALID_TOOL_PHASES.has(rec.phase)
      ? (rec.phase as ProviderToolPhase)
      : undefined;
  const progress = typeof rec.progress === 'number' && Number.isFinite(rec.progress) ? clampProgress(rec.progress) : undefined;
  const version = cleanVersion(rec.version);
  const error = cleanText(rec.error);
  return {
    id: rec.id,
    state: stateRaw as ProviderToolEvent['state'],
    ...(phase ? { phase } : {}),
    ...(progress !== undefined ? { progress } : {}),
    ...(version ? { version } : {}),
    ...(error ? { error } : {}),
    ...(rec.restartRequired === true ? { restartRequired: true } : {}),
  };
}

export function applyProviderToolEvent(
  tools: readonly ProviderToolItem[],
  event: ProviderToolEvent,
): { tools: ProviderToolItem[]; settled: boolean; restartRequired: boolean } {
  if (event.state === 'settled') {
    return { tools: [...tools], settled: true, restartRequired: event.restartRequired === true };
  }
  const list = tools.map((t) => ({ ...t }));
  let index = list.findIndex((t) => t.id === event.id);
  if (index === -1) {
    list.push({
      id: event.id,
      name: PROVIDER_TOOL_NAMES[event.id],
      supported: true,
      canInstall: true,
      installed: false,
      state: 'missing',
      progress: 0,
    });
    index = list.length - 1;
  }
  const current = list[index];
  const next: ProviderToolItem = {
    ...current,
    state: event.state,
    installed: event.state === 'installed' ? true : current.installed,
    progress: event.progress !== undefined ? event.progress : event.state === 'installed' ? 100 : current.progress,
    phase: event.phase ?? (event.state === 'installing' ? current.phase : undefined),
    version: event.version ?? current.version,
    error: event.state === 'error' ? event.error ?? current.error : undefined,
  };
  list[index] = next;
  return { tools: list, settled: false, restartRequired: event.restartRequired === true };
}

export function formatToolVersion(tool: ProviderToolItem): string {
  if (!tool.supported) return 'Indisponível neste sistema';
  if (tool.installed) return tool.version ? `v${tool.version}` : 'instalada';
  return 'não instalada';
}

export function formatToolPhase(tool: ProviderToolItem): string {
  const pct = tool.progress > 0 ? ` ${tool.progress}%` : '';
  switch (tool.phase) {
    case 'preparing':
      return 'Preparando instalação…';
    case 'downloading':
      return `Baixando…${pct}`;
    case 'verifying':
      return 'Verificando arquivos…';
    case 'activating':
      return 'Ativando ferramenta…';
    case 'complete':
      return 'Finalizando instalação…';
    default:
      return `Instalando…${pct}`;
  }
}

export function formatToolStatus(tool: ProviderToolItem): { text: string; tone: 'ok' | 'info' | 'busy' | 'warn' } {
  if (!tool.supported) return { text: 'Não disponível neste sistema operacional.', tone: 'info' };
  if (tool.state === 'installing') return { text: formatToolPhase(tool), tone: 'busy' };
  if (tool.state === 'error') return { text: tool.error || 'Não foi possível concluir a instalação.', tone: 'warn' };
  if (tool.state === 'cancelled') return { text: 'Instalação cancelada.', tone: 'info' };
  if (tool.installed) return { text: tool.version ? `Instalada · v${tool.version}` : 'Instalada', tone: 'ok' };
  if (!tool.canInstall) return { text: 'Não instalada · instalação indisponível neste modo.', tone: 'info' };
  return { text: 'Não instalada', tone: 'info' };
}

export function parseMaestroStatus(raw: unknown): MaestroStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.state !== 'string' || !VALID_MAESTRO_STATES.has(rec.state)) return null;
  if (typeof rec.installed !== 'boolean' || typeof rec.available !== 'boolean') return null;
  const installedVersion = cleanVersion(rec.installedVersion);
  const latestVersion = cleanVersion(rec.latestVersion);
  const checkedAt = typeof rec.checkedAt === 'number' && Number.isFinite(rec.checkedAt) ? rec.checkedAt : undefined;
  const canUpdate = typeof rec.canUpdate === 'boolean' ? rec.canUpdate : undefined;
  const message = cleanText(rec.message);
  const error = cleanText(rec.error);
  return {
    state: rec.state as MaestroState,
    installed: rec.installed,
    ...(installedVersion ? { installedVersion } : {}),
    ...(latestVersion ? { latestVersion } : {}),
    ...(checkedAt !== undefined ? { checkedAt } : {}),
    available: rec.available,
    ...(canUpdate !== undefined ? { canUpdate } : {}),
    ...(message ? { message } : {}),
    ...(error ? { error } : {}),
  };
}

export function formatMaestroSummary(status: MaestroStatus): {
  tone: 'ok' | 'info' | 'busy' | 'warn';
  text: string;
  versions: string;
  action: 'install' | 'update' | null;
} {
  const installedLabel = status.installed
    ? status.installedVersion
      ? `Instalada: v${status.installedVersion}`
      : 'Instalado'
    : 'Não instalado';
  const latestLabel = status.latestVersion ? `NPM: v${status.latestVersion}` : 'NPM: ainda não consultado';
  const versions = `${installedLabel} · ${latestLabel}`;

  const canInstall = status.state === 'missing' && status.canUpdate === true;
  const canUpdate = status.installed && status.available && !!status.latestVersion && status.canUpdate === true;
  const action: 'install' | 'update' | null = canInstall ? 'install' : canUpdate ? 'update' : null;

  switch (status.state) {
    case 'checking':
      return { tone: 'busy', text: status.message || 'Verificando o Orquestrador-Maestro no NPM…', versions, action: null };
    case 'updating':
      return { tone: 'busy', text: status.message || 'Instalando ou atualizando o Orquestrador-Maestro…', versions, action: null };
    case 'missing':
      return {
        tone: 'warn',
        text: status.message || 'Orquestrador-Maestro não está instalado neste computador.',
        versions,
        action,
      };
    case 'blocked':
      return { tone: 'warn', text: status.message || 'A ação do Orquestrador-Maestro está bloqueada no momento.', versions, action: null };
    case 'error':
      return {
        tone: 'warn',
        text: status.error || status.message || 'Não foi possível consultar ou atualizar o Orquestrador-Maestro.',
        versions,
        action: null,
      };
    case 'ok':
      if (status.available && status.latestVersion) {
        return {
          tone: 'info',
          text: `Há uma versão mais nova no NPM (v${status.latestVersion}).`,
          versions,
          action,
        };
      }
      return { tone: 'ok', text: 'Orquestrador-Maestro instalado e atualizado.', versions, action };
  }
}

export interface ToolsControllerOptions {
  link: 'hub' | 'local';
  desktop?: unknown;
  fetchImpl?: MaestroFetch;
  pollIntervalMs?: number;
  onChange(): void;
}

export interface ToolsControllerState {
  desktopAvailable: boolean;
  toolsLoading: boolean;
  tools: readonly ProviderToolItem[];
  toolsError: string | null;
  toolsNotice: string | null;
  activeToolAction: { kind: 'install' | 'login' | 'restart'; id?: ProviderToolId } | null;
  cancellingInstall: boolean;
  restartRequired: boolean;
  maestroLoading: boolean;
  maestroUnavailable: boolean;
  maestroStatus: MaestroStatus | null;
  maestroError: string | null;
  maestroRequesting: boolean;
}

export interface ToolsController {
  state(): ToolsControllerState;
  load(): Promise<void>;
  loadTools(): Promise<void>;
  loadMaestro(): Promise<void>;
  installTool(id: ProviderToolId): Promise<void>;
  cancelInstall(): Promise<void>;
  openLogin(id: ProviderToolId): Promise<void>;
  restartApp(): Promise<void>;
  checkMaestro(): Promise<void>;
  installMaestro(): Promise<void>;
  updateMaestro(): Promise<void>;
  stopPolling(): void;
  dispose(): void;
}

const DEFAULT_POLL_MS = 1200;
const MAX_MAESTRO_POLLS = 180;

export function createToolsController(options: ToolsControllerOptions): ToolsController {
  const bridge = resolveToolsBridge(options.desktop);
  const desktopAvailable = hasProviderToolsBridge(bridge);
  const fetchFn: MaestroFetch | null =
    options.fetchImpl ?? (typeof globalThis.fetch === 'function' ? (input, init) => globalThis.fetch(input, init) : null);
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_MS;

  let toolsLoading = false;
  let tools: ProviderToolItem[] = [];
  let toolsError: string | null = null;
  let toolsNotice: string | null = null;
  let activeToolAction: ToolsControllerState['activeToolAction'] = null;
  let cancellingInstall = false;
  let restartRequired = false;

  let maestroLoading = false;
  let maestroUnavailable = false;
  let maestroStatus: MaestroStatus | null = null;
  let maestroError: string | null = null;
  let maestroRequesting = false;
  let maestroPollTimer: ReturnType<typeof setTimeout> | null = null;
  let maestroPolls = 0;
  let disposed = false;

  const unsubscribe =
    desktopAvailable && bridge?.onProviderToolsState
      ? bridge.onProviderToolsState((rawEvent) => {
          if (disposed) return;
          const ev = parseProviderToolEvent(rawEvent);
          if (!ev) return;
          const applied = applyProviderToolEvent(tools, ev);
          tools = applied.tools;
          if (applied.restartRequired) restartRequired = true;
          if (ev.state === 'installing') toolsError = null;
          if (applied.settled) {
            cancellingInstall = false;
            void loadTools();
          }
          notify();
        })
      : null;

  function notify(): void {
    if (!disposed) options.onChange();
  }

  function hasInstallingTool(): boolean {
    return activeToolAction !== null || tools.some((t) => t.state === 'installing');
  }

  function clearMaestroPoll(): void {
    if (maestroPollTimer !== null) {
      clearTimeout(maestroPollTimer);
      maestroPollTimer = null;
    }
    maestroPolls = 0;
  }

  function scheduleMaestroPoll(): void {
    if (disposed || maestroPollTimer !== null) return;
    if (!maestroStatus || (maestroStatus.state !== 'checking' && maestroStatus.state !== 'updating')) return;
    if (maestroPolls >= MAX_MAESTRO_POLLS) {
      clearMaestroPoll();
      maestroError = 'A operação do Orquestrador-Maestro demorou mais do que o esperado. Clique em Verificar no NPM para conferir.';
      notify();
      return;
    }
    maestroPolls += 1;
    maestroPollTimer = setTimeout(() => {
      maestroPollTimer = null;
      void pollMaestroOnce();
    }, pollIntervalMs);
  }

  async function pollMaestroOnce(): Promise<void> {
    if (disposed) return;
    await loadMaestro(true);
  }

  async function loadTools(): Promise<void> {
    if (!desktopAvailable || !bridge?.getProviderTools) return;
    toolsLoading = true;
    notify();
    try {
      const raw = await bridge.getProviderTools();
      const parsed = parseProviderTools(raw);
      if (!parsed) {
        toolsError = 'Não foi possível ler a lista de ferramentas do aplicativo.';
      } else {
        tools = parsed;
        toolsError = null;
      }
    } catch {
      toolsError = 'Não foi possível consultar as ferramentas instaladas. Tente abrir as configurações novamente.';
    } finally {
      toolsLoading = false;
      notify();
    }
  }

  async function installTool(id: ProviderToolId): Promise<void> {
    if (!desktopAvailable || !bridge?.installProviderTool || hasInstallingTool()) return;
    activeToolAction = { kind: 'install', id };
    cancellingInstall = false;
    toolsError = null;
    toolsNotice = null;
    tools = tools.map((t) => (t.id === id ? { ...t, state: 'installing', phase: 'preparing', progress: 0, error: undefined } : t));
    notify();
    try {
      const raw = await bridge.installProviderTool(id);
      const res = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      if (res.ok === true) {
        const version = cleanVersion(res.version);
        if (res.restartRequired === true) restartRequired = true;
        tools = tools.map((t) =>
          t.id === id
            ? { ...t, installed: true, state: 'installed', phase: 'complete', progress: 100, ...(version ? { version } : {}), error: undefined }
            : t,
        );
        toolsNotice = res.restartRequired === true ? 'Instalação concluída. Reinicie o aplicativo para ativar.' : 'Ferramenta instalada.';
        await loadTools();
      } else if (res.cancelled === true) {
        tools = tools.map((t) => (t.id === id ? { ...t, state: 'cancelled', phase: undefined, progress: 0, error: undefined } : t));
        toolsNotice = 'Instalação cancelada.';
      } else {
        const msg = cleanText(res.error) ?? 'Não foi possível instalar a ferramenta.';
        tools = tools.map((t) => (t.id === id ? { ...t, state: 'error', phase: undefined, error: msg } : t));
        if (!tools.some((t) => t.id === id)) toolsError = msg;
      }
    } catch {
      const msg = 'Não foi possível concluir a instalação da ferramenta.';
      tools = tools.map((t) => (t.id === id ? { ...t, state: 'error', phase: undefined, error: msg } : t));
      if (!tools.some((t) => t.id === id)) toolsError = msg;
    } finally {
      activeToolAction = null;
      cancellingInstall = false;
      notify();
    }
  }

  async function cancelInstall(): Promise<void> {
    if (!desktopAvailable || !bridge?.cancelProviderInstall || cancellingInstall) return;
    cancellingInstall = true;
    notify();
    try {
      await bridge.cancelProviderInstall();
    } catch {
      cancellingInstall = false;
      toolsError = 'Não foi possível cancelar a instalação em andamento.';
      notify();
    }
  }

  async function openLogin(id: ProviderToolId): Promise<void> {
    if (!desktopAvailable || !bridge?.openProviderLogin || hasInstallingTool()) return;
    activeToolAction = { kind: 'login', id };
    toolsError = null;
    toolsNotice = null;
    notify();
    try {
      const raw = await bridge.openProviderLogin(id);
      const res = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      if (res.ok === true) {
        toolsNotice = 'Terminal aberto para login. Entre na sua conta por lá; o AIOffice não vê sua senha.';
      } else if (res.cancelled !== true) {
        toolsError = cleanText(res.error) ?? 'Não foi possível abrir o terminal para login.';
      }
    } catch {
      toolsError = 'Não foi possível abrir o terminal para login.';
    } finally {
      activeToolAction = null;
      notify();
    }
  }

  async function restartApp(): Promise<void> {
    if (!desktopAvailable || !bridge?.restartAfterProviderInstall || !restartRequired || hasInstallingTool()) return;
    activeToolAction = { kind: 'restart' };
    toolsError = null;
    notify();
    try {
      const raw = await bridge.restartAfterProviderInstall();
      const res = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      if (res.ok !== true && res.cancelled !== true) {
        toolsError = cleanText(res.error) ?? 'Não foi possível reiniciar agora. Feche e abra o aplicativo manualmente.';
      }
    } catch {
      toolsError = 'Não foi possível reiniciar agora. Feche e abra o aplicativo manualmente.';
    } finally {
      activeToolAction = null;
      notify();
    }
  }

  async function readMaestroResponse(response: Response): Promise<void> {
    if (response.status === 404 || response.status === 503) {
      clearMaestroPoll();
      maestroUnavailable = true;
      maestroStatus = null;
      maestroError = null;
      return;
    }
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    const parsed = parseMaestroStatus(payload);
    if (parsed) {
      maestroUnavailable = false;
      maestroStatus = parsed;
      if (response.status === 409 || parsed.state === 'blocked') {
        clearMaestroPoll();
        maestroError = parsed.message ?? 'A operação do Orquestrador-Maestro está bloqueada no momento.';
      } else {
        maestroError = null;
        if (parsed.state === 'checking' || parsed.state === 'updating') scheduleMaestroPoll();
        else clearMaestroPoll();
      }
      return;
    }
    const errText =
      payload && typeof payload === 'object' && 'error' in payload ? cleanText((payload as { error?: unknown }).error) : undefined;
    clearMaestroPoll();
    maestroError = errText ?? 'A central devolveu uma resposta inesperada para o Orquestrador-Maestro.';
  }

  async function loadMaestro(silent = false): Promise<void> {
    if ((options.link === 'local' && !options.fetchImpl) || !fetchFn) {
      maestroUnavailable = true;
      maestroStatus = null;
      maestroError = null;
      notify();
      return;
    }
    if (!silent) {
      maestroLoading = true;
      notify();
    }
    try {
      const response = await fetchFn('/api/maestro', { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' });
      await readMaestroResponse(response);
    } catch {
      clearMaestroPoll();
      maestroError = 'Não foi possível consultar o Orquestrador-Maestro na central.';
    } finally {
      maestroLoading = false;
      notify();
    }
  }

  async function postMaestro(path: string, body: Record<string, string>): Promise<void> {
    if ((options.link === 'local' && !options.fetchImpl) || !fetchFn || maestroRequesting) return;
    maestroRequesting = true;
    maestroError = null;
    clearMaestroPoll();
    notify();
    try {
      const response = await fetchFn(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      await readMaestroResponse(response);
    } catch {
      maestroError = 'Não foi possível enviar o pedido do Orquestrador-Maestro para a central.';
    } finally {
      maestroRequesting = false;
      notify();
    }
  }

  async function checkMaestro(): Promise<void> {
    if (maestroStatus?.state === 'updating' || maestroStatus?.state === 'checking') return;
    await postMaestro('/api/maestro/check', {});
  }

  async function installMaestro(): Promise<void> {
    if (!maestroStatus || maestroStatus.state !== 'missing' || maestroStatus.canUpdate !== true) return;
    await postMaestro('/api/maestro/install', {});
  }

  async function updateMaestro(): Promise<void> {
    if (!maestroStatus || !maestroStatus.installed || !maestroStatus.available || !maestroStatus.latestVersion || maestroStatus.canUpdate !== true) return;
    await postMaestro('/api/maestro/update', { target: maestroStatus.latestVersion });
  }

  async function load(): Promise<void> {
    await Promise.all([loadTools(), loadMaestro()]);
  }

  return {
    state: () => ({
      desktopAvailable,
      toolsLoading,
      tools,
      toolsError,
      toolsNotice,
      activeToolAction,
      cancellingInstall,
      restartRequired,
      maestroLoading,
      maestroUnavailable,
      maestroStatus,
      maestroError,
      maestroRequesting,
    }),
    load,
    loadTools,
    loadMaestro,
    installTool,
    cancelInstall,
    openLogin,
    restartApp,
    checkMaestro,
    installMaestro,
    updateMaestro,
    stopPolling: clearMaestroPoll,
    dispose() {
      disposed = true;
      clearMaestroPoll();
      unsubscribe?.();
    },
  };
}
