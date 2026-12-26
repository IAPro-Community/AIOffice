/**
 * Conversa com a parte de terminal da central. Só funciona na tela servida pela própria central
 * (mesmo endereço): em outra origem ela recusa, de propósito.
 */
import { clampSize, parsePty, parsePtyList, type PtyInfo, type PtyStatus } from './model.ts';

export class TerminalFailure extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call(path: string, body?: Record<string, unknown>, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, body
      ? { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal }
      : { headers: { Accept: 'application/json' }, signal: controller.signal });
    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!res.ok) {
      const said = data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string' ? (data as { error: string }).error : '';
      throw new TerminalFailure(res.status, said || `A central respondeu ${res.status}.`);
    }
    return data;
  } catch (error) {
    if (error instanceof TerminalFailure) throw error;
    throw new TerminalFailure(0, 'A central não respondeu.');
  } finally {
    clearTimeout(timer);
  }
}

const one = (raw: unknown): PtyInfo => {
  const info = parsePty(raw);
  if (!info) throw new TerminalFailure(502, 'A central respondeu algo que não entendi.');
  return info;
};

export interface TerminalStream {
  close(): void;
}

export interface StreamHandlers {
  /** Tela inteira de novo (ao abrir e a cada reconexão). */
  reset(screen: string): void;
  data(text: string): void;
  exit(code: number | null): void;
  /** A conexão caiu de vez (o terminal não existe mais na central). */
  lost(): void;
}

export interface TerminalClient {
  list(): Promise<{ status: PtyStatus; ptys: PtyInfo[] }>;
  create(cwd: string, cols: number, rows: number): Promise<PtyInfo>;
  input(id: string, data: string): Promise<void>;
  resize(id: string, cols: number, rows: number): Promise<void>;
  close(id: string): Promise<void>;
  /** Traz para cá a conversa do Claude Code que está aberta em outro lugar. A central encerra o outro processo. */
  takeover(agentId: string, cols: number, rows: number): Promise<PtyInfo>;
  stream(id: string, handlers: StreamHandlers): TerminalStream;
}

export function createTerminalClient(): TerminalClient {
  const at = (id: string, action: string): string => `/api/pty/${encodeURIComponent(id)}/${action}`;
  return {
    async list() {
      try {
        return parsePtyList(await call('/api/pty'));
      } catch (error) {
        // Central antiga (sem terminal) ou tela aberta por outro endereço.
        if (error instanceof TerminalFailure && (error.status === 404 || error.status === 403)) {
          return { status: { enabled: false, reason: error.status === 403 ? error.message : 'Esta central ainda não tem terminal.' }, ptys: [] };
        }
        throw error;
      }
    },
    async create(cwd, cols, rows) {
      return one(await call('/api/pty', { cwd, ...clampSize(cols, rows) }, 15_000));
    },
    async input(id, data) {
      await call(at(id, 'input'), { data });
    },
    async resize(id, cols, rows) {
      await call(at(id, 'resize'), clampSize(cols, rows));
    },
    async close(id) {
      await call(at(id, 'close'), {});
    },
    async takeover(agentId, cols, rows) {
      return one(await call(`/api/agents/${encodeURIComponent(agentId)}/takeover`, clampSize(cols, rows), 20_000));
    },
    stream(id, handlers) {
      const source = new EventSource(at(id, 'stream'));
      let done = false;
      const text = (event: Event): string | null => {
        try {
          const value: unknown = JSON.parse((event as MessageEvent<string>).data);
          return typeof value === 'string' ? value : null;
        } catch {
          return null;
        }
      };
      source.addEventListener('reset', (event) => {
        const screen = text(event);
        if (screen !== null) handlers.reset(screen);
      });
      source.addEventListener('data', (event) => {
        const chunk = text(event);
        if (chunk !== null) handlers.data(chunk);
      });
      source.addEventListener('exit', (event) => {
        // Sem fechar aqui, o navegador reconecta para sempre.
        done = true;
        source.close();
        let code: number | null = null;
        try {
          const value: unknown = JSON.parse((event as MessageEvent<string>).data);
          if (value && typeof value === 'object' && typeof (value as { code?: unknown }).code === 'number') code = (value as { code: number }).code;
        } catch {
          // Sem código: fica desconhecido.
        }
        handlers.exit(code);
      });
      source.addEventListener('error', () => {
        // CLOSED: a central recusou (terminal apagado). CONNECTING: queda passageira, o navegador tenta de novo sozinho.
        if (!done && source.readyState === EventSource.CLOSED) {
          done = true;
          handlers.lost();
        }
      });
      return {
        close() {
          done = true;
          source.close();
        },
      };
    },
  };
}
