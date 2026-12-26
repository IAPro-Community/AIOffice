/** Peças pequenas de HTTP: erro com frase simples, resposta JSON e leitura do corpo com limite. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ApiError } from '@aioffice3/protocol';

export class HttpError extends Error {
  readonly status: number;
  readonly extra: Partial<ApiError>;
  constructor(status: number, message: string, extra: Partial<ApiError> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
} as const;

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length });
  res.end(data);
}

export function sendError(res: ServerResponse, status: number, message: string, extra: Partial<ApiError> = {}): void {
  const body: ApiError = { ...extra, error: message };
  sendJson(res, status, body);
}

const TOO_BIG = 'O arquivo enviado é grande demais para a central.';

/** Até quanto de um corpo recusado a central ainda lê para jogar fora. Acima disso, responde sem ler. */
const DRAIN_MAX_BYTES = 32 * 1024 * 1024;

/** Lê o corpo inteiro, recusando acima de `limit` bytes. */
export function readBody(req: IncomingMessage, res: ServerResponse, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    const chunks: Buffer[] = [];
    let size = 0;
    let state: 'reading' | 'draining' | 'done' = 'reading';
    const refuse = (): void => {
      if (state === 'done') return;
      state = 'done';
      // A conexão não é reaproveitada.
      res.setHeader('Connection', 'close');
      reject(new HttpError(413, TOO_BIG));
    };
    // Grande demais: o resto do corpo é lido e jogado fora antes da resposta. Fechar a conexão com corpo
    // por ler derruba a conexão no Windows, e quem enviou fica sem a explicação.
    const overflow = (): void => {
      chunks.length = 0;
      state = 'draining';
      if (Number.isFinite(declared) && declared > DRAIN_MAX_BYTES) refuse();
    };
    if (Number.isFinite(declared) && declared > limit) overflow();
    req.on('data', (chunk: Buffer) => {
      if (state === 'done') return;
      size += chunk.length;
      if (state === 'draining') {
        if (size > DRAIN_MAX_BYTES) refuse();
        return;
      }
      if (size > limit) return overflow();
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (state === 'done') return;
      if (state === 'draining') return refuse();
      state = 'done';
      resolve(Buffer.concat(chunks));
    });
    req.on('error', () => {
      if (state === 'done') return;
      if (state === 'draining') return refuse();
      state = 'done';
      reject(new HttpError(400, 'O pedido foi interrompido antes de chegar inteiro.'));
    });
  });
}

export function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new HttpError(400, 'O pedido não está em JSON válido.');
  }
}

export const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
