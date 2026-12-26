/** Terminal local do Claude Code. Nenhum caminho de executável, PID ou argumento vem da tela. */
import { randomUUID } from 'node:crypto';
import { accessSync, constants, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import { claudeAgentId } from '../agents/claude-code.ts';
import { BASE_HEADERS, HttpError, isObject } from '../http.ts';
import { talkEnv } from '../talk.ts';
import { readProcInfo, sameProcess, type ProcInfo } from './procinfo.ts';
import { screen, type Screen } from './screen.ts';
import { killWithConsoleReset } from './winkill.ts';

interface Child {
  pid: number;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
  onData(cb: (text: string) => void): void;
  onExit(cb: (result: { exitCode: number }) => void): void;
}
export type Spawn = (file: string, args: string[], opts: {
  cwd: string; env: NodeJS.ProcessEnv; cols: number; rows: number; name: string;
}) => Child;

interface Options {
  enabled: boolean;
  bin?: string;
  account: string;
  locate: (id: string) => { sessionId: string; cwd?: string } | undefined;
  load?: () => Spawn;
  inspect?: (pid: number) => Promise<ProcInfo | undefined>;
  terminate?: (pid: number, info: ProcInfo) => Promise<void>;
  alive?: (pid: number) => boolean;
}
interface Info {
  id: string;
  cwd: string;
  pid: number;
  agentId?: string;
  resumed?: string;
  cols: number;
  rows: number;
  startedAt: number;
  exitedAt?: number;
  exitCode?: number;
}
interface Entry {
  info: Info;
  proc: Child;
  display: Screen;
  clients: Set<ServerResponse>;
  waiting: Map<ServerResponse, string>;
  cleanup?: NodeJS.Timeout;
}
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const mismatch = () => new HttpError(409, 'Não consegui confirmar a sessão aberta. Nenhum processo foi encerrado.');
const frame = (name: string, data: unknown) => 'event: ' + name + '\ndata: ' + JSON.stringify(data) + '\n\n';
const write = (client: ServerResponse, text: string) => {
  if (client.writableLength > 2_097_152) client.destroy();
  else client.write(text);
};
function size(body: Record<string, unknown>) {
  const { cols = 100, rows = 30 } = body;
  if (typeof cols !== 'number' || !Number.isInteger(cols) || cols < 20 || cols > 400 ||
      typeof rows !== 'number' || !Number.isInteger(rows) || rows < 5 || rows > 200) {
    throw new HttpError(400, 'Use de 20 a 400 colunas e de 5 a 200 linhas.');
  }
  return { cols, rows };
}

function validateBin(bin?: string) {
  try {
    if (!bin || !isAbsolute(bin) || !statSync(bin).isFile()) return false;
    accessSync(bin, constants.X_OK);
    return true;
  } catch { return false; }
}

function childEnv(account: string) {
  const env = talkEnv(process.env);
  for (const key of Object.keys(env)) if (/^(?:AIOFFICE_|ELECTRON_|AI_AGENT$|NODE_OPTIONS$)/.test(key)) delete env[key];
  return { ...env, TERM: 'xterm-256color', COLORTERM: 'truecolor', CLAUDE_CONFIG_DIR: account };
}

// Uma instalação pode importar mas falhar no primeiro spawn (por exemplo, spawn-helper no macOS).
// Não encerrar uma sessão externa antes de verificar que o terminal realmente abre.
async function nativeSpawn(): Promise<Spawn> {
  const spawn: Spawn = createRequire(import.meta.url)('node-pty').spawn;
  const probe = spawn(process.execPath, ['-e', 'process.exit(0)'], {
    cwd: process.cwd(), name: 'xterm', cols: 80, rows: 24,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: '' },
  });
  await new Promise<void>((ok, fail) => {
    const timer = setTimeout(() => {
      try { probe.kill(); } catch { /* Já saiu. */ }
      fail();
    }, 4000);
    probe.onExit(({ exitCode }) => { clearTimeout(timer); if (exitCode === 0) ok(); else fail(); });
  });
  return spawn;
}

