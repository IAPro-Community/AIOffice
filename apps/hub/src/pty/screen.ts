import { createRequire } from 'node:module';

export interface Screen {
  write(data: string, done?: () => void): void;
  resize(cols: number, rows: number): void;
  serialize(): string;
  dispose(): void;
}

// Como na 2.x, conservar os modos do terminal mesmo na troca de aba.
// Sem o xterm opcional, reproduzir só as últimas linhas completas.
export function screen(cols: number, rows: number): Screen {
  try {
    const load = createRequire(import.meta.url);
    const { Terminal } = load('@xterm/headless');
    const { SerializeAddon } = load('@xterm/addon-serialize');
    const term = new Terminal({ cols, rows, scrollback: 2000, allowProposedApi: true });
    const addon = new SerializeAddon();
    term.loadAddon(addon);
    return {
      write: (text, done) => term.write(text, done),
      resize: (c, r) => term.resize(c, r),
      serialize: () => addon.serialize({ scrollback: 2000 }),
      dispose: () => term.dispose(),
    };
  } catch {
    let buffer = '';
    return {
      write(text, done) {
        buffer += text;
        if (buffer.length > 524288) {
          const cut = buffer.indexOf('\n', buffer.length - 524288);
          buffer = cut === -1 ? '' : buffer.slice(cut + 1);
        }
        done?.();
      },
      resize() {},
      serialize: () => buffer,
      dispose() { buffer = ''; },
    };
  }
}
