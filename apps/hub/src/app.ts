/**
 * A central (hub): servidor HTTP local, sem dependências.
 * Só atende pedidos feitos a 127.0.0.1/localhost e vindos da própria tela do AiOffice.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import type { AddressInfo } from 'node:net';
import {
  BUILDING_MAX_BYTES, COMMAND_MAX_BYTES, OFFICE_ID_PATTERN, OFFICE_MAX_BYTES, TIMELINE_DEFAULT_LIMIT, TIMELINE_MAX_LIMIT,
  type HealthResponse,
} from '@aioffice3/protocol';
import { BASE_HEADERS, HttpError, isObject, parseJson, readBody, sendError, sendJson } from './http.ts';
import type { Commands } from './commands.ts';
import type { Quotas } from './quotas.ts';
import type { Registry } from './registry.ts';
import type { Store } from './store.ts';

export interface HubConfig {
  store: Store;
  registry: Registry;
  commands: Commands;
  /** Cotas das IAs. Sem isto a central não anuncia nem atende `/api/quotas`. */
  quotas?: Quotas;
  /** A central entrega instruções a agentes reais agora. Anunciado como `talk` em `/api/health`. */
  talk?: () => boolean;
  version: string;
  /** Outras portas locais de onde a tela pode chamar (o servidor de desenvolvimento). */
  trustedPorts?: number[];
  /** Pasta com a tela já montada, para servir tudo numa porta só. */
  staticDir?: string;
  now?: () => number;
}

/** Folga para o envelope JSON em volta do documento. */
const ENVELOPE_SLACK = 4096;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
  '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

function segment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, 'O endereço pedido não é válido.');
  }
}

function wholeNumber(raw: string | null, fallback: number, min: number, max: number, what: string): number {
  if (raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `O valor de "${what}" não é válido.`);
  return n;
}

