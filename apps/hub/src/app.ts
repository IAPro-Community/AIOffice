/**
 * A central (hub): servidor HTTP local, sem dependências.
 * Só atende pedidos feitos a 127.0.0.1/localhost com acesso limitado para a extensão autorizada.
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
  integrations?: ReturnType<typeof import('./integrations.ts').createIntegrations>;
  maestro?: ReturnType<typeof import('./maestro.ts').createMaestro>;
  profile?: import('./previous-profile.ts').PreviousProfile;
  history?: ReturnType<typeof import('./history/index.ts').createHistory>;
  terminals?: import('./pty/manager.ts').Terminals;
  live?: import('./live.ts').Live;
  remote?: ReturnType<typeof import('./remote.ts').createRemote>;
  openbot?: ReturnType<typeof import('./agents/openbot.ts').openBotAdapter>;
  original?: import('./original.ts').Original;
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
  /** Origens exatas de extensões, com leitura limitada e instruções só de conversa. */
  trustedOrigins?: string[];
  /** Pasta com a tela já montada, para servir tudo numa porta só. */
  staticDir?: string;
  now?: () => number;
}

const OFFICIAL_EXTENSION = 'chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc';

export function extensionOrigins(value = OFFICIAL_EXTENSION): string[] {
  if (value.trim() === 'off') return [];
  return value.split(',').map(s => s.trim()).filter(s => /^chrome-extension:\/\/[a-p]{32}$/.test(s));
}

