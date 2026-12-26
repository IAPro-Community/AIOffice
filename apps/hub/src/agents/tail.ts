/**
 * Leitura incremental de um arquivo de sessão (JSONL), só leitura.
 * Na primeira vez lê apenas o fim do arquivo; depois, só o que foi acrescentado.
 */
import { closeSync, openSync, readSync } from 'node:fs';

/** Linhas maiores que isto são puladas (blocos de imagem, por exemplo). */
export const MAX_LINE_BYTES = 2 * 1024 * 1024;
/** Se o arquivo cresceu mais que isto entre duas leituras, pula para o fim. */
const MAX_GROW_BYTES = 8 * 1024 * 1024;
const EMPTY = Buffer.alloc(0);

export interface Tail {
  file: string;
  /** Até onde já foi lido. */
  offset: number;
  /** Pedaço de linha ainda sem a quebra final. */
  rest: Buffer;
  /** Ainda não leu nada. */
  fresh: boolean;
  /** Está no meio de uma linha que deve ser descartada. */
  skipping: boolean;
}

export const newTail = (file: string): Tail => ({ file, offset: 0, rest: EMPTY, fresh: true, skipping: false });

/** Devolve as linhas completas novas. `firstBytes`: quanto do fim ler na primeira vez. */
export function readNewLines(tail: Tail, size: number, firstBytes: number): string[] {
  if (size < tail.offset) {
    // O arquivo encolheu (foi regravado): recomeça.
    tail.fresh = true;
  }
  let start = tail.offset;
  if (tail.fresh) {
    start = Math.max(0, size - firstBytes);
    tail.skipping = start > 0;
    tail.rest = EMPTY;
    tail.fresh = false;
  } else if (size - start > MAX_GROW_BYTES) {
    start = size - firstBytes;
    tail.skipping = true;
    tail.rest = EMPTY;
  }
  if (size <= start) {
    tail.offset = start;
    return [];
  }
  const chunk = Buffer.allocUnsafe(size - start);
  let read = 0;
  const fd = openSync(tail.file, 'r');
  try {
    while (read < chunk.length) {
      const n = readSync(fd, chunk, read, chunk.length - read, start + read);
      if (n <= 0) break;
      read += n;
    }
  } finally {
    closeSync(fd);
  }
  tail.offset = start + read;
  const data = tail.rest.length ? Buffer.concat([tail.rest, chunk.subarray(0, read)]) : chunk.subarray(0, read);
  const lines: string[] = [];
  let from = 0;
  if (tail.skipping) {
    const nl = data.indexOf(10);
    if (nl < 0) {
      tail.rest = EMPTY;
      return lines;
    }
    from = nl + 1;
    tail.skipping = false;
  }
  for (;;) {
    const nl = data.indexOf(10, from);
    if (nl < 0) break;
    if (nl > from && nl - from <= MAX_LINE_BYTES) lines.push(data.toString('utf8', from, nl));
    from = nl + 1;
  }
  const rest = data.subarray(from);
  if (rest.length > MAX_LINE_BYTES) {
    tail.rest = EMPTY;
    tail.skipping = true;
  } else {
    tail.rest = Buffer.from(rest);
  }
  return lines;
}

/** Lê o começo do arquivo como texto (para achar dados que só aparecem na abertura da sessão). */
export function readHead(file: string, bytes: number): string {
  const buf = Buffer.allocUnsafe(bytes);
  const fd = openSync(file, 'r');
  try {
    const n = readSync(fd, buf, 0, bytes, 0);
    return buf.toString('utf8', 0, Math.max(0, n));
  } finally {
    closeSync(fd);
  }
}
