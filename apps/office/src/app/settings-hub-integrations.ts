/**
 * Bloco "Integrações" na aba Ferramentas das Configurações (C16).
 *
 * Contrato da central:
 *   GET  /api/integrations             -> { items: HubIntegration[] }
 *   POST /api/integrations/:id/install -> 202 com o item em `working`; 409 quando não pode
 *   POST /api/integrations/:id/remove  -> 202 com o item em `working`; 409 quando não pode
 *
 * Trata 404 como "não disponível nesta central". Enquanto algum item estiver em `working`,
 * consulta novamente até mudar. Pela tela, nada é instalado ou removido sem confirmação explícita; no aplicativo
 * instalado a central liga sozinha, ao abrir, a integração de cada ferramenta presente (como na 2.x).
 */

export type HubIntegrationId = 'claude-plugins' | 'codex-hooks' | 'omp-bridge' | 'antigravity-hooks';
export type HubIntegrationProvider = 'claude' | 'codex' | 'omp' | 'antigravity';
export type HubIntegrationState = 'missing' | 'installed' | 'outdated' | 'working' | 'unavailable' | 'error';

export interface HubIntegration {
  id: HubIntegrationId;
  name: string;
  provider: HubIntegrationProvider;
  state: HubIntegrationState;
  installedVersion?: string;
  version?: string;
  message?: string;
  accounts?: string[];
  canInstall: boolean;
  canRemove: boolean;
}

export type HubIntegrationsFetch = (input: string, init?: RequestInit) => Promise<Response>;

export const HUB_INTEGRATION_IDS: readonly HubIntegrationId[] = [
  'claude-plugins',
  'codex-hooks',
  'omp-bridge',
  'antigravity-hooks',
];

const VALID_IDS: ReadonlySet<string> = new Set(HUB_INTEGRATION_IDS);
const VALID_PROVIDERS: ReadonlySet<string> = new Set(['claude', 'codex', 'omp', 'antigravity']);
const VALID_STATES: ReadonlySet<string> = new Set(['missing', 'installed', 'outdated', 'working', 'unavailable', 'error']);

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function cleanText(value: unknown, max = 300): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanVersion(value: unknown): string | undefined {
  const text = cleanText(value, 48);
  return text && /^[0-9A-Za-z._+-]+$/.test(text) ? text : undefined;
}

export function parseHubIntegration(raw: unknown): HubIntegration | null {
  if (!isObject(raw)) return null;
  if (typeof raw.id !== 'string' || !VALID_IDS.has(raw.id)) return null;
  if (typeof raw.provider !== 'string' || !VALID_PROVIDERS.has(raw.provider)) return null;
  if (typeof raw.state !== 'string' || !VALID_STATES.has(raw.state)) return null;
  if (typeof raw.canInstall !== 'boolean' || typeof raw.canRemove !== 'boolean') return null;
  const name = cleanText(raw.name, 80);
  if (!name) return null;
  const installedVersion = cleanVersion(raw.installedVersion);
  const version = cleanVersion(raw.version);
  const message = cleanText(raw.message, 400);
  const accounts = Array.isArray(raw.accounts)
    ? raw.accounts.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).map((a) => a.trim().slice(0, 80))
    : undefined;
  return {
    id: raw.id as HubIntegrationId,
    name,
    provider: raw.provider as HubIntegrationProvider,
    state: raw.state as HubIntegrationState,
    ...(installedVersion ? { installedVersion } : {}),
    ...(version ? { version } : {}),
    ...(message ? { message } : {}),
    ...(accounts && accounts.length ? { accounts } : {}),
    canInstall: raw.canInstall,
    canRemove: raw.canRemove,
  };
}

