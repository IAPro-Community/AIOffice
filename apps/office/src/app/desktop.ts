/**
 * Ponte com o aplicativo de computador. No navegador ela não existe e tudo aqui devolve `null`.
 * Cada função é conferida antes do uso: um aplicativo mais antigo pode não ter as mais novas.
 */
export interface DesktopFeatures {
  /** Terminal interativo do Claude Code. */
  terminal: boolean;
  /** Entrada de aparelhos (celular). Ligada aqui, ainda fica fechada até você abrir o endereço. */
  phone: boolean;
}

/** Ferramentas que o aplicativo instala e atualiza na sua pasta privada. */
export type ProviderToolId = 'codex' | 'claude' | 'omp';

export interface ProviderToolInfo {
  id: ProviderToolId;
  name: string;
  /** Este sistema e este processador têm versão oficial da ferramenta. */
  supported: boolean;
  /** Dá para instalar agora (o npm do aplicativo existe, quando a ferramenta precisa dele). */
  canInstall: boolean;
  installed: boolean;
  version?: string;
  state: 'missing' | 'installed' | 'installing' | 'error' | 'cancelled';
  phase?: 'preparing' | 'downloading' | 'verifying' | 'activating' | 'complete';
  /** 0 a 100; só o OMP informa o andamento do download. */
  progress: number;
  error?: string;
  errorCode?: string;
}

/** Aviso de andamento. `settled` fecha uma tentativa, tenha dado certo ou não. */
export interface ProviderToolEvent extends Partial<Omit<ProviderToolInfo, 'id' | 'state'>> {
  id: ProviderToolId;
  state: ProviderToolInfo['state'] | 'settled';
  restartRequired?: boolean;
}

export interface ProviderToolResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  version?: string;
  restartRequired?: boolean;
}

/** Estado da ligação e do conector local da extensão do Chrome com o aplicativo (A11). */
export type ChromeExtensionHostState = 'connected' | 'ready' | 'missing' | 'unsupported' | 'error';

export interface ChromeExtensionState {
  state: ChromeExtensionHostState;
  /** Conector local registrado para a extensão acordar ou abrir o aplicativo. */
  hostInstalled?: boolean;
  /** A extensão está conectada agora ao aplicativo ou à central. */
  connected?: boolean;
  /** Este sistema suporta o conector local da extensão. */
  supported?: boolean;
  /** Dá para configurar ou reparar o conector pelo aplicativo. */
  canRepair?: boolean;
  /** Mensagem legível para mostrar na aba Extensão (opcional). */
  message?: string;
  /** Motivo de erro em texto claro (opcional). */
  error?: string;
  /** Epoch em ms da última verificação (opcional). */
  checkedAt?: number;
}

export interface ChromeExtensionActionResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  state?: ChromeExtensionState;
}

export interface DesktopBridge {
  /** Versão do aplicativo, sistema e como esta instalação se atualiza. */
  getStatus?(): Promise<unknown>;
  getUpdateState?(): Promise<unknown>;
  onUpdateState?(listener: (state: unknown) => void): () => void;
  /** `quiet`: a tela mostra o resultado; o aplicativo só abre as perguntas de baixar e de instalar. */
  checkForUpdates?(options?: { quiet?: boolean }): Promise<unknown>;
  /** Abre a janela do sistema para escolher uma pasta. `null`: a pessoa desistiu. */
  pickFolder?(): Promise<string | null>;
  getFeatures?(): Promise<DesktopFeatures>;
  /** Liga ou desliga uma parte opcional. O aplicativo pergunta antes e reabre a central. */
  setFeature?(name: keyof DesktopFeatures, on: boolean): Promise<{ ok: boolean }>;
  getProviderTools?(): Promise<ProviderToolInfo[]>;
  /** Instala ou atualiza para a versão oficial mais recente. O aplicativo pergunta antes. */
  installProviderTool?(id: ProviderToolId): Promise<ProviderToolResult>;
  cancelProviderInstall?(): Promise<{ ok: boolean }>;
  /** Abre a ferramenta num terminal para a pessoa entrar na conta. O AIOffice não vê senha. */
  openProviderLogin?(id: ProviderToolId): Promise<ProviderToolResult>;
  /** Reinicia a central para ela achar o que foi instalado. O aplicativo pergunta antes. */
  restartAfterProviderInstall?(): Promise<ProviderToolResult>;
  onProviderToolsState?(listener: (event: ProviderToolEvent) => void): () => void;
  /** Estado da ligação e do conector local da extensão do Chrome (A11). */
  getChromeExtensionState?(): Promise<ChromeExtensionState>;
  /** Instala ou repara o conector local da extensão do Chrome. O aplicativo pergunta antes. */
  repairChromeExtensionHost?(): Promise<ChromeExtensionActionResult>;
  /** Escuta mudanças no estado da ligação da extensão do Chrome. */
  onChromeExtensionState?(listener: (state: ChromeExtensionState) => void): () => void;
}

export function desktopBridge(): DesktopBridge | null {
  const bridge = (globalThis as { aiofficeDesktop?: unknown }).aiofficeDesktop;
  return bridge && typeof bridge === 'object' ? (bridge as DesktopBridge) : null;
}