const extensionRead = /^\/api\/(?:health|agents|agents\/[^/]+\/(?:timeline|live)|quotas|commands\/[^/]+|queue)$/;
const extensionDenied = () => new HttpError(403, 'A extensão só pode consultar a sessão e enviar instruções de conversa.');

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

  const origins = new Set(config.trustedOrigins);
  const guard = (req: IncomingMessage): boolean => {
    const allowed = localHosts((server.address() as AddressInfo).port);
    const host = (req.headers.host ?? '').toLowerCase();
    if (req.headersDistinct.host?.length !== 1 || !allowed.includes(host)) throw new HttpError(403, 'A central só atende pedidos feitos a este computador.');
    const origin = req.headers.origin;
    if (origin !== undefined && req.headersDistinct.origin?.length !== 1) throw extensionDenied();
    if (origin !== undefined && origins.has(origin)) return true;
    if (origin !== undefined && ![...allowed, ...screenHosts].some((h) => origin === `http://${h}`)) throw new HttpError(403, 'A central só atende a tela do AiOffice deste computador.');
    if (req.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'A central só atende a tela do AiOffice deste computador.');
    return false;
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

  async function api(req: IncomingMessage, res: ServerResponse, url: URL, extension: boolean): Promise<void> {
    const parts = url.pathname.split('/').slice(2).map(segment);
    const [head, a, b] = parts;
    const now = clock();

    if (config.original && head && ['original','messages','permissions','mod','codex','antigravity'].includes(head)) {
      const bridge = config.original;
      const path = url.pathname;
      const origin = req.headers.origin;
      const site = req.headers['sec-fetch-site'];
      const screen = head === 'original' || head === 'messages' || (head === 'permissions' && b === 'decision');
      if (extension || req.socket.remoteAddress !== '127.0.0.1' ||
          Object.keys(req.headers).some(key => /^(forwarded$|x-forwarded-|cf-connecting-ip$|cf-ray$|x-real-ip$)/.test(key)) ||
          (screen ? ((site && site !== 'same-origin') || ((origin !== undefined || req.method !== 'GET') && origin !== 'http://' + req.headers.host))
                  : (origin !== undefined || site !== undefined))) {
        throw new HttpError(403, 'Esta ação exige a tela ou o plugin local da sessão original.');
      }
      const get = path === '/api/original' || (head === 'messages' && parts.length === 2) ||
        (head === 'permissions' && parts.length === 3 && b === 'wait');
      allow(req, res, get ? 'GET' : 'POST');
      if (get && head === 'permissions' && a) {
        return sendJson(res, 200, await bridge.wait(a, Number(url.searchParams.get('timeout') ?? 25)));
      }
      if (get && head === 'messages' && a) return sendJson(res, 200, bridge.receipt(a));
      const body = get ? {} : await jsonBody(req, res, 64 * 1024);
      if (!isObject(body)) throw new HttpError(400, 'Pedido inválido.');
      registry.refresh(clock());
      if (path === '/api/mod/usage') return sendJson(res, 200, { ok: !!config.integrations?.report(body) });
      if (path === '/api/original') return sendJson(res, 200, bridge.list());
      if (path === '/api/messages') return sendJson(res, 201, bridge.send(body));
      if (path === '/api/mod/inbox' || path === '/api/codex/bridge/poll') return sendJson(res, 200, bridge.poll(body, head === 'codex'));
      if (path === '/api/mod/inbox/ack' || path === '/api/codex/bridge/ack') return sendJson(res, 200, bridge.ack(body, head === 'codex'));
      if (path === '/api/codex/events') return sendJson(res, 200, bridge.codexEvent(body));
      if (path === '/api/antigravity/events') return sendJson(res, 200, bridge.event(body, registry.append));
      if (path === '/api/permissions') {
        const pending = bridge.register(body);
        return sendJson(res, pending ? 201 : 200, pending ?? { skip: true });
      }
      if (head === 'permissions' && parts.length === 3 && a && b === 'decision') return sendJson(res, 200, bridge.decide(a, body));
      throw new HttpError(404, 'Ação desconhecida.');
    }

    if (head === 'maestro' || head === 'integrations') {
      const origin = req.headers.origin;
      const site = req.headers['sec-fetch-site'];
      if (extension || req.socket.remoteAddress !== '127.0.0.1' || (site && site !== 'same-origin') ||
          (origin !== undefined && origin !== 'http://' + req.headers.host) || (req.method === 'POST' && !origin) ||
          Object.keys(req.headers).some(key => /^(forwarded$|x-forwarded-|cf-connecting-ip$|cf-ray$|x-real-ip$)/.test(key))) {
        throw new HttpError(403, 'Abra a tela local da central para controlar as integrações.');
      }
      if (head === 'integrations') {
        const service = config.integrations;
        if (!service) throw new HttpError(503, 'Integrações indisponíveis.');
        if (parts.length === 1) {
          allow(req, res, 'GET');
          return sendJson(res, 200, { items: service.list() });
        }
        if (parts.length !== 3 || !a || (b !== 'install' && b !== 'remove')) throw new HttpError(404, 'Ação desconhecida.');
        if (req.method !== 'POST') allow(req, res, 'POST');
        const raw = await readBody(req, res, ENVELOPE_SLACK);
        if (raw.length) allow(req, res, 'POST');
        const body = raw.length ? parseJson(raw) : {};
        if (!isObject(body) || Object.keys(body).length) throw new HttpError(400, 'O pedido deve estar vazio.');
        const { accepted, item } = service.request(a, b);
        return sendJson(res, accepted ? 202 : 409, item);
      }
      const maestro = config.maestro;
      if (!maestro) throw new HttpError(503, 'Controle do Maestro indisponível.');
      if (parts.length === 1) {
        allow(req, res, 'GET');
        return sendJson(res, 200, maestro.status());
      }
      if (parts.length !== 2 || (a !== 'check' && a !== 'install' && a !== 'update')) throw new HttpError(404, 'Ação desconhecida.');
      // Verificar e instalar também aceitam um POST sem corpo.
      const empty = !req.headers['transfer-encoding'] && !Number(req.headers['content-length']);
      if (req.method !== 'POST' || !empty || a === 'update') allow(req, res, 'POST');
      const raw = await readBody(req, res, ENVELOPE_SLACK);
      const body = raw.length ? parseJson(raw) : {};
      if (!isObject(body)) throw new HttpError(400, 'Pedido inválido.');
      const status = maestro.start(a, body.target);
      return sendJson(res, status.state === 'blocked' ? 409 : 202, status);
    }

    const agentAction = head === 'agents' && parts.length === 3 && a && (b === 'takeover' || b === 'stop');
    if (head === 'pty' || agentAction) {
      const site = req.headers['sec-fetch-site'];
      const origin = req.headers.origin;
      if (extension || req.socket.remoteAddress !== '127.0.0.1' ||
          (site && site !== 'same-origin') || (origin && origin !== 'http://' + req.headers.host) ||
          (req.method === 'POST' && !origin)) throw new HttpError(403, 'Abra a tela local da central para usar o terminal.');
      const terminals = config.terminals;
      if (parts.length === 1 && req.method === 'GET') {
        return sendJson(res, 200, { status: terminals?.status ?? { enabled: false, reason: 'Terminal desligado.' }, ptys: terminals?.list() ?? [] });
      }
      if (!terminals?.status.enabled) throw new HttpError(503, terminals?.status.reason ?? 'Terminal desligado.');
      if (head === 'pty' && parts.length === 3 && a && b === 'stream') {
        allow(req, res, 'GET');
        return terminals.attach(a, res);
      }
      allow(req, res, 'POST');
      const body = await jsonBody(req, res, 400 * 1024);
      if (!isObject(body)) throw new HttpError(400, 'Pedido inválido.');
      if (agentAction && a && (b === 'takeover' || b === 'stop')) {
        registry.refresh(clock());
        const info = await terminals.control(a, b, body);
        if (info) return sendJson(res, 201, info);
      } else if (parts.length === 1) return sendJson(res, 201, terminals.create(body));
      else if (parts.length === 3 && a && b) terminals.edit(a, b, body);
      else throw new HttpError(404, 'Rota de terminal desconhecida.');
      res.writeHead(204, BASE_HEADERS);
      res.end();
      return;
    }

    if (config.history && (head === 'history' || head === 'stats' || head === 'timeline')) {
      if (extension) throw extensionDenied();
      allow(req, res, 'GET');
      return sendJson(res, 200, await config.history.request(parts, url.searchParams, now));
    }

    if (head === 'health' && parts.length === 1) {
      allow(req, res, 'GET');
      const body: HealthResponse = { ok: true, name: 'aioffice-hub', version: config.version, adapters: registry.adapters(), features: ['building', ...(config.history ? ['history', 'stats', 'timeline'] : []), ...(config.terminals?.status.enabled ? ['pty'] : []), ...(config.quotas ? ['quotas'] : []), ...(config.talk?.() ? ['talk'] : [])] };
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
        // Não antecipar a primeira gravação nem ocupar o lugar de um prédio trazido pelo navegador.
        if (!record && config.profile && !store.list().offices.length) {
          registry.refresh(now);
          return sendJson(res, 200, config.profile.draft());
        }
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

    if (head === 'agents' && parts.length === 3 && a && b === 'live' && config.live) {
      allow(req, res, 'GET');
      const after = wholeNumber(req.headers['last-event-id'] as string | undefined ?? url.searchParams.get('after'), 0, 0, Number.MAX_SAFE_INTEGER, 'after');
      registry.refresh(now);
      if (!registry.get(a)) throw new HttpError(404, 'A central não conhece este agente.');
      return config.live.read(a, after, req, res);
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

    // O serviço da extensão pode enviar GET sem Origin e com Sec-Fetch-Site: none.
    if (head === 'remote' && req.headers['sec-fetch-site'] === 'none') {
      throw new HttpError(403, 'Use a tela local da central.');
    }
    if (head === 'remote' && a === 'status' && parts.length === 2 && !config.remote?.server.listening) {
      allow(req, res, 'GET');
      return sendJson(res, 200, { available: false, state: 'off', reason: 'Entrada de aparelhos desligada.' });
    }
    if (head === 'remote' && config.remote?.server.listening && parts.length === 2 && a) {
      const method = allow(req, res, a === 'devices' || a === 'status' ? 'GET' : 'POST');
      if ((a === 'start' || a === 'stop') && (req.socket.remoteAddress !== '127.0.0.1' ||
          req.headers.origin !== 'http://' + req.headers.host)) throw new HttpError(403, 'Use a tela local da central.');
      const body = method === 'GET' ? undefined : await jsonBody(req, res, ENVELOPE_SLACK);
      if (a === 'invite' && isObject(body) && body.history === true &&
          (req.socket.remoteAddress !== '127.0.0.1' || req.headers.origin !== 'http://' + req.headers.host ||
          Object.keys(req.headers).some(key => /^(forwarded$|x-forwarded-|cf-connecting-ip$|cf-ray$|x-real-ip$)/.test(key)))) {
        throw new HttpError(403, 'Autorize o histórico na tela local.');
      }
      return sendJson(res, 200, config.remote.local(a, body));
    }

    if (head === 'openbot' && config.openbot) {
      if (a === 'agents' && parts.length === 2) {
        allow(req, res, 'GET');
        return sendJson(res, 200, { agents: await config.openbot.list() });
      }
      if (a === 'commands' && parts.length === 2) {
        allow(req, res, 'POST');
        return sendJson(res, 200, await config.openbot.send(await jsonBody(req, res, COMMAND_MAX_BYTES)));
      }
      if (a === 'commands' && parts.length === 3 && b) {
        allow(req, res, 'GET');
        return sendJson(res, 200, await config.openbot.status(b));
      }
    }

    if (head === 'queue' && parts.length === 1) {
      allow(req, res, 'GET');
      registry.refresh(now);
      return sendJson(res, 200, { queue: commands.queue(now) });
    }

    if (head === 'queue' && parts.length === 3 && a && b) {
      allow(req, res, 'POST');
      await jsonBody(req, res, ENVELOPE_SLACK);
      registry.refresh(clock());
      return sendJson(res, 200, commands.recover(a, b, clock()));
    }

    if (head === 'commands' && parts.length === 1) {
      allow(req, res, 'POST');
      const body = await jsonBody(req, res, COMMAND_MAX_BYTES);
      if (extension && (!isObject(body) || body.type !== 'instruction.send' ||
          (body.access !== undefined && body.access !== 'talk'))) throw extensionDenied();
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
    const extension = guard(req);
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      throw new HttpError(400, 'O endereço pedido não é válido.');
    }
    if (extension && !(req.method === 'GET' && extensionRead.test(url.pathname)) &&
        !(req.method === 'POST' && url.pathname === '/api/commands')) throw extensionDenied();
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return api(req, res, url, extension);
    page(req, res, url);
  }

  return server;
}
