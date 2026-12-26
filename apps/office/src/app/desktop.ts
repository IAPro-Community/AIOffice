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
}

export function desktopBridge(): DesktopBridge | null {
  const bridge = (globalThis as { aiofficeDesktop?: unknown }).aiofficeDesktop;
  return bridge && typeof bridge === 'object' ? (bridge as DesktopBridge) : null;
}
