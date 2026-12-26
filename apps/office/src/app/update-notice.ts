/**
 * Aviso de atualização na barra de cima. Só existe dentro do aplicativo de computador,
 * que entrega o estado pela ponte `window.aiofficeDesktop`. No navegador, nada aparece.
 * O aviso não baixa nem instala nada: o toque abre a pergunta do próprio aplicativo.
 */
import './update-notice.css';
import { desktopBridge } from './desktop.ts';

export interface UpdateWords {
  label: string;
  /** Explicação que aparece ao parar o ponteiro e para leitor de tela. */
  title: string;
  tone: 'info' | 'busy' | 'warn';
  /** O toque faz algo (abre a pergunta do aplicativo). */
  action: boolean;
}

const version = (value: unknown): string => (typeof value === 'string' && /^[0-9][0-9A-Za-z.+-]{0,30}$/.test(value) ? value : '');

/** O que escrever para cada estado do atualizador. `null`: nada a avisar. */
export function updateWords(raw: unknown): UpdateWords | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const v = version(s.latestVersion);
  const name = v ? `Versão ${v}` : 'Versão nova';
  switch (s.state) {
    case 'available':
      return { label: `${name} disponível`, title: 'Toque para baixar. Nada é instalado sem você confirmar.', tone: 'info', action: true };
    case 'downloading': {
      const pct = typeof s.progress === 'number' && Number.isFinite(s.progress) ? Math.max(0, Math.min(100, Math.round(s.progress))) : 0;
      return { label: `Baixando a atualização: ${pct}%`, title: 'O download segue em segundo plano. Você pode continuar usando.', tone: 'busy', action: false };
    }
    case 'downloaded':
      return { label: `${name} pronta para instalar`, title: 'Toque para instalar. O aplicativo fecha e abre de novo; seus escritórios ficam.', tone: 'info', action: true };
    case 'installing':
      return { label: 'Instalando a atualização…', title: 'O aplicativo vai fechar para concluir.', tone: 'busy', action: false };
    case 'error':
      return { label: 'A atualização não funcionou', title: `${typeof s.message === 'string' && s.message ? s.message.slice(0, 200) : 'Não foi possível atualizar.'} Toque para tentar de novo. A versão instalada continua funcionando.`, tone: 'warn', action: true };
    default:
      return null;
  }
}

/** Põe o aviso em `slot`. Fora do aplicativo de computador, não faz nada. */
export function mountUpdateNotice(slot: HTMLElement): void {
  const desktop = desktopBridge();
  const { getUpdateState, onUpdateState, checkForUpdates } = desktop ?? {};
  if (!desktop || typeof getUpdateState !== 'function' || typeof onUpdateState !== 'function' || typeof checkForUpdates !== 'function') return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'up-notice';
  button.hidden = true;
  button.setAttribute('aria-live', 'polite');
  let words: UpdateWords | null = null;
  const show = (state: unknown): void => {
    words = updateWords(state);
    button.hidden = !words;
    if (!words) return;
    button.textContent = words.label;
    button.title = words.title;
    button.dataset.tone = words.tone;
    button.setAttribute('aria-disabled', String(!words.action));
  };
  button.addEventListener('click', () => {
    if (words?.action) void checkForUpdates.call(desktop).catch(() => undefined);
  });
  slot.append(button);
  onUpdateState.call(desktop, show);
  void getUpdateState.call(desktop).then(show).catch(() => undefined);
}
