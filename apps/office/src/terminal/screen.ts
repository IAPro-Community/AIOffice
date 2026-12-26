/**
 * A tela preta do terminal. Fica num arquivo à parte para só ser baixada quando alguém abre o terminal.
 */
import '@xterm/xterm/css/xterm.css';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';

export interface TerminalScreen {
  write(text: string): void;
  /** Limpa tudo e escreve a tela inteira de novo. */
  reset(text: string): void;
  /** Ajusta ao espaço que há; devolve o tamanho em letras, ou `null` se a tela está escondida. */
  fit(): { cols: number; rows: number } | null;
  focus(): void;
  dispose(): void;
}

export function openScreen(host: HTMLElement, onData: (data: string) => void): TerminalScreen {
  const term = new Terminal({
    cursorBlink: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    fontFamily: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace",
    fontSize: 14,
    lineHeight: 1.2,
    scrollback: 5000,
    allowProposedApi: false,
    theme: {
      background: '#0d1016', foreground: '#e8ecf5', cursor: '#7cc8ff', cursorAccent: '#0d1016', selectionBackground: 'rgba(124,200,255,.32)',
      black: '#1b202b', red: '#ff8a8a', green: '#4fd18b', yellow: '#ffc55c', blue: '#7cc8ff', magenta: '#c9a3ff', cyan: '#5fd6d6', white: '#d5dbe8',
      brightBlack: '#6d7890', brightRed: '#ffb0b0', brightGreen: '#86e6b0', brightYellow: '#ffd98f', brightBlue: '#a9dbff', brightMagenta: '#dcc4ff', brightCyan: '#95e8e8', brightWhite: '#ffffff',
    },
  });
  const fitter = new FitAddon();
  term.loadAddon(fitter);
  term.open(host);
  term.onData(onData);
  return {
    write: (text) => term.write(text),
    reset(text) {
      term.reset();
      term.write(text);
    },
    fit() {
      if (!host.offsetWidth || !host.offsetHeight) return null;
      const size = fitter.proposeDimensions();
      if (!size || !Number.isFinite(size.cols) || !Number.isFinite(size.rows)) return null;
      const cols = Math.max(20, Math.min(400, size.cols)), rows = Math.max(5, Math.min(200, size.rows));
      if (cols !== term.cols || rows !== term.rows) term.resize(cols, rows);
      return { cols, rows };
    },
    focus: () => term.focus(),
    dispose: () => term.dispose(),
  };
}
