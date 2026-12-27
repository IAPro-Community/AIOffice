/** Porta separada e somente loopback. Lista fechada de operações, sem encaminhar HTTP à central.
 * A autorização de risco usa um segundo canal: confirmação local do pedido exato, de uso único.
 * Referência: https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html
 */
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { COMMAND_MAX_BYTES, TIMELINE_DEFAULT_LIMIT, type Command } from '@aioffice3/protocol';
import type { Commands } from './commands.ts';
import type { Registry } from './registry.ts';
import { mobilePage, mobileRoot } from './mobile.ts';
import { quickTunnel, type TunnelOptions } from './tunnel.ts';
import { HttpError, isObject, parseJson, readBody, sendError, sendJson } from './http.ts';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const denied = () => new HttpError(403, 'Acesso não autorizado ou vencido.');
type Level = 'view' | 'chat' | 'command';
interface Challenge {
  device: string;
  command: Command;
  expiresAt: number;
}

export function remotePort(value?: string) {
  if (value === 'auto') return 0;
  return value && /^[1-9]\d{0,4}$/.test(value) && Number(value) <= 65535 ? Number(value) : undefined;
}

export function createRemote(dir: string, registry: Registry, commands: Commands, clock = Date.now, options: TunnelOptions = {},
  history?: Pick<ReturnType<typeof import('./history/index.ts').createHistory>, 'request'>) {
  const db = new DatabaseSync(join(dir, 'devices.sqlite'), { allowExtension: false });
  db.exec(`PRAGMA trusted_schema=OFF;
    CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL,
      level TEXT NOT NULL CHECK(level IN ('view','chat','command')), created INTEGER NOT NULL)`);
  const actors = new WeakMap<IncomingMessage, string>();
  const challenges = new Map<string, Challenge>();
  // Um endereço temporário exige pareamento próprio, mesmo que o próximo tenha o mesmo nome.
  // Só os aparelhos pareados diretamente na porta local persistem entre aberturas.
  const temporary = new Map<string, { id: string; level: Level; created: number }>();
  // O acesso a conversas encerradas exige opção explícita no convite local.
  // Expira ao reiniciar, inclusive para aparelhos cadastrados antes desta versão.
  const canReadHistory = new Set<string>();
  let invite: { history: boolean; code: string; level: Level; expiresAt: number; tries: number; viaTunnel: boolean } | undefined;
  const mobileDir = mobileRoot(options.mobileDir);
  const tunnel = quickTunnel({ ...options, mobileDir }, () => {
    invite = undefined;
    challenges.clear();
    for (const device of temporary.values()) canReadHistory.delete(device.id);
    temporary.clear();
    server.closeAllConnections();
  });
  const audit = (actor: string, action: string, detail?: Record<string, unknown>) => {
    appendFileSync(join(dir, 'remote.jsonl'), JSON.stringify({ at: clock(), actor, action, ...detail }) + '\n',
      { flag: 'a', mode: 0o600, flush: true });
  };
  const devices = () => [
    ...db.prepare('SELECT id,level,created FROM devices').all(), ...temporary.values(),
  ].sort((a, b) => Number(a.created) - Number(b.created));
  const prune = () => {
    for (const [id, request] of challenges) {
      if (clock() >= request.expiresAt) challenges.delete(id);
    }
  };
  const execute = (device: string, command: Command) => {
    audit(device, command.type, { agent: command.agentId, id: command.id, decision: command.bind?.decision });
    const receipt = commands.submit(command, clock(), true);
    audit(device, 'receipt', { id: command.id, state: receipt.state });
    return receipt;
  };

  // Exclusivo da porta local da central. A porta do aparelho nunca chama este método.
  function local(action: string, body: unknown) {
    prune();
    if (action === 'status') return tunnel.status();
    if (action === 'devices') {
      registry.refresh(clock());
      return { devices: devices().map(d => canReadHistory.has(String(d.id)) ? { ...d, history: true } : d), pending: [...challenges].map(([id, c]) => ({
        id, ...c, approval: registry.get(c.command.agentId)?.approval,
      })) };
    }
    if (!isObject(body)) throw denied();
    if (action === 'stop') {
      const status = tunnel.stop();
      audit('local', 'tunnel-stop');
      return status;
    }
    if (action === 'start') {
      audit('local', 'tunnel-start');
      return tunnel.start((server.address() as AddressInfo).port);
    }
    if (action === 'invite') {
      const { level } = body;
      if (level !== 'view' && level !== 'chat' && level !== 'command') throw denied();
      const include = body.history === true;
      if (include && !history) throw denied();
      audit('local', 'invite', { level, history: include });
      invite = { history: include, code: String(randomInt(100_000_000)).padStart(8, '0'), level,
        expiresAt: clock() + 120_000, tries: 5, viaTunnel: tunnel.status().state === 'on' };
      return { code: invite.code, expiresAt: invite.expiresAt };
    }
    if (typeof body.id !== 'string') throw denied();
    if (action === 'revoke' && devices().some(d => d.id === body.id)) {
      audit('local', 'revoke', { device: body.id });
      canReadHistory.delete(body.id);
      db.prepare('DELETE FROM devices WHERE id=?').run(body.id);
      for (const [key, device] of temporary) if (device.id === body.id) temporary.delete(key);
      for (const [id, c] of challenges) if (c.device === body.id) challenges.delete(id);
      return { ok: true };
    }
    if (action === 'confirm') {
      const c = challenges.get(body.id);
      if (!c || !devices().some(d => d.id === c.device && d.level === 'command')) throw denied();
      challenges.delete(body.id);
      registry.refresh(clock());
      const approval = registry.get(c.command.agentId)?.approval;
      if (!approval || body.actionHash !== approval.actionHash || body.actionHash !== c.command.bind?.actionHash ||
          body.decision !== c.command.bind?.decision || clock() >= c.expiresAt) throw denied();
      audit('local', 'confirm', { device: c.device, id: c.command.id, decision: body.decision });
      return execute(c.device, c.command);
    }
    throw denied();
  }

  const pair = (body: unknown, viaTunnel: boolean) => {
    if (!invite || invite.viaTunnel !== viaTunnel || clock() >= invite.expiresAt || invite.tries <= 0) throw denied();
    invite.tries--;
    if (!isObject(body) || body.code !== invite.code) throw denied();
    const { level, history: include } = invite;
    invite = undefined;
    const id = randomUUID();
    const token = randomBytes(32).toString('base64url');
    audit('local', 'pair', { device: id, level });
    if (viaTunnel) temporary.set(hash(token), { id, level, created: clock() });
    else db.prepare('INSERT INTO devices VALUES (?,?,?,?)').run(id, hash(token), level, clock());
    if (include) canReadHistory.add(id);
    return { id, token, level, ...(include ? { history: true } : {}) };
  };

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const port = (server.address() as AddressInfo).port;
    const host = req.headers.host;
    const localHost = '127.0.0.1:' + port;
    const publicUrl = tunnel.status().url;
    if (req.headersDistinct.host?.length !== 1 || !host ||
        (host !== localHost && 'https://' + host !== publicUrl)) throw denied();
    const origin = req.headers.origin;
    if (origin && origin !== (host === localHost ? 'http://' + host : publicUrl)) throw denied();
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (mobileDir && req.method === 'GET' && !url.pathname.startsWith('/api/')) {
      return mobilePage(mobileDir, url.pathname, res);
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') throw denied();
    const post = req.method === 'POST';
    if (post && (req.headersDistinct['content-type']?.length !== 1 ||
        req.headers['content-type']?.split(';')[0] !== 'application/json')) throw denied();
    if (!post && req.method !== 'GET') throw denied();
    const body = post ? parseJson(await readBody(req, res, COMMAND_MAX_BYTES)) : undefined;
    if (req.destroyed && res.destroyed) throw denied();
    if (host !== localHost && publicUrl !== tunnel.status().url) throw denied();
    if (post && url.pathname === '/api/pair') return sendJson(res, 201, pair(body, host !== localHost));
    // Autenticar após a leitura: o aparelho pode ter sido revogado durante o envio.
    const token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token || req.headersDistinct.authorization?.length !== 1) throw denied();
    const device = host === localHost
      ? db.prepare('SELECT id, level FROM devices WHERE digest=?').get(hash(token))
      : temporary.get(hash(token));
    if (!device) throw denied();
    const actor = String(device.id);
    actors.set(req, actor);
    const level = device.level;
    const now = clock();
    registry.refresh(now);
    if (!post && url.pathname === '/api/agents') {
      audit(actor, 'agents');
      const agents = registry.list().agents.map(({ id, name, provider, status, activity, lastSeq, approval, delivery, capabilities }) => ({
        id, name, provider, status, activity, lastSeq,
        ...(level === 'command' && approval ? { approval } : {}),
        capabilities: capabilities.filter(c => c === 'observe' || (level !== 'view' && c === 'send_when_idle' && delivery?.access.includes('talk')) ||
          (level === 'command' && !!approval && c === 'decide')),
      }));
      return sendJson(res, 200, { agents });
    }
    const past = /^\/api\/history(?:\/([a-f0-9]{32}))?$/.exec(url.pathname);
    if (!post && past && history && canReadHistory.has(actor)) {
      const data = await history.request(past[1] ? ['history', past[1]] : ['history'], url.searchParams, now, true);
      // A varredura cede a vez ao servidor. Uma revogação nesse intervalo tem precedência.
      if (!canReadHistory.has(actor) || res.destroyed) throw denied();
      audit(actor, 'history');
      return sendJson(res, 200, data);
    }
    const timeline = /^\/api\/agents\/([\w.:-]{1,120})\/timeline$/.exec(url.pathname);
    if (!post && timeline?.[1]) {
      const agent = timeline[1];
      const after = Number(url.searchParams.get('after'));
      if (!Number.isSafeInteger(after) || after < 0 || !registry.get(agent)) throw denied();
      audit(actor, 'timeline', { agent });
      return sendJson(res, 200, registry.timeline(agent, after, TIMELINE_DEFAULT_LIMIT));
    }
    const commandId = (id: string) => 'remote-' + hash(actor + ':' + id);
    const receipt = /^\/api\/commands\/([\w-]{6,80})$/.exec(url.pathname);
    if (!post && receipt?.[1] && level !== 'view') {
      const id = commandId(receipt[1]);
      audit(actor, 'read-receipt', { id });
      const result = commands.get(id, now);
      if (!result) throw new HttpError(404, 'Ordem desconhecida.');
      return sendJson(res, 200, { ...result, commandId: receipt[1] });
    }
    if (!post || url.pathname !== '/api/commands' || !isObject(body) || level === 'view' ||
        typeof body.id !== 'string' || !/^[\w-]{6,80}$/.test(body.id) || typeof body.agentId !== 'string') throw denied();
    const agent = registry.get(body.agentId);
    if (!agent || agent.demo || !agent.delivery) throw denied();
    const id = commandId(body.id);
    if (body.type === 'instruction.send' && (body.access ?? 'talk') === 'talk' && (body.mode ?? 'now') === 'now' &&
        typeof body.text === 'string' && agent.delivery.access.includes('talk')) {
      const result = execute(actor, { type: 'instruction.send', agentId: agent.id, id, text: body.text, access: 'talk' });
      return sendJson(res, 200, { ...result, commandId: body.id });
    }
    const bind = body.bind;
    if (level !== 'command' || body.type !== 'approval.decide' || !isObject(bind) || !agent.approval ||
        bind.requestId !== agent.approval.requestId || bind.actionHash !== agent.approval.actionHash ||
        (bind.decision !== 'approve' && bind.decision !== 'deny')) throw denied();
    prune();
    if (challenges.size >= 100 || [...challenges.values()].some(c => c.command.id === id)) throw denied();
    const challenge = randomUUID();
    const command: Command = { type: 'approval.decide', agentId: agent.id, id,
      bind: { requestId: agent.approval.requestId, actionHash: agent.approval.actionHash, decision: bind.decision } };
    const expiresAt = Math.min(now + 60_000, agent.approval.expiresAt ?? Infinity);
    if (expiresAt <= now) throw denied();
    audit(actor, 'request-confirmation', { agent: agent.id, id, decision: bind.decision });
    challenges.set(challenge, { command, device: actor, expiresAt });
    sendJson(res, 202, { pendingLocalConfirmation: true, expiresAt });
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(err => {
      try { audit(actors.get(req) ?? 'remote', 'refused'); } catch { /* A falha do registro também bloqueia a operação. */ }
      if (err instanceof HttpError) return sendError(res, err.status, err.message);
      sendError(res, 503, 'A entrada de aparelhos não está disponível.');
    });
  });
  server.on('close', () => { tunnel.shutdown(); db.close(); });
  return { server, local, shutdown: tunnel.shutdown };
}
