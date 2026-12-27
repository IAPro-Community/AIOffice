/** Sessões locais da 2.x. Nenhuma ponte de envio é inferida pela presença de um arquivo. */
import { amount, accumulate } from '../history/usage.ts';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { clip, oneLine } from '../redact.ts';
import { BUSY_STALE_MS, DONE_FOR_MS, type SessionAdapterOptions } from './claude-code.ts';
import { sessionFinder, type Finder, type SessionFile } from './files.ts';
import { projectOf } from './project.ts';
import { newTail, readHead, readNewLines, type Tail } from './tail.ts';
import { userText } from './text.ts';
import type { Adapter, Emit, SourceAgent } from './types.ts';

type Row = Record<string, unknown>;
const object = (v: unknown): Row => v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {};
const str = (v: unknown) => typeof v === 'string' ? v.trim() : '';
function parse(line: string): Row {
  try { return object(JSON.parse(line)); } catch { return {}; }
}
function time(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Date.parse(str(value));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

interface Session {
  usage?: import('../history/usage.ts').Usage;
  id: string;
  tail: Tail;
  cwd?: string;
  legacySession?: string;
  title?: string;
  at: number;
  status?: SourceAgent['status'];
  activity?: string;
  calls: Map<string, string>;
}
type Options = Omit<SessionAdapterOptions, 'talk'>;
type Store = { root: string; account: string; label: string; finder: Finder };
const firstBytes = 1024 * 1024;
const shell = /^(?:run_command|terminal|shell|bash|exec_command)$/i;
function meta(s: Session, row: Row) {
  if (row.type === 'session' && str(row.id)) s.legacySession = str(row.id);
  if (row.type === 'session' && str(row.cwd)) s.cwd = str(row.cwd);
  if ((row.type === 'title' || row.type === 'title_change') && str(row.title)) s.title = clip(oneLine(str(row.title)), 80);
}

function omp(s: Session, row: Row, mtime: number, emit: Emit) {
  meta(s, row);
  const msg = object(row.message);
  const at = time(row.timestamp, time(msg.timestamp, mtime));
  const start = (id: string, tool: string, started: number) => {
    if (id && s.calls.has(id)) return;
    const name = shell.test(tool) ? 'Terminal' : clip(oneLine(tool), 80);
    if (!name) return;
    if (id) {
      s.calls.set(id, name);
      if (s.calls.size > 512) s.calls.delete(s.calls.keys().next().value!);
    }
    emit(s.id, { kind: 'tool.call', at: started, tool: { name } });
    s.at = started;
    s.status = name === 'Terminal' ? 'shell' : 'working';
    s.activity = name === 'Terminal' ? 'Rodando um comando' : 'Usando ' + name;
  };
  if (row.type === 'custom') {
    const data = object(row.data);
    if (row.customType === 'tool_execution_start') start(str(data.toolCallId), str(data.toolName), time(data.startedAt, at));
    if (row.customType === 'session_exit' && s.status) s.status = 'idle';
    return;
  }
  if (row.type !== 'message') return;
  if (msg.role === 'toolResult') {
    const tool = s.calls.get(str(msg.toolCallId)) || str(msg.toolName) || 'Ferramenta';
    emit(s.id, { kind: 'tool.result', at, tool: { name: shell.test(tool) ? 'Terminal' : clip(tool, 80), ...(typeof msg.isError === 'boolean' ? { ok: !msg.isError } : {}) } });
    s.at = at;
    s.status = 'working';
    s.activity = 'Pensando';
    return;
  }
  if (msg.role !== 'user' && msg.role !== 'assistant') return;
  if (msg.role === 'assistant' && msg.usage) {
    const u = object(msg.usage);
    const cost = object(u.cost).total;
    accumulate(s, str(row.id), amount(u.input) + amount(u.cacheRead), amount(u.output), typeof cost === 'number' ? cost : undefined);
  }
  const blocks = Array.isArray(msg.content) ? msg.content.map(object) : [];
  const raw = str(msg.content) || blocks.filter(b => b.type === 'text').map(b => str(b.text)).join('\n');
  const text = msg.role === 'user' ? userText(raw) : raw;
  if (text) {
    emit(s.id, { at, kind: msg.role === 'user' ? 'message.user' : 'message.agent', text: clip(text, 6000) });
    s.at = at;
    // O aviso de início pode vir antes do texto e da mesma chamada anexada à mensagem.
    if (msg.role === 'user' || !blocks.some(b => b.type === 'toolCall' && s.calls.has(str(b.id)))) {
      s.status = msg.role === 'user' ? 'working' : 'done';
      s.activity = 'Pensando';
    }
  }
  if (msg.role !== 'assistant') return;
  for (const block of blocks) if (block.type === 'toolCall') start(str(block.id), str(block.name), at);
  if (msg.stopReason === 'error' || msg.stopReason === 'aborted') {
    s.status = 'idle';
    s.at = at;
    emit(s.id, { at, kind: 'error', text: 'O turno do OMP foi interrompido.' });
  }
}

function antigravity(s: Session, row: Row, mtime: number, emit: Emit) {
  const user = row.type === 'USER_INPUT' || (row.type === 'GENERIC' && row.source === 'USER_EXPLICIT');
  const agent = row.type === 'PLANNER_RESPONSE' || (row.type === 'GENERIC' && row.source === 'MODEL');
  const at = time(row.created_at, mtime);
  if (row.status === 'ERROR') {
    emit(s.id, { at, kind: 'error', text: 'O Antigravity registrou um erro.' });
    s.status = 'idle';
    s.at = at;
    return;
  }
  if (!user && !agent) return;
  const text = user ? userText(str(row.content)) : str(row.content);
  if (text) {
    emit(s.id, { at, kind: user ? 'message.user' : 'message.agent', text: clip(text, 6000) });
    s.status = user || row.status === 'RUNNING' ? 'working' : 'done';
    s.activity = 'Pensando';
    s.at = at;
  }
  if (row.type !== 'PLANNER_RESPONSE' || !Array.isArray(row.tool_calls)) return;
  for (const raw of row.tool_calls.slice(0, 32)) {
    const call = object(raw);
    const name = clip(oneLine(str(call.name)), 80);
    if (!name) continue;
    const terminal = shell.test(name);
    if (terminal) {
      const args = typeof call.args === 'string' ? parse(call.args) : object(call.args);
      const cwd = str(args.Cwd ?? args.cwd ?? args.WorkingDirectory ?? args.workingDirectory);
      if (isAbsolute(cwd) && cwd !== homedir()) s.cwd = cwd;
    }
    // DONE da etapa de planejamento não confirma êxito de um comando.
    emit(s.id, { at, kind: 'tool.call', tool: { name: terminal ? 'Terminal' : name } });
    s.status = row.status === 'DONE' ? 'idle' : terminal ? 'shell' : 'working';
    s.activity = terminal ? 'Rodando um comando' : 'Usando ' + name;
    s.at = at;
  }
}

function observe(provider: 'omp' | 'antigravity', stores: Store[], options: Options): Adapter {
  const sessions = new Map<string, Session>();
  const apply = provider === 'omp' ? omp : antigravity;
  function read(store: Store, file: SessionFile, emit: Emit) {
    let s = sessions.get(file.file);
    if (!s || file.size < s.tail.offset) {
      const id = provider + '_' + createHash('sha256').update(store.account + '/' + relative(store.root, file.file)).digest('hex').slice(0, 24);
      s = { id, tail: newTail(file.file), at: 0, calls: new Map() };
      if (provider === 'omp' && file.size > firstBytes) {
        for (const line of readHead(file.file, 64 * 1024).split('\n')) meta(s, parse(line));
      }
      sessions.set(file.file, s);
    }
    for (const line of readNewLines(s.tail, file.size, firstBytes)) apply(s, parse(line), file.mtime, emit);
    return s;
  }
  return {
    name: provider,
    available: () => stores.some(store => existsSync(store.root)),
    poll(now, emit) {
      const files = stores.flatMap(store => (options.only
        ? (relative(store.root, options.only.file).startsWith('..') ? [] : [options.only])
        : store.finder.recent(now, now - options.recentMs, options.max))
        .map(file => ({ store, file }))).sort((a, b) => b.file.mtime - a.file.mtime).slice(0, options.max);
      const live = new Set(files.map(f => f.file.file));
      for (const key of sessions.keys()) if (!live.has(key)) sessions.delete(key);
      const out: SourceAgent[] = [];
      for (const { store, file } of files) {
        let s: Session;
        try { s = read(store, file, emit); } catch { continue; }
        if (!s.status) continue;
        const status = now - s.at > (s.status === 'done' ? DONE_FOR_MS : BUSY_STALE_MS) ? 'idle' : s.status;
        const project = projectOf(s.cwd);
        const title = s.title || project?.projectName;
        out.push({
          legacySession: provider === 'omp' ? s.legacySession : relative(store.root, file.file).split(/[\\/]/)[0],
          id: s.id, provider, key: { provider, account: store.account, agent: 'main', session: s.id },
          name: title ? store.label + ' · ' + title : store.label, ...project, status,
          ...(['working', 'shell'].includes(status) ? { activity: s.activity } : {}),
          activeAt: file.mtime, ...(s.usage ? { usage: s.usage } : {}), capabilities: ['observe'],
        });
      }
      return out;
    },
  };
}

export function ompAdapter(options: Options): Adapter {
  const root = options.dir;
  return observe('omp', [{ root, label: 'OMP', account: 'default', finder: sessionFinder(root, 1, [/./, /\.jsonl$/]) }], options);
}

export function antigravityStores(options: Pick<Options, 'dir'>) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const stores = ['app', 'ide', 'cli'].map(account => {
    const root = join(options.dir, account === 'app' ? 'antigravity' : 'antigravity-' + account, 'brain');
    const label = account === 'app' ? 'Antigravity' : 'Antigravity ' + account.toUpperCase();
    return { root, account, label, finder: sessionFinder(root, 3, [uuid, '.system_generated', 'logs', 'transcript.jsonl']) };
  });
  return stores;
}

export function antigravityAdapter(options: Options): Adapter {
  return observe('antigravity', antigravityStores(options), options);
}
