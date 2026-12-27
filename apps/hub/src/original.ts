/** Canal local dos plugins da 2.x. Não escreve no transcript nem usa a fila de cópias. */
import { createHash, randomUUID } from 'node:crypto';
import { basename, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SourceAgent, Emit } from './agents/types.ts';
import type { Profile } from './profiles.ts';
import { HttpError, isObject } from './http.ts';
import { redact } from './redact.ts';

type Body = Record<string, unknown>;
type Target = { id: string; session: string; provider: string; account: string; root?: string };
type Pending = { agentId: string; text: string; expiresAt: number; ticket?: string; session: string; codex: boolean };
type Question = { question: string; options: string[]; multiSelect: boolean };
type Request = {
  id: string; agentId: string; tool: string; input: string; questions?: Question[];
  session: string; expiresAt: number; actionHash: string; result?: Body; wake?: () => void;
};
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const valid = (s: unknown, max: number): s is string => typeof s === 'string' && s.length <= max && !!s.trim();
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const conflict = () => new HttpError(409, 'Sessão ou pedido indisponível. Confira o terminal original.');
const invalid = () => new HttpError(400, 'Dados inválidos para a sessão original.');

// Os hooks antigos podem cortar argumentos nesses limites. Nesses casos, a decisão fica no terminal.
function complete(v: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof v === 'string') return ![200, 1000].includes(v.length) && v.length < 8000;
  if (Array.isArray(v) && v.length >= 200) return false;
  return !v || typeof v !== 'object' || Object.values(v).every(x => complete(x, depth + 1));
}

function parseQuestions(value: unknown): Question[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > 12) return;
  const out: Question[] = [];
  for (const row of value) {
    if (!isObject(row) || !valid(row.question, 2000) || out.some(q => q.question === row.question)) return;
    if (!Array.isArray(row.options) || row.options.length > 32) return;
    const options: string[] = [];
    for (const o of row.options) {
      if (!isObject(o) || !valid(o.label, 1000) || options.includes(o.label)) return;
      options.push(o.label);
    }
    out.push({ question: row.question, options, multiSelect: row.multiSelect === true });
  }
  return out;
}

function checkedAnswers(questions: Question[], value: unknown) {
  if (!Array.isArray(value) || value.length !== questions.length) throw invalid();
  return questions.map((q, question) => {
    const a = value.find(x => isObject(x) && x.question === question);
    if (!a || !Array.isArray(a.options)) throw invalid();
    const options: unknown[] = a.options;
    if (new Set(options).size !== options.length || options.some(i => typeof i !== 'number' || !Number.isInteger(i) || !q.options[i])) throw invalid();
    if (a.other !== undefined && !valid(a.other, 2000)) throw invalid();
    const n = options.length + (a.other ? 1 : 0);
    if (!n || (!q.multiSelect && n > 1)) throw invalid();
    return { question, options, ...(a.other ? { other: a.other } : {}) };
  });
}