export function parseHubIntegrationsResponse(raw: unknown): HubIntegration[] | null {
  if (!isObject(raw) || !Array.isArray(raw.items)) return null;
  const byId = new Map<HubIntegrationId, HubIntegration>();
  for (const entry of raw.items) {
    const parsed = parseHubIntegration(entry);
    if (parsed) byId.set(parsed.id, parsed);
  }
  const ordered: HubIntegration[] = [];
  for (const id of HUB_INTEGRATION_IDS) {
    const found = byId.get(id);
    if (found) ordered.push(found);
  }
  return ordered;
}

export function formatHubIntegrationBadge(item: HubIntegration): { label: string; tone: 'ok' | 'info' | 'busy' | 'warn' } {
  switch (item.state) {
    case 'installed':
      return { label: item.installedVersion ? `Instalada · v${item.installedVersion}` : 'Instalada', tone: 'ok' };
    case 'outdated':
      return {
        label: item.installedVersion && item.version
          ? `Desatualizada · v${item.installedVersion} → v${item.version}`
          : 'Atualização disponível',
        tone: 'warn',
      };
    case 'working':
      return { label: 'Em andamento…', tone: 'busy' };
    case 'unavailable':
      return { label: 'Ferramenta indisponível', tone: 'info' };
    case 'error':
      return { label: 'Erro', tone: 'warn' };
    case 'missing':
      return { label: item.version ? `Não instalada · v${item.version}` : 'Não instalada', tone: 'info' };
  }
}

export function formatHubIntegrationDetail(item: HubIntegration): string {
  if (item.message) return item.message;
  switch (item.state) {
    case 'installed':
      return 'Integração ativa nesta máquina.';
    case 'outdated':
      return 'Há uma versão mais recente disponível nesta central.';
    case 'working':
      return 'Aplicando alteração na pasta da ferramenta…';
    case 'unavailable':
      return 'A ferramenta correspondente não foi encontrada nesta máquina.';
    case 'error':
      return 'A última operação não foi concluída.';
    case 'missing':
      return 'Desligada. Use Instalar para ligar; o que você remove não volta sozinho.';
  }
}

export interface HubIntegrationsControllerState {
  loading: boolean;
  unavailable: boolean;
  items: readonly HubIntegration[];
  error: string | null;
  itemErrors: Readonly<Record<string, string>>;
  requestingId: HubIntegrationId | null;
}

export interface HubIntegrationsControllerOptions {
  link: 'hub' | 'local';
  fetchImpl?: HubIntegrationsFetch;
  pollIntervalMs?: number;
  onChange(): void;
}

export interface HubIntegrationsController {
  state(): HubIntegrationsControllerState;
  load(silent?: boolean): Promise<void>;
  install(id: HubIntegrationId): Promise<void>;
  remove(id: HubIntegrationId): Promise<void>;
  stopPolling(): void;
  dispose(): void;
}

const DEFAULT_POLL_MS = 1200;
const MAX_POLLS = 150;

