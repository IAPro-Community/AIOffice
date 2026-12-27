/** Catálogo local de arquivos recentes. A tela recebe uma chave opaca, nunca um caminho a abrir. */
import { scoped, type Profile } from '../profiles.ts';
import { createHash } from 'node:crypto';
import { realpathSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { setImmediate as yieldTurn } from 'node:timers/promises';
import { claudeCodeAdapter, type SessionAdapterOptions } from '../agents/claude-code.ts';
import { codexAdapter } from '../agents/codex.ts';
import { antigravityAdapter, antigravityStores, ompAdapter } from '../agents/observed.ts';
import { sessionFinder, type Finder, type SessionFile } from '../agents/files.ts';
import { HttpError } from '../http.ts';
import { createRegistry, TIMELINE_KEEP, type Registry } from '../registry.ts';
import { dayKeyOf } from './daystats.ts';

export interface Sources { profiles?: Profile[]; claudeDir?: string; codexDir?: string; ompDir?: string; geminiDir?: string }
type Source = { root: string; dir: string; finder: Finder; adapter: typeof claudeCodeAdapter };
type Entry = { id: string; file: SessionFile; source: Source };
const week = 7 * 86_400_000;
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 32);
export function integer(params: URLSearchParams, key: string, fallback: number, max: number, min = 0) {
  const raw = params.get(key);
  if (raw === null) return fallback;
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n < min || n > max) throw new HttpError(400, 'Valor inválido para ' + key + '.');
  return n;
}

function open({ file, source }: Entry, now: number) {
  try {
    // A pasta pode ter virado um link desde a varredura.
    const path = realpathSync(file.file);
    if (relative(realpathSync(source.root), path) !== relative(source.root, file.file)) return;
    const info = statSync(path);
    if (!info.isFile() || info.size !== file.size || Math.round(info.mtimeMs) !== file.mtime) return;
    const options: SessionAdapterOptions = { dir: source.dir, recentMs: week, max: 1, only: file };
    const reg = createRegistry({ adapters: [source.adapter(options)], demoMode: 'never', maxAgents: 1 });
    reg.refresh(now);
    const agent = reg.list().agents[0];
    if (agent) return { agent, reg };
  } catch { /* A sessão pode ter sido removida ou movida. */ }
}

function summary(entry: Entry, now: number, tz: string) {
  const parsed = open(entry, now);
  if (!parsed) return;
  const { agent: a } = parsed;
  const first = parsed.reg.timeline(a.id, 0, TIMELINE_KEEP)?.events.find(e => e.kind === 'message.user');
  const title = first?.text?.replace(/\s+/g, ' ').trim().slice(0, 120) || a.name;
  return { id: entry.id, agentId: a.id, session: a.key.session, provider: a.provider, account: a.key.account, name: a.name, title,
    projectId: a.projectId, projectName: a.projectName, updatedAt: entry.file.mtime, day: dayKeyOf(entry.file.mtime, tz) };
}

export function catalog(sources: Sources, registry: Registry, tz: string) {
  const roots: Source[] = [];
  const add = (dir: string | undefined, depth: number, adapter: Source['adapter']) => {
    if (dir && dir !== 'off') roots.push({ root: resolve(dir), dir: resolve(dir), finder: sessionFinder(resolve(dir), depth, []), adapter });
  };
  for (const p of sources.profiles ?? []) {
    const claude = p.provider === 'claude-code';
    add(p.dir, claude ? 1 : 3, options => scoped((claude ? claudeCodeAdapter : codexAdapter)(options), p));
  }
  add(sources.claudeDir, 1, claudeCodeAdapter);
  add(sources.codexDir, 3, codexAdapter);
  add(sources.ompDir, 1, ompAdapter);
  if (sources.geminiDir && sources.geminiDir !== 'off') {
    const dir = resolve(sources.geminiDir);
    for (const store of antigravityStores({ dir })) roots.push({ ...store, dir, adapter: antigravityAdapter });
  }
  function candidates(now: number) {
    return roots.flatMap(source => source.finder.recent(now, now - week, 150)
      .filter(file => file.mtime <= now + 1000)
      .map(file => ({ source, file, id: hash(file.file) })))
      .sort((a,b) => b.file.mtime - a.file.mtime || a.id.localeCompare(b.id));
  }
  // Guarda só os cartões enquanto o arquivo não mudar. Duas abas dividem a mesma varredura.
  const cache = new Map<string, { stamp: string; card: ReturnType<typeof summary> }>();
  async function scan(now: number) {
    const entries = candidates(now);
    const ids = new Set(entries.map(e => e.id));
    for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
    const list = [];
    for (const entry of entries) {
      const stamp = entry.file.mtime + ':' + entry.file.size;
      let hit = cache.get(entry.id);
      if (!hit || hit.stamp !== stamp) {
        await yieldTurn();
        hit = { stamp, card: summary(entry, now, tz) };
        if (hit.card) cache.set(entry.id, hit);
        else cache.delete(entry.id);
      }
      if (hit.card) list.push(hit.card);
    }
    return list;
  }
  let scanning: ReturnType<typeof scan> | undefined;
  return async (id: string | undefined, params: URLSearchParams, now: number, closedOnly = false) => {
    const limit = integer(params, 'limit', id ? 100 : 30, 150, 1);
    if (id) {
      const after = integer(params, 'after', 0, Number.MAX_SAFE_INTEGER);
      const entry = candidates(now).find(e => e.id === id);
      const found = entry && open(entry, now);
      if (!found || !entry || (closedOnly && registry.get(found.agent.id))) throw new HttpError(404, 'A sessão mudou, saiu dos últimos sete dias ou não está mais disponível.');
      const epoch = hash(id + ':' + entry.file.mtime + ':' + entry.file.size);
      if (params.has('revision') && params.get('revision') !== epoch) throw new HttpError(409, 'A conversa mudou. Abra o histórico de novo.');
      return { id, revision: epoch, readOnly: true, recentOnly: true, ...found.reg.timeline(found.agent.id, after, limit) };
    }
    const offset = integer(params, 'offset', 0, 100000);
    const provider = params.get('provider'), account = params.get('account');
    const q = fold((params.get('q') ?? '').trim().slice(0, 150));
    const data = await (scanning ??= scan(now).finally(() => { scanning = undefined; }));
    // Só misturar o nome e o apelido atuais quando for a mesma sessão. O índice em cache
    // continua pesquisável pelo título e pela pasta originais depois que o agente sair.
    const matches = [];
    for (const { agentId, session, ...card } of data) {
      if ((provider && provider !== card.provider) || (account && account !== card.account)) continue;
      const active = registry.get(agentId);
      if (closedOnly && active) continue;
      const live = active && !active.demo && active.key.session === session && active.key.account === card.account &&
        active.projectId === card.projectId && active.provider === card.provider ? active : undefined;
      if (q && !fold([card.title, card.name, card.provider, card.account, card.projectName, live?.name, live?.projectName].join(' ')).includes(q)) continue;
      matches.push(live ? { ...card, liveId: agentId, name: live.name, projectName: live.projectName } : card);
    }
    const sessions = matches.slice(offset, offset + limit);
    return { sessions, total: matches.length, next: offset + sessions.length, more: offset + sessions.length < matches.length, tz };
  };
}