export function createOriginal(profiles: Profile[], file = ':memory:', clock = Date.now) {
  // Guardar só recibo e impressão do pedido. Nunca repetir entrega incerta ao reiniciar.
  const db = new DatabaseSync(file, { allowExtension: false });
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA locking_mode=EXCLUSIVE; PRAGMA synchronous=FULL');
  db.exec("CREATE TABLE IF NOT EXISTS original(id TEXT PRIMARY KEY, agentId TEXT, digest TEXT, state TEXT, at INTEGER)");
  db.exec("UPDATE original SET state='unknown' WHERE state IN ('queued','sent')");
  const messages = new Map<string, Pending>();
  const requests = new Map<string, Request>();
  const present = new Map<string, number>();
  const events = new Map<string, { at: number; status: 'working' | 'shell' | 'done'; activity: string }>();
  let installed: Set<string> | undefined;
  function disconnect(provider: string) {
    if (provider === 'codex') { installed = new Set(); codexUntil = 0; }
    for (const target of targets) if (target.provider === provider) {
      present.delete(target.id);
      for (const r of requests.values()) if (r.agentId === target.id && !r.result) {
        r.result = { status: 'released' };
        r.wake?.();
      }
    }
  }
  let codexUntil = 0;
  let targets: Target[] = [];
  const finish = (id: string, state: string) => {
    db.prepare('UPDATE original SET state=? WHERE id=?').run(state, id);
    messages.delete(id);
  };
  function sweep(now: number) {
    for (const [id, m] of messages) if (m.expiresAt <= now) finish(id, m.ticket ? 'unknown' : 'expired');
    for (const [id, r] of requests) {
      if (r.expiresAt <= now) {
        r.wake?.();
        requests.delete(id);
      }
    }
    for (const [id, until] of present) if (until <= now) present.delete(id);
    for (const [id, event] of events) if (now - event.at > 30_000) events.delete(id);
  }
  function observe(agents: SourceAgent[], now: number) {
    sweep(now);
    targets = [];
    const ids = new Set<string>();
    const repeated = new Set<string>();
    for (const { id } of agents) {
      if (ids.has(id)) repeated.add(id);
      ids.add(id);
    }
    for (const agent of agents) {
      if (repeated.has(agent.id) || agent.demo || agent.parentId || agent.continues || agent.status === 'offline') continue;
      const { id, provider, key } = agent;
      const session = provider === 'omp' || provider === 'antigravity' ? agent.legacySession : key.session;
      if (!session || !['claude-code','codex','omp','antigravity'].includes(provider)) continue;
      const root = profiles.find(p => p.provider === provider && p.account === key.account)?.root;
      targets.push({ id, provider, session, account: key.account, root });
      const event = events.get(id);
      if (event && event.at >= agent.activeAt) {
        agent.status = event.status;
        agent.activity = event.activity;
        agent.activeAt = event.at;
      }
    }
  }
  function unique(session: unknown, provider?: string, account?: unknown, home?: unknown) {
    if (!valid(session, 256) || (account !== undefined && !valid(account, 256)) || (home !== undefined && !valid(home, 4096))) return;
    const rows = targets.filter(t => t.session === session && (provider ? provider === t.provider : t.provider !== 'codex')
      && (!account || (t.root && basename(t.root) === account))
      && (!home || (typeof home === 'string' && t.root === resolve(home))));
    return rows.length === 1 ? rows[0] : undefined;
  }
  const online = (t: Target, now: number) => t.provider === 'codex'
    ? codexUntil > now && !!t.root && (!installed || installed.has(t.root)) && uuid.test(t.session)
    : (present.get(t.id) ?? 0) > now;
  function list() {
    const now = clock();
    sweep(now);
    return {
      agents: targets.filter(t => online(t, now)).map(t => t.id),
      requests: [...requests.values()].filter(r => !r.result).map(({ wake, session, ...r }) => r),
    };
  }
  function receipt(id: string) {
    sweep(clock());
    const row = db.prepare('SELECT id,agentId,state,at FROM original WHERE id=?').get(id);
    if (!row) throw new HttpError(404, 'Recibo desconhecido.');
    return row;
  }
  function send({ id, agentId, text }: Body) {
    if (!valid(id, 96) || !/^[\w-]{8,96}$/.test(id) || !valid(agentId, 160) || !valid(text, 6000) || text.includes('\0')) throw invalid();
    const now = clock();
    sweep(now);
    const digest = hash(JSON.stringify([agentId, text]));
    const old = db.prepare('SELECT digest FROM original WHERE id=?').get(id);
    if (old) {
      if (old.digest !== digest) throw conflict();
      return receipt(id);
    }
    const target = targets.find(t => t.id === agentId);
    if (!target || !online(target, now)) throw conflict();
    if (messages.size >= 128 || [...messages.values()].filter(m => m.agentId === agentId).length >= 8) {
      throw new HttpError(429, 'Aguarde a confirmação das mensagens anteriores.');
    }
    db.prepare("INSERT INTO original VALUES (?,?,?,'queued',?)").run(id, agentId, digest, now);
    messages.set(id, { agentId, text, session: target.session, codex: target.provider === 'codex', expiresAt: now + 120_000 });
    return receipt(id);
  }
  function poll(body: Body, codex: boolean) {
    const now = clock();
    sweep(now);
    const target = codex ? undefined : unique(body.session, undefined, body.account);
    if (codex) codexUntil = now + 15_000;
    else if (!target || target.provider === 'codex') return { messages: [] };
    else present.set(target.id, now + (target.provider === 'antigravity' ? 120_000 : 15_000));
    const batch = [];
    for (const [id, m] of messages) {
      if (m.ticket || m.codex !== codex) continue;
      const to = codex ? targets.find(t => t.id === m.agentId) : target;
      if (!to || to.id !== m.agentId || to.session !== m.session || !online(to, now)) continue;
      m.ticket = randomUUID();
      db.prepare("UPDATE original SET state='sent' WHERE id=?").run(id);
      batch.push({ id: m.ticket, text: m.text, ...(codex ? { thread: to.session, codexHome: to.root, account: to.account } : {}) });
      if (batch.length === 8) break;
    }
    return { messages: batch };
  }
  function ack(body: Body, codex: boolean) {
    sweep(clock());
    if (!Array.isArray(body.results) || body.results.length > 128) throw invalid();
    for (const r of body.results) {
      if (!isObject(r) || typeof r.ok !== 'boolean' || !valid(r.id, 96)) throw invalid();
      for (const [id, m] of messages) {
        if (m.ticket === r.id && m.codex === codex && (codex || m.session === body.session)) finish(id, r.ok ? 'delivered' : 'failed');
      }
    }
    return { ok: true };
  }
  function register(body: Body) {
    const now = clock();
    sweep(now);
    const codex = body.provider === 'codex';
    const target = unique(body.session_id, codex ? 'codex' : 'claude-code', body.account, body.codexHome);
    const tool = body.tool_name;
    const data = body.tool_input;
    if (!target || (body.provider !== undefined && !codex && body.provider !== 'claude-code') || body.agent_id || requests.size >= 128 || !valid(tool, 128) || !isObject(data) ||
      !complete(data) || !Number.isSafeInteger(body.timeout_ms) || Number(body.timeout_ms) < 1) return;
    if (!/^[A-Za-z0-9_.:-]+$/.test(tool)) return;
    const input = JSON.stringify(data);
    const ask = tool === 'AskUserQuestion';
    const questions = ask && !codex ? parseQuestions(data.questions) : undefined;
    if ((ask && !questions) || input.length > 16_000 || redact(tool + ' ' + input).redacted) return;
    const id = randomUUID();
    const expiresAt = now + Math.min(900_000, Number(body.timeout_ms));
    const agentId = target.id;
    requests.set(id, { id, session: target.session, agentId, tool, input, questions, expiresAt, actionHash: hash(JSON.stringify([id, agentId, tool, input])) });
    return { id, expiresAt };
  }
  function decide(id: string, body: Body) {
    sweep(clock());
    const r = requests.get(id);
    if (!r || r.result || body.actionHash !== r.actionHash || body.agentId !== r.agentId || !targets.some(t => t.id === r.agentId && t.session === r.session)) throw conflict();
    const { behavior } = body;
    if (behavior === 'terminal') r.result = { status: 'released' };
    else if (behavior === 'deny') r.result = { status: 'decided', behavior, ...(valid(body.message, 1000) ? { message: body.message } : {}) };
    else if (behavior === 'allow' && !r.questions) r.result = { status: 'decided', behavior };
    else if (behavior === 'answer' && r.questions) r.result = { status: 'decided', behavior, answers: checkedAnswers(r.questions, body.answers) };
    else throw invalid();
    r.wake?.();
    return { ok: true };
  }
  async function wait(id: string, seconds: number) {
    sweep(clock());
    const r = requests.get(id);
    if (!r) return { status: 'released' };
    if (r.wake) throw conflict();
    if (!r.result && seconds > 0) await new Promise<void>(resolve => {
      const timer = setTimeout(done, Math.min(25_000, seconds * 1000, r.expiresAt - clock()));
      function done() { clearTimeout(timer); delete r!.wake; resolve(); }
      r.wake = done;
    });
    if (r.result || clock() >= r.expiresAt) requests.delete(id);
    if (clock() >= r.expiresAt) return { status: 'released' };
    return r.result ?? { status: 'pending' };
  }
  function codexEvent(body: Body) {
    const data = body.event;
    if (!isObject(data)) throw invalid();
    const t = unique(data.session_id, 'codex', body.account, body.codexHome);
    if (t && data.hook_event_name === 'SessionEnd') {
      for (const r of requests.values()) if (r.agentId === t.id && !r.result) {
        r.result = { status: 'released' };
        r.wake?.();
      }
    }
    return { ok: !!t };
  }
  function event(body: Body, emit: Emit) {
    const data = body.payload;
    const name = body.name;
    if (!isObject(data) || typeof name !== 'string' || !['PreInvocation','SessionStart','PreToolUse','PostToolUse','PostInvocation','Stop'].includes(name)) throw invalid();
    const t = unique(data.conversationId, 'antigravity');
    if (!t) return { ok: false };
    const at = clock();
    const done = name === 'Stop' || name === 'PostInvocation';
    const shell = name === 'PreToolUse' && isObject(data.toolCall) && /^(run_command|shell|bash|terminal)$/i.test(String(data.toolCall.name));
    const status = done ? 'done' : shell ? 'shell' : 'working';
    const activity = done ? 'Terminou' : shell ? 'No terminal' : 'Trabalhando';
    present.set(t.id, at + 120_000);
    events.set(t.id, { at, status, activity });
    emit(t.id, { kind: 'status', at, status, text: activity });
    return { ok: true };
  }
  return { disconnect, codexProfiles(roots: Set<string>) { installed = roots; }, observe, list, receipt, send, poll, ack, register, decide, wait, event, codexEvent, close() {
    for (const r of requests.values()) r.wake?.();
    db.close();
  } };
}

export type Original = ReturnType<typeof createOriginal>;
