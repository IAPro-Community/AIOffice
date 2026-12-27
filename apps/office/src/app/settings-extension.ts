/**
 * Modelo e controlador da aba Extensão do Chrome nas Configurações (A11).
 * Segue o mesmo padrão de contratos opcionais em `window.aiofficeDesktop`:
 * no navegador ou em aplicativo sem a ponte, exibe aviso claro sem quebrar.
 */
import type { ChromeExtensionHostState, ChromeExtensionState } from './desktop.ts';

export const CHROME_EXTENSION_ZIP_URL =
  'https://github.com/IAPro-Community/AIOffice/releases/latest/download/AIOffice-Chrome-Extension.zip';
export const CHROME_INSTALL_GUIDE_URL =
  'https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world/#load-unpacked';
export const RELEASES_URL = 'https://github.com/IAPro-Community/AIOffice/releases';
export const CHROME_EXTENSIONS_PAGE = 'chrome://extensions';

export interface ChromeExtensionBridge {
  getChromeExtensionState?(): Promise<unknown>;
  repairChromeExtensionHost?(): Promise<unknown>;
  onChromeExtensionState?(listener: (state: unknown) => void): () => void;
}

export interface ChromeExtensionViewState {
  /** Existe `window.aiofficeDesktop` (aplicativo de computador). */
  inDesktopApp: boolean;
  /** O aplicativo expõe a ponte da extensão (`getChromeExtensionState`). */
  bridgeAvailable: boolean;
  loading: boolean;
  repairing: boolean;
  status: ChromeExtensionState | null;
  notice: string | null;
  error: string | null;
}

export interface ExtensionSummary {
  tone: 'ok' | 'info' | 'busy' | 'warn';
  headline: string;
  detail: string;
  canRepair: boolean;
}

const VALID_STATES: ReadonlySet<string> = new Set(['connected', 'ready', 'missing', 'unsupported', 'error']);

function cleanText(value: unknown, max = 300): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

export function resolveChromeExtensionBridge(desktop?: unknown): ChromeExtensionBridge | null {
  if (desktop === null) return null;
  const candidate = desktop ?? (globalThis as { aiofficeDesktop?: unknown }).aiofficeDesktop;
  return candidate && typeof candidate === 'object' ? (candidate as ChromeExtensionBridge) : null;
}

export function hasChromeExtensionBridge(bridge: ChromeExtensionBridge | null): boolean {
  return !!bridge && typeof bridge.getChromeExtensionState === 'function';
}

export function parseChromeExtensionState(raw: unknown): ChromeExtensionState | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  let state: ChromeExtensionHostState;
  if (typeof rec.state === 'string' && VALID_STATES.has(rec.state)) {
    state = rec.state as ChromeExtensionHostState;
  } else if (rec.connected === true) {
    state = 'connected';
  } else if (rec.hostInstalled === true) {
    state = 'ready';
  } else if (rec.supported === false) {
    state = 'unsupported';
  } else if (typeof rec.error === 'string' && rec.error.trim()) {
    state = 'error';
  } else {
    state = 'missing';
  }
  const message = cleanText(rec.message);
  const error = cleanText(rec.error);
  const checkedAt = typeof rec.checkedAt === 'number' && Number.isFinite(rec.checkedAt) ? rec.checkedAt : undefined;
  return {
    state,
    ...(typeof rec.hostInstalled === 'boolean' ? { hostInstalled: rec.hostInstalled } : {}),
    ...(typeof rec.connected === 'boolean' ? { connected: rec.connected } : {}),
    ...(typeof rec.supported === 'boolean' ? { supported: rec.supported } : {}),
    ...(typeof rec.canRepair === 'boolean' ? { canRepair: rec.canRepair } : {}),
    ...(message ? { message } : {}),
    ...(error ? { error } : {}),
    ...(checkedAt !== undefined ? { checkedAt } : {}),
  };
}