export async function createTerminals(options: Options) {
  const { bin, account, locate } = options;
  let spawn: Spawn | undefined;
  let reason = 'Terminal desligado.';
  if (options.enabled) {
    if (!validateBin(bin)) reason = 'Claude Code não encontrado.';
    else {
      try { spawn = options.load ? options.load() : await nativeSpawn(); }
      catch { reason = 'Módulo node-pty ausente ou incompatível.'; }
    }
  }
  const status = spawn ? { enabled: true } : { enabled: false, reason };
  const terms = new Map<string, Entry>();
  const busy = new Set<string>();
  const inspect = options.inspect ?? readProcInfo;
  const alive = options.alive ?? ((pid: number) => {
    try { process.kill(pid, 0); return true; } catch { return false; }
  });
  let closed = false;
  const sessions = join(account, 'sessions');
  function record(pid: number) {
    if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid || pid === process.ppid) return;
    try {
      const file = join(sessions, pid + '.json');
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.size > 65536) return;
      const row: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (!isObject(row) || row.pid !== pid || typeof row.sessionId !== 'string' || !uuid.test(row.sessionId) ||
          typeof row.cwd !== 'string' || !isAbsolute(row.cwd)) return;
      return { pid, sessionId: row.sessionId, cwd: resolve(row.cwd),
        startedAt: typeof row.startedAt === 'number' ? row.startedAt : undefined,
        procStart: typeof row.procStart === 'string' ? row.procStart : undefined };
    } catch { return; }
  }
  function drop(t: Entry) {
    clearTimeout(t.cleanup);
    terms.delete(t.info.id);
    for (const client of [...t.clients, ...t.waiting.keys()]) client.end();
    t.waiting.clear();
    t.clients.clear();
    t.display.dispose();
  }
  function list() {
    const out: Info[] = [];
    for (const t of terms.values()) {
      if (t.info.exitedAt && Date.now() - t.info.exitedAt > 600_000) { drop(t); continue; }
      if (!t.info.exitedAt) {
        const session = record(t.info.pid);
        if (session) t.info.agentId = claudeAgentId(session.sessionId);
      }
      out.push({ ...t.info });
    }
    return out;
  }
  function plan(cwd: unknown, body: Record<string, unknown>) {
    if (!spawn || !validateBin(bin) || closed) throw new HttpError(503, 'Terminal indisponível.');
    if (typeof cwd !== 'string' || !isAbsolute(cwd)) throw new HttpError(400, 'Informe o caminho absoluto da pasta.');
    try { if (!statSync(cwd).isDirectory()) throw new Error(); }
    catch { throw new HttpError(400, 'Pasta não encontrada.'); }
    if (list().filter(t => !t.exitedAt).length + busy.size >= 12) throw new HttpError(429, 'Limite de terminais atingido.');
    return { cwd: resolve(cwd), ...size(body) };
  }
  function open(p: ReturnType<typeof plan>, resume?: string) {
    if (!spawn || !bin || closed) throw new HttpError(503, 'Terminal indisponível.');
    const display = screen(p.cols, p.rows);
    let proc: Child;
    try { proc = spawn(bin, resume ? ['--resume', resume] : [], { ...p, env: childEnv(account), name: 'xterm-256color' }); }
    catch {
      display.dispose();
      throw new HttpError(503, resume ? 'A sessão anterior encerrou. Retome com claude --resume ' + resume : 'Não consegui abrir o terminal.');
    }
    const info: Info = { id: randomUUID(), pid: proc.pid, ...p, startedAt: Date.now(),
      ...(resume ? { resumed: resume, agentId: claudeAgentId(resume) } : {}) };
    const t: Entry = { info, proc, display, clients: new Set(), waiting: new Map() };
    terms.set(info.id, t);
    proc.onData(data => {
      if (!terms.has(info.id) || info.exitedAt) return;
      display.write(data);
      const chunk = frame('data', data);
      for (const [client, pending] of t.waiting) {
        if (pending.length + chunk.length > 2_097_152) client.destroy();
        else t.waiting.set(client, pending + chunk);
      }
      for (const client of t.clients) write(client, chunk);
    });
    proc.onExit(({ exitCode }) => {
      info.exitedAt = Date.now();
      info.exitCode = exitCode;
      for (const client of t.clients) client.end(frame('exit', { code: exitCode }));
      if (terms.has(info.id)) {
        t.cleanup = setTimeout(() => drop(t), 600_000).unref();
        const old = [...terms.values()].filter(other => other.info.exitedAt);
        if (old.length > 12) drop(old[0]!);
      }
    });
    return { ...info };
  }
  function get(id: string) {
    const t = terms.get(id);
    if (!t) throw new HttpError(404, 'Terminal desconhecido.');
    return t;
  }
  function attach(id: string, res: ServerResponse) {
    const t = get(id);
    if (t.clients.size + t.waiting.size >= 8) throw new HttpError(429, 'Muitas telas conectadas.');
    res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    t.waiting.set(res, '');
    const timer = setInterval(() => write(res, ': vivo\n\n'), 15_000);
    timer.unref();
    res.on('close', () => { clearInterval(timer); t.waiting.delete(res); t.clients.delete(res); });
    t.display.write('', () => {
      const pending = t.waiting.get(res);
      if (!t.waiting.delete(res) || res.destroyed || res.writableEnded) return;
      try { write(res, frame('reset', t.display.serialize()) + pending); }
      catch { res.destroy(); return; }
      if (t.info.exitedAt) res.end(frame('exit', { code: t.info.exitCode }));
      else t.clients.add(res);
    });
  }
  function edit(id: string, action: string, body: Record<string, unknown>) {
    const t = get(id);
    if (action === 'close') {
      if (t.info.exitedAt) drop(t);
      else t.proc.kill();
      return;
    }
    if (t.info.exitedAt) throw new HttpError(409, 'Terminal encerrado.');
    if (action === 'input') {
      if (typeof body.data !== 'string' || body.data.length > 65536) throw new HttpError(400, 'Entrada inválida.');
      t.proc.write(body.data);
    } else if (action === 'resize') {
      const { cols, rows } = size(body);
      t.proc.resize(cols, rows);
      t.display.resize(cols, rows);
      Object.assign(t.info, { cols, rows });
    } else throw new HttpError(404, 'Operação desconhecida.');
  }
  async function control(id: string, action: 'takeover' | 'stop', body: Record<string, unknown>) {
    if (!spawn || closed) throw new HttpError(503, reason);
    if (busy.has(id)) throw new HttpError(409, 'A sessão já está sendo alterada.');
    const own = list().find(t => t.agentId === id && !t.exitedAt);
    if (own) {
      if (action === 'takeover') return own;
      return edit(own.id, 'close', {});
    }
    const target = locate(id);
    if (!target?.cwd || !uuid.test(target.sessionId) || claudeAgentId(target.sessionId) !== id) throw mismatch();
    const p = action === 'takeover' ? plan(target.cwd, body) : undefined;
    busy.add(id);
    try {
      let files: string[];
      try { files = readdirSync(sessions); } catch { throw mismatch(); }
      const candidates = files.filter(f => /^[1-9]\d{0,9}\.json$/.test(f))
        .map(f => record(Number.parseInt(f, 10))).filter(r => r && r.sessionId === target.sessionId && alive(r.pid));
      const row = candidates[0];
      if (candidates.length !== 1 || !row || row.cwd !== resolve(target.cwd)) throw mismatch();
      const proc = await inspect(row.pid);
      if (!proc || !sameProcess(row, proc)) throw mismatch();
      const stillSame = async () => {
        const current = await inspect(row.pid);
        const reg = record(row.pid);
        return !closed && alive(row.pid) && !!current && sameProcess(row, current) && current.name === proc.name && current.startMs === proc.startMs &&
          current.fileTime === proc.fileTime && reg?.sessionId === row.sessionId && reg.cwd === row.cwd &&
          reg.startedAt === row.startedAt && reg.procStart === row.procStart;
      };
      if (!await stillSame()) throw mismatch();
      if (options.terminate) await options.terminate(row.pid, proc);
      else if (process.platform === 'win32') await killWithConsoleReset(row.pid, proc.fileTime ?? '', stillSame);
      else process.kill(row.pid, 'SIGTERM');
      for (let i = 0; i < 50 && alive(row.pid) && !closed; i++) await new Promise(ok => setTimeout(ok, 100));
      if (closed || alive(row.pid)) throw new HttpError(409, 'O processo não confirmou o encerramento. Confira o outro terminal.');
      if (p) return open(p, row.sessionId);
    } finally { busy.delete(id); }
  }
  return {
    status, list, attach, control, edit,
    create: (body: Record<string, unknown>) => open(plan(body.cwd, body)),
    close() {
      closed = true;
      for (const t of terms.values()) {
        drop(t);
        try { if (!t.info.exitedAt) t.proc.kill(); } catch { /* Já encerrou. */ }
      }
    },
  };
}
export type Terminals = Awaited<ReturnType<typeof createTerminals>>;
