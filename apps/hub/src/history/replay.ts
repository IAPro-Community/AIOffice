import { appendFileSync, createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import type { AgentSnapshot } from '@aioffice3/protocol';
import { projectOf } from '../agents/project.ts';
import { HttpError } from '../http.ts';
import { hash } from './sessions.ts';
import { type library, MB, safeLabel } from './files.ts';

type Library = ReturnType<typeof library>;
type Row = Record<string, unknown>;
const record = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const string = (v: unknown) => typeof v === 'string' ? v : '';
const providers = ['claude-code','codex','omp','antigravity','openbot','opencode','hermes','muse'];
const statuses = ['idle','working','waiting_user','shell','done','offline'];
const activities = ['think','message','read','edit','search','shell','delegate','tool','wait'];
const idOf = (id: string, legacy: boolean) => !legacy && /^[a-z0-9_]{1,64}$/i.test(id) ? id : 'old_' + hash(id);
const oldActivities = new Map(Object.entries({
  prompt: 'message', respond: 'message', communicate: 'message', run: 'shell', test: 'shell', git: 'shell',
  write: 'edit', web: 'search', browser: 'search', plan: 'think', compact: 'think', ask: 'wait', mcp: 'tool', skill: 'tool',
}));
const hardLimit = 30 * MB;

function frameAgent(a: Row, legacy: boolean, rooms: Map<string, Row>) {
  const room = rooms.get(string(a.roomId));
  const project = legacy ? projectOf(string(room?.path) || string(a.roomId)) : undefined;
  const projectId = project?.projectId || string(a.projectId);
  const projectName = safeLabel(string(room?.name) || project?.projectName || string(a.projectName));
  const status = a.status === 'waiting' ? 'waiting_user' : string(a.status);
  const provider = !a.provider || a.provider === 'claude' ? 'claude-code' : string(a.provider);
  const raw = string(a.activityKind) || (record(a.activity) ? string(a.activity.kind) : '');
  const kind = legacy ? oldActivities.get(raw) ?? raw : raw;
  const seed = a.appearanceSeed ?? a.seed;
  return {
    id: idOf(string(a.id), legacy), provider: providers.includes(provider) ? provider : 'other',
    status: statuses.includes(status) ? status : 'offline', statusSince: Number.isFinite(a.statusSince) ? a.statusSince : 0,
    appearanceSeed: Number.isFinite(seed) ? seed : 0,
    ...(/^p_[a-f0-9]{12}$/.test(projectId) ? { projectId, projectName } : {}),
    ...(string(a.parentId) ? { parentId: idOf(string(a.parentId), legacy) } : {}),
    ...(activities.includes(kind) ? { activityKind: kind } : {}),
  };
}

/** Mesmo esquema de quadros e diferenças da 2.x, sem serializar nomes de sessões ou textos de ferramentas. */
export function recorder(files: Library) {
  let day = '', last = 0, keyAt = 0;
  let previous = new Map<string, string>();
  function append(key: string, value: object) {
    const f = files.file(key, true)!;
    const line = JSON.stringify(value) + '\n';
    if (f.size + Buffer.byteLength(line) > hardLimit) return false;
    appendFileSync(f.path, line, { mode: 0o600 });
    return true;
  }
  function recordFrame(key: string, at: number, agents: AgentSnapshot[]) {
    const fresh = day !== key || at < last || at - last > 300_000;
    if (!agents.length && !previous.size && (!day || day !== key)) return;
    const full = fresh || at - keyAt >= 300_000;
    const clean = agents.map(a => frameAgent(a as unknown as Row, false, new Map()));
    const next = new Map(clean.map(a => [a.id, JSON.stringify(a)]));
    const changes: [string, unknown][] = [];
    if (!full) {
      for (const a of clean) if (previous.get(a.id) !== next.get(a.id)) changes.push([a.id, a]);
      for (const id of previous.keys()) if (!next.has(id)) changes.push([id, null]);
      if (!changes.length) return;
    }
    const ok = append(key, full
      ? { t: 'k', at, v: 1, every: 300_000, boot: fresh, agents: clean, rooms: [], accounts: [] }
      : { t: 'd', at, agents: changes });
    if (!ok) return;
    if (full) keyAt = at;
    last = at;
    day = key;
    previous = next;
  }
  function end(at: number) {
    if (day && at >= last && at - last < 300_000) append(day, { t: 'end', at });
    day = '';
  }
  return { recordFrame, end };
}

function update(map: Map<string, Row>, entries: unknown, full: boolean, partial = true) {
  if (full) map.clear();
  if (!Array.isArray(entries)) return;
  for (const item of entries) {
    const id = full && record(item) ? string(item.id) : Array.isArray(item) ? string(item[0]) : '';
    if (!id || id.length > 512) continue;
    const value = full ? item : item[1];
    if (value === null) map.delete(id);
    else if (record(value) && (map.has(id) || map.size < 512)) map.set(id, { ...(partial ? map.get(id) : undefined), ...value, id });
  }
}

/** Reconstrói antes de paginar. Nem os campos extras da 2.x nem as diferenças cruas saem na resposta. */
export async function replay(files: Library, day: string, after: number, limit: number, legacy: boolean) {
  const file = files.file(day);
  if (!file || !file.size) return { frames: [], next: 0, more: false };
  if (file.size > hardLimit + MB) throw new HttpError(413, 'Gravação diária grande demais.');
  const rooms = new Map<string, Row>(), agents = new Map<string, Row>();
  const frames = [];
  let seq = 0, ready = false, more = false, skipped = 0, count = 0;
  const stream = createReadStream(file.path, { end: file.size - 1 });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      let row: unknown;
      try { row = JSON.parse(line); } catch { skipped++; ready = false; continue; }
      if (!record(row) || typeof row.at !== 'number' || !Number.isFinite(row.at)) continue;
      const full = row.t === 'k' && row.v === 1 && Array.isArray(row.agents);
      if (row.t === 'end') { ready = false; agents.clear(); rooms.clear(); }
      else if (full || (ready && row.t === 'd')) {
        update(rooms, row.rooms, full);
        // Na 2.x cada diferença contém só os campos mudados. Na 3.x contém o agente inteiro.
        update(agents, row.agents, full, legacy);
        ready = true;
      } else { skipped++; ready = false; continue; }
      if (++seq <= after) continue;
      if (frames.length >= limit || count >= 5000) { more = true; break; }
      const visible = [...agents.values()].filter(a => !a.demo && !string(a.id).startsWith('demo:'));
      count += visible.length;
      frames.push({ seq, at: row.at, end: !ready, boot: row.boot === true, agents: visible.map(a => frameAgent(a, legacy, rooms)) });
    }
  } finally { lines.close(); stream.destroy(); }
  return { frames, next: frames.at(-1)?.seq ?? after, more, skipped };
}