export function summarizeExtensionConnection(view: ChromeExtensionViewState, link: 'hub' | 'local'): ExtensionSummary {
  if (!view.inDesktopApp) {
    return {
      tone: 'info',
      headline: link === 'hub' ? 'Ligação pelo navegador (central aberta)' : 'Modo demonstração (sem ponte do aplicativo)',
      detail:
        link === 'hub'
          ? 'A extensão conversa com a central enquanto o AiOffice estiver aberto neste computador. Para abrir o aplicativo pela extensão, use o aplicativo de computador.'
          : 'No navegador sem o aplicativo de computador, a ponte da extensão não está disponível. Instale ou abra o aplicativo de computador para conectar a extensão.',
      canRepair: false,
    };
  }
  if (!view.bridgeAvailable) {
    return {
      tone: 'info',
      headline: 'Ponte da extensão indisponível nesta versão do aplicativo',
      detail:
        'Esta versão do aplicativo ainda não expõe o estado do conector local da extensão. Enquanto isso, a extensão acompanha os agentes normalmente quando o AiOffice já estiver aberto.',
      canRepair: false,
    };
  }
  if (view.repairing) {
    return {
      tone: 'busy',
      headline: 'Configurando conector local da extensão…',
      detail: 'Aguarde a confirmação do aplicativo.',
      canRepair: false,
    };
  }
  if (view.loading && !view.status) {
    return {
      tone: 'busy',
      headline: 'Verificando ligação com a extensão do Chrome…',
      detail: 'Consultando o conector local no aplicativo.',
      canRepair: false,
    };
  }
  if (view.error) {
    return {
      tone: 'warn',
      headline: 'Não foi possível verificar a ponte da extensão',
      detail: view.error,
      canRepair: false,
    };
  }
  const st = view.status;
  if (!st) {
    return {
      tone: 'info',
      headline: 'Estado da ligação ainda não consultado',
      detail: 'Clique em Verificar ligação para conferir se o conector local está pronto.',
      canRepair: false,
    };
  }
  switch (st.state) {
    case 'connected':
      return {
        tone: 'ok',
        headline: 'Extensão ligada ao aplicativo',
        detail: st.message || 'O conector local está ativo e a extensão do Chrome está conectada.',
        canRepair: false,
      };
    case 'ready':
      return {
        tone: 'ok',
        headline: 'Conector local pronto',
        detail: st.message || 'O aplicativo está pronto para a extensão. Abra o painel lateral do AIOffice no Chrome para acompanhar ou iniciar o serviço.',
        canRepair: false,
      };
    case 'missing':
      return {
        tone: 'warn',
        headline: 'Conector local ainda não configurado',
        detail:
          st.message ||
          'Sem o conector local, a extensão só acompanha os agentes enquanto o AiOffice estiver aberto e não consegue iniciar o aplicativo fechado.',
        canRepair: st.canRepair === true,
      };
    case 'unsupported':
      return {
        tone: 'info',
        headline: 'Conector local indisponível neste sistema',
        detail: st.message || 'Neste ambiente, a extensão acompanha os agentes apenas enquanto o AiOffice estiver aberto.',
        canRepair: false,
      };
    case 'error':
      return {
        tone: 'warn',
        headline: 'Atenção na ponte da extensão',
        detail: st.error || st.message || 'O conector local encontrou um problema. Tente verificar ou configurar novamente.',
        canRepair: st.canRepair === true,
      };
  }
}

export interface ChromeExtensionControllerOptions {
  desktop?: unknown;
  onChange(): void;
}

export interface ChromeExtensionController {
  state(): ChromeExtensionViewState;
  load(): Promise<void>;
  repair(): Promise<void>;
  dispose(): void;
}

export function createChromeExtensionController(options: ChromeExtensionControllerOptions): ChromeExtensionController {
  const bridge = resolveChromeExtensionBridge(options.desktop);
  const inDesktopApp = bridge !== null;
  const bridgeAvailable = hasChromeExtensionBridge(bridge);

  let loading = false;
  let repairing = false;
  let status: ChromeExtensionState | null = null;
  let notice: string | null = null;
  let error: string | null = null;
  let disposed = false;

  const unsubscribe =
    bridgeAvailable && typeof bridge?.onChromeExtensionState === 'function'
      ? bridge.onChromeExtensionState((raw) => {
          if (disposed) return;
          const parsed = parseChromeExtensionState(raw);
          if (!parsed) return;
          status = parsed;
          error = null;
          notify();
        })
      : null;

  function notify(): void {
    if (!disposed) options.onChange();
  }

  async function load(): Promise<void> {
    if (!bridgeAvailable || !bridge?.getChromeExtensionState || loading) return;
    loading = true;
    error = null;
    notify();
    try {
      const raw = await bridge.getChromeExtensionState();
      const parsed = parseChromeExtensionState(raw);
      if (!parsed) {
        error = 'O aplicativo devolveu um estado desconhecido para a extensão do Chrome.';
      } else {
        status = parsed;
      }
    } catch {
      error = 'Não foi possível consultar o estado do conector da extensão neste aplicativo.';
    } finally {
      loading = false;
      notify();
    }
  }

  async function repair(): Promise<void> {
    if (!bridgeAvailable || typeof bridge?.repairChromeExtensionHost !== 'function' || repairing) return;
    repairing = true;
    notice = null;
    error = null;
    notify();
    try {
      const raw = await bridge.repairChromeExtensionHost();
      const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const parsed = rec.state ? parseChromeExtensionState(rec.state) : null;
      if (parsed) status = parsed;
      if (rec.ok === true) {
        notice = 'Conector local da extensão configurado.';
        if (!parsed) await load();
      } else if (rec.cancelled === true) {
        notice = 'Configuração do conector cancelada.';
      } else {
        error = cleanText(rec.error) ?? 'Não foi possível configurar o conector local da extensão.';
      }
    } catch {
      error = 'Não foi possível configurar o conector local da extensão.';
    } finally {
      repairing = false;
      notify();
    }
  }

  return {
    state: () => ({
      inDesktopApp,
      bridgeAvailable,
      loading,
      repairing,
      status,
      notice,
      error,
    }),
    load,
    repair,
    dispose() {
      disposed = true;
      unsubscribe?.();
    },
  };
}
