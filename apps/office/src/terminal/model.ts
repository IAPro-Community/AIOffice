/**
 * Terminal interativo: a parte sem tela. Confere o que a central manda, dá nome às abas,
 * guarda as pastas usadas e põe as teclas em fila para chegarem na ordem.
 */
export interface PtyInfo {
  id: string;
  cwd: string;
  cols: number;
  rows: number;
  startedAt: number;
  /** Agente do escritório que está neste terminal, quando a central já sabe. */
  agentId?: string;
  /** Conversa retomada (o terminal assumiu uma sessão que já existia). */
  resumed?: string;
  exitedAt?: number;
  exitCode?: number;
}

export interface PtyStatus {
  enabled: boolean;
  reason?: string;
}

export const COLS_MIN = 20, COLS_MAX = 400, ROWS_MIN = 5, ROWS_MAX = 200;
/** A central aceita até 65.536 caracteres por envio; fica uma folga. */
export const INPUT_CHUNK = 32_768;
const INPUT_BACKLOG = 262_144;
const FOLDERS_MAX = 8;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

export function parsePty(raw: unknown): PtyInfo | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !/^[\w-]{1,80}$/.test(raw.id) || typeof raw.cwd !== 'string') return null;
  return {
    id: raw.id,
    cwd: raw.cwd,
    cols: int(raw.cols) ? raw.cols : 100,
    rows: int(raw.rows) ? raw.rows : 30,
    startedAt: int(raw.startedAt) ? raw.startedAt : 0,
    ...(typeof raw.agentId === 'string' ? { agentId: raw.agentId } : {}),
    ...(typeof raw.resumed === 'string' ? { resumed: raw.resumed } : {}),
    ...(int(raw.exitedAt) ? { exitedAt: raw.exitedAt } : {}),
    ...(int(raw.exitCode) ? { exitCode: raw.exitCode } : {}),
  };
}

export function parsePtyList(raw: unknown): { status: PtyStatus; ptys: PtyInfo[] } {
  const status = isObject(raw) && isObject(raw.status) ? raw.status : {};
  const list = isObject(raw) && Array.isArray(raw.ptys) ? raw.ptys : [];
  return {
    status: { enabled: status.enabled === true, ...(typeof status.reason === 'string' ? { reason: status.reason.slice(0, 200) } : {}) },
    ptys: list.map(parsePty).filter((p): p is PtyInfo => !!p),
  };
}

/** Caminho inteiro de pasta, no jeito do Linux e do Mac (`/home/…`) ou do Windows (`C:\…`). */
export function isAbsoluteFolder(text: string): boolean {
  const t = text.trim();
  return t.length <= 1024 && !/[\u0000-\u001f]/.test(t) && (/^\/[^\u0000]*$/.test(t) || /^[A-Za-z]:[\\/]/.test(t) || /^\\\\[^\\]+\\[^\\]+/.test(t));
}

/** Último pedaço do caminho: é assim que as pessoas chamam a pasta. */
export function folderName(cwd: string): string {
  const parts = cwd.split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) ?? cwd;
}

/** Nome da aba: o agente, se a central já sabe quem é; senão, a pasta. */
export function tabTitle(info: PtyInfo, agentName?: string): string {
  const name = agentName?.trim() || folderName(info.cwd) || 'Terminal';
  return info.exitedAt ? `${name} (encerrado)` : name;
}

/** Pastas usadas, a mais recente primeiro, sem repetir. */
export function rememberFolder(list: readonly string[], cwd: string): string[] {
  const folder = cwd.trim();
  if (!isAbsoluteFolder(folder)) return [...list];
  return [folder, ...list.filter((f) => f !== folder)].slice(0, FOLDERS_MAX);
}

export function readFolders(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? list.filter((f): f is string => typeof f === 'string' && isAbsoluteFolder(f)).slice(0, FOLDERS_MAX) : [];
  } catch {
    return [];
  }
}

export function clampSize(cols: number, rows: number): { cols: number; rows: number } {
  const fit = (n: number, min: number, max: number, fallback: number): number => (Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback);
  return { cols: fit(cols, COLS_MIN, COLS_MAX, 100), rows: fit(rows, ROWS_MIN, ROWS_MAX, 30) };
}

export interface InputQueue {
  push(data: string): void;
  /** Esvazia a fila sem enviar (terminal fechado ou trocado). */
  clear(): void;
}

/**
 * Teclas em fila: um envio por vez, na ordem, juntando o que chegou enquanto o anterior ia.
 * Se um envio falha, o resto da fila é descartado e `onError` avisa: tecla fora de ordem é pior que tecla perdida.
 */
export function createInputQueue(send: (data: string) => Promise<void>, onError: (error: unknown) => void): InputQueue {
  let pending = '';
  let busy = false;
  let generation = 0;
  async function drain(): Promise<void> {
    if (busy) return;
    busy = true;
    const mine = generation;
    try {
      while (pending && mine === generation) {
        const chunk = pending.slice(0, INPUT_CHUNK);
        pending = pending.slice(chunk.length);
        await send(chunk);
      }
    } catch (error) {
      if (mine === generation) {
        pending = '';
        onError(error);
      }
    } finally {
      busy = false;
      if (pending && mine !== generation) void drain();
    }
  }
  return {
    push(data) {
      if (!data) return;
      if (pending.length + data.length > INPUT_BACKLOG) {
        pending = '';
        generation += 1;
        onError(new Error('Texto demais de uma vez. Cole em partes menores.'));
        return;
      }
      pending += data;
      void drain();
    },
    clear() {
      pending = '';
      generation += 1;
    },
  };
}