export function createHubIntegrationsController(options: HubIntegrationsControllerOptions): HubIntegrationsController {
  const fetchFn: HubIntegrationsFetch | null =
    options.fetchImpl ?? (typeof globalThis.fetch === 'function' ? (input, init) => globalThis.fetch(input, init) : null);
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_MS;

  let loading = false;
  let unavailable = false;
  let items: HubIntegration[] = [];
  let error: string | null = null;
  let itemErrors: Record<string, string> = {};
  let requestingId: HubIntegrationId | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let polls = 0;
  let disposed = false;

  const notify = (): void => {
    if (!disposed) options.onChange();
  };

  function clearPoll(): void {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    polls = 0;
  }

  function schedulePollIfWorking(): void {
    const hasWorking = items.some((item) => item.state === 'working');
    if (!hasWorking) {
      clearPoll();
      return;
    }
    if (disposed || pollTimer !== null) return;
    if (polls >= MAX_POLLS) {
      clearPoll();
      error = 'A operação de integração demorou mais do que o esperado. Recarregue a aba para conferir o estado.';
      notify();
      return;
    }
    polls += 1;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      void load(true);
    }, pollIntervalMs);
  }

  function upsertItem(nextItem: HubIntegration): void {
    const idx = items.findIndex((x) => x.id === nextItem.id);
    if (idx >= 0) {
      items = items.map((x, i) => (i === idx ? nextItem : x));
    } else {
      const merged = [...items, nextItem];
      items = HUB_INTEGRATION_IDS.map((id) => merged.find((x) => x.id === id)).filter((x): x is HubIntegration => !!x);
    }
  }

  async function readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  async function load(silent = false): Promise<void> {
    if ((options.link === 'local' && !options.fetchImpl) || !fetchFn) {
      clearPoll();
      unavailable = true;
      items = [];
      error = null;
      notify();
      return;
    }
    if (!silent) {
      loading = true;
      notify();
    }
    try {
      const res = await fetchFn('/api/integrations', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (res.status === 404 || res.status === 503) {
        clearPoll();
        unavailable = true;
        items = [];
        error = null;
        return;
      }
      const payload = await readJson(res);
      if (!res.ok) {
        clearPoll();
        const msg = isObject(payload) ? cleanText(payload.error) ?? cleanText(payload.message) : undefined;
        error = msg ?? (res.status === 403 ? 'Abra a tela local da central para gerenciar integrações.' : `Não foi possível consultar as integrações (${res.status}).`);
        return;
      }
      const parsed = parseHubIntegrationsResponse(payload);
      if (!parsed) {
        clearPoll();
        error = 'A central devolveu uma resposta inesperada para as integrações.';
        return;
      }
      unavailable = false;
      items = parsed;
      error = null;
      schedulePollIfWorking();
    } catch {
      clearPoll();
      error = 'Não foi possível consultar as integrações na central.';
    } finally {
      loading = false;
      notify();
    }
  }

  async function postAction(id: HubIntegrationId, action: 'install' | 'remove'): Promise<void> {
    if ((options.link === 'local' && !options.fetchImpl) || !fetchFn || requestingId !== null) return;
    requestingId = id;
    error = null;
    const nextErrors = { ...itemErrors };
    delete nextErrors[id];
    itemErrors = nextErrors;
    notify();
    try {
      const res = await fetchFn(`/api/integrations/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.status === 404 || res.status === 503) {
        clearPoll();
        unavailable = true;
        items = [];
        return;
      }
      const payload = await readJson(res);
      if (res.status === 409) {
        const msg = isObject(payload) ? cleanText(payload.message) ?? cleanText(payload.error) : undefined;
        itemErrors = { ...itemErrors, [id]: msg ?? 'Não foi possível executar esta ação agora.' };
        void load(true);
        return;
      }
      if (!res.ok) {
        const msg = isObject(payload) ? cleanText(payload.error) ?? cleanText(payload.message) : undefined;
        itemErrors = { ...itemErrors, [id]: msg ?? `A central recusou a operação (${res.status}).` };
        return;
      }
      const single = parseHubIntegration(payload) ?? (isObject(payload) ? parseHubIntegration(payload.item) : null);
      if (single) {
        unavailable = false;
        upsertItem(single);
        schedulePollIfWorking();
        return;
      }
      const list = parseHubIntegrationsResponse(payload);
      if (list) {
        unavailable = false;
        items = list;
        schedulePollIfWorking();
        return;
      }
      await load(true);
    } catch {
      itemErrors = { ...itemErrors, [id]: 'Não foi possível enviar o pedido de integração para a central.' };
    } finally {
      requestingId = null;
      notify();
    }
  }

  return {
    state: () => ({
      loading,
      unavailable,
      items,
      error,
      itemErrors,
      requestingId,
    }),
    load,
    install: (id) => postAction(id, 'install'),
    remove: (id) => postAction(id, 'remove'),
    stopPolling: clearPoll,
    dispose() {
      disposed = true;
      clearPoll();
    },
  };
}
