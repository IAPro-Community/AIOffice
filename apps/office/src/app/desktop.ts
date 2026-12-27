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
}

export function desktopBridge(): DesktopBridge | null {
  const bridge = (globalThis as { aiofficeDesktop?: unknown }).aiofficeDesktop;
  return bridge && typeof bridge === 'object' ? (bridge as DesktopBridge) : null;
}