export function createHub(config: HubConfig): Server {
  const { store, registry, commands } = config;
  const clock = config.now ?? Date.now;
  const staticDir = config.staticDir && existsSync(join(config.staticDir, 'index.html')) ? realpathSync(config.staticDir) : undefined;

  const server = createServer((req, res) => {
    handle(req, res).catch((err: unknown) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (err instanceof HttpError) return sendError(res, err.status, err.message, err.extra);
      console.error('[hub] erro inesperado:', err instanceof Error ? err.message : err);
      sendError(res, 500, 'A central tropeçou ao atender este pedido.');
    });
  });

  const localHosts = (port: number): string[] => [`127.0.0.1:${port}`, `localhost:${port}`];
  const screenHosts = (config.trustedPorts ?? []).flatMap(localHosts);

  /** Só atende quem chamou este computador pelo nome local e veio da própria tela. */
  const guard = (req: IncomingMessage): void => {
    const allowed = localHosts((server.address() as AddressInfo).port);
    const host = (req.headers.host ?? '').toLowerCase();
    if (req.headersDistinct.host?.length !== 1 || !allowed.includes(host)) throw new HttpError(403, 'A central só atende pedidos feitos a este computador.');
    const origin = req.headers.origin;
    if (origin !== undefined && ![...allowed, ...screenHosts].some((h) => origin === `http://${h}`)) throw new HttpError(403, 'A central só atende a tela do AiOffice deste computador.');
    if (req.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'A central só atende a tela do AiOffice deste computador.');
  };

  const jsonBody = async (req: IncomingMessage, res: ServerResponse, limit: number): Promise<unknown> => {
    return parseJson(await readBody(req, res, limit));
  };

  const allow = (req: IncomingMessage, res: ServerResponse, ...methods: string[]): string => {
    const method = req.method ?? 'GET';
    if (!methods.includes(method)) {
      res.setHeader('Allow', methods.join(', '));
      throw new HttpError(405, 'A central não aceita este tipo de pedido neste endereço.');
    }
    if (method !== 'GET') {
      const type = req.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase();
      if (req.headersDistinct['content-type']?.length !== 1 || type !== 'application/json') {
        throw new HttpError(415, 'A central só aceita pedidos em JSON.');
      }
    }
    return method;
  };

  async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const parts = url.pathname.split('/').slice(2).map(segment);
    const [head, a, b] = parts;
    const now = clock();

    if (head === 'health' && parts.length === 1) {
      allow(req, res, 'GET');
      const body: HealthResponse = { ok: true, name: 'aioffice-hub', version: config.version, adapters: registry.adapters(), features: ['building', ...(config.quotas ? ['quotas'] : []), ...(config.talk?.() ? ['talk'] : [])] };
      return sendJson(res, 200, body);
    }

    if (head === 'offices' && parts.length === 1) {
      allow(req, res, 'GET');
      return sendJson(res, 200, store.list());
    }

    if (head === 'offices' && parts.length === 2 && a !== undefined) {
      const method = allow(req, res, 'GET', 'PUT', 'DELETE');
      if (!OFFICE_ID_PATTERN.test(a)) throw new HttpError(400, 'O identificador do escritório só pode ter letras minúsculas, números, _ e -.');
      if (method === 'GET') {
        const record = store.get(a);
        if (!record) throw new HttpError(404, 'Este escritório não existe na central.');
        return sendJson(res, 200, record);
      }
      if (method === 'PUT') return sendJson(res, 200, store.save(a, await jsonBody(req, res, OFFICE_MAX_BYTES), now));
      const body = await readBody(req, res, OFFICE_MAX_BYTES);
      if (body.length) parseJson(body);
      store.remove(a);
      return sendJson(res, 200, { ok: true });
    }

    if (head === 'active-office' && parts.length === 1) {
      allow(req, res, 'PUT');
      const body = await jsonBody(req, res, ENVELOPE_SLACK);
      const id = isObject(body) ? body.id : undefined;
      if (typeof id !== 'string' || !OFFICE_ID_PATTERN.test(id)) throw new HttpError(400, 'O pedido não diz qual escritório deve abrir primeiro.');
      if (!store.setActive(id)) throw new HttpError(404, 'Este escritório não existe na central.');
      return sendJson(res, 200, { id });
    }

    if (head === 'building' && parts.length === 1) {
      const method = allow(req, res, 'GET', 'PUT');
      if (method === 'GET') {
        const record = store.building();
        if (!record) throw new HttpError(404, 'O prédio ainda não foi gravado na central.');
        return sendJson(res, 200, record);
      }
      return sendJson(res, 200, store.saveBuilding(await jsonBody(req, res, BUILDING_MAX_BYTES + ENVELOPE_SLACK), now));
    }

    if (head === 'quotas' && parts.length === 1 && config.quotas) {
      allow(req, res, 'GET');
      return sendJson(res, 200, config.quotas.read(now));
    }

    if (head === 'agents' && parts.length === 1) {
      allow(req, res, 'GET');
      registry.refresh(now);
      commands.advance(now);
      return sendJson(res, 200, registry.list());
    }

    if (head === 'agents' && parts.length === 3 && a !== undefined && b === 'timeline') {
      allow(req, res, 'GET');
      const after = wholeNumber(url.searchParams.get('after'), 0, 0, Number.MAX_SAFE_INTEGER, 'after');
      const limit = wholeNumber(url.searchParams.get('limit'), TIMELINE_DEFAULT_LIMIT, 1, TIMELINE_MAX_LIMIT, 'limit');
      registry.refresh(now);
      commands.advance(now);
      const page = registry.timeline(a, after, limit);
      if (!page) throw new HttpError(404, 'A central não conhece este agente.');
      return sendJson(res, 200, page);
    }

    if (head === 'commands' && parts.length === 1) {
      allow(req, res, 'POST');
      const body = await jsonBody(req, res, COMMAND_MAX_BYTES);
      registry.refresh(now);
      return sendJson(res, 200, commands.submit(body, now));
    }

    if (head === 'commands' && parts.length === 2 && a !== undefined) {
      allow(req, res, 'GET');
      const receipt = commands.get(a, now);
      if (!receipt) throw new HttpError(404, 'A central não tem recibo para este comando.');
      return sendJson(res, 200, receipt);
    }

    throw new HttpError(404, 'A central não conhece este endereço.');
  }

  function page(req: IncomingMessage, res: ServerResponse, url: URL): void {
    if (!staticDir) throw new HttpError(404, 'A central não conhece este endereço.');
    allow(req, res, 'GET');
    const wanted = segment(url.pathname);
    if (wanted.includes('\0')) throw new HttpError(400, 'O endereço pedido não é válido.');
    let file = normalize(join(staticDir, wanted));
    if (file !== staticDir && !file.startsWith(staticDir + sep)) throw new HttpError(404, 'A central não conhece este endereço.');
    const isFile = (path: string): boolean => {
      try {
        return statSync(path).isFile();
      } catch {
        return false;
      }
    };
    if (!isFile(file)) {
      // Endereço de tela (sem extensão) abre a própria tela; arquivo que não existe é 404.
      if (extname(wanted)) throw new HttpError(404, 'A central não tem este arquivo.');
      file = join(staticDir, 'index.html');
    }
    // Valida também o destino de links, inclusive no fallback para index.html.
    let target: string;
    try {
      target = realpathSync(file);
    } catch {
      throw new HttpError(404, 'A central não tem este arquivo.');
    }
    if (!target.startsWith(staticDir + sep)) throw new HttpError(404, 'A central não tem este arquivo.');
    const data = readFileSync(target);
    res.writeHead(200, {
      ...BASE_HEADERS,
      'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': data.length,
    });
    res.end(data);
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    guard(req);
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      throw new HttpError(400, 'O endereço pedido não é válido.');
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return api(req, res, url);
    page(req, res, url);
  }

  return server;
}
