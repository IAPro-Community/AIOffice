import { basename, dirname, join } from 'node:path';
import { addDays, dayKeyOf, fileDaysForQuery, parseDayKey, queryDay, RETENTION_DAYS, StatsBook,
  StatsTracker, systemTimeZone, type AgentInfo, type DayStats } from './daystats.ts';
import { library, safeLabel } from './files.ts';
import { recorder, replay } from './replay.ts';
import { catalog, hash, integer, type Sources } from './sessions.ts';
import type { Usage } from './usage.ts';
import { TIMELINE_KEEP, type Registry } from '../registry.ts';
import { HttpError } from '../http.ts';

interface Options { dir: string; registry: Registry; sources?: Sources; tz?: string }
const opaque = (id: string) => 'old_' + hash(id);

/** Os arquivos antigos podem conter caminhos, nomes de pessoas e a pergunta que iniciou a espera. */
function legacyView(stats: DayStats): DayStats {
  const account = (id: string) => opaque('account:' + id);
  return { ...stats,
    rooms: stats.rooms.map(r => ({ ...r, id: opaque(r.id), name: safeLabel(r.name) })),
    accounts: stats.accounts.map(a => ({ ...a, id: account(a.id), name: 'Conta ' + account(a.id).slice(4, 10), short: '?', color: '#8b98b3' })),
    waits: stats.waits.map(w => ({ agentId: opaque(w.agentId), agentName: 'Agente', account: account(w.account),
      roomId: opaque(w.roomId), roomName: safeLabel(w.roomName), start: w.start, end: w.end, ms: w.ms })),
  };
}

export function createHistory({ dir, registry, sources = {}, tz = systemTimeZone() }: Options) {
  const previous = basename(dir) === 'office3' ? join(dirname(dir), 'habblaud') : undefined;
  const stats = library(dir, 'stats'), frames = library(dir, 'timeline');
  const oldStats = previous && library(previous, 'stats', true);
  const oldFrames = previous && library(previous, 'timeline', true);
  const sessions = catalog(sources, registry, tz);
  const key = (t: number) => dayKeyOf(t, tz);
  const book = new StatsBook(key, stats.read);
  const tracker = new StatsTracker(book);
  const film = recorder(frames);
  const seen = new Map<string, { seq: number; usage?: Usage }>();
  let day = '', flushed = 0, last = 0;
  const warnings = new Set<string>();
  function attempt(action: string, fn: () => void) {
    try { fn(); warnings.delete(action); }
    catch {
      if (!warnings.has(action)) console.error('[hub] Falha no histórico ao ' + action + '.');
      warnings.add(action);
    }
  }
  function flush() {
    for (const d of book.list()) if (d.dirty) attempt('gravar ' + d.key, () => stats.save(d));
  }
  function sample(now: number) {
    const today = key(now);
    const agents = registry.list().agents.filter(a => !a.demo);
    const changed = day !== today;
    if (changed) {
      day = today;
      attempt('limpar resumos antigos', () => stats.prune(addDays(day, -RETENTION_DAYS)));
      attempt('limpar replays antigos', () => frames.prune(addDays(day, -6)));
      book.evictBefore(addDays(day, -1));
    }
    attempt('gravar replay', () => film.recordFrame(day, now, agents));
    attempt('atualizar o resumo', () => {
      // Pré-carrega a véspera para continuar esperas abertas através da meia-noite.
      if (changed && agents.length) {
        book.day(day);
        attempt('ler a véspera', () => { book.day(addDays(day,-1)); });
      }
      const view: AgentInfo[] = agents.map(a => ({
        id: a.id, name: a.provider, sessionId: a.id, kind: a.parentId ? 'sub' : 'main',
        account: a.provider + ':' + a.key.account, roomId: a.projectId || 'none',
        status: a.status === 'waiting_user' ? 'waiting' : a.status === 'done' ? 'idle' : a.status,
        statusSince: a.statusSince,
      }));
      tracker.observe({ agents: view,
        rooms: agents.map(a => ({ id: a.projectId || 'none', name: safeLabel(a.projectName || 'Sem projeto') })),
        accounts: view.map(a => ({ id: a.account, name: a.account.replace(/:default$/, ''), short: a.name.slice(0, 3), color: '#8b98b3' })),
      }, now);
      const ids = new Set(agents.map(a => a.id));
      for (const id of seen.keys()) if (!ids.has(id)) seen.delete(id);
      for (const [i, a] of agents.entries()) {
        const prev = seen.get(a.id);
        const usage = registry.usage?.(a.id);
        seen.set(a.id, { seq: a.lastSeq, usage });
        // O primeiro lote vem do disco. Depois do reinício não contar a conversa de novo.
        if (!prev && !last) continue;
        const ref = { key: (a.parentId ? 's:' : 'm:') + a.id, room: view[i]!.roomId,
          roomName: safeLabel(a.projectName || 'Sem projeto'), account: view[i]!.account };
        // Se a sessão surgiu depois da abertura, incluir também o primeiro pedido novo.
        const after = prev?.seq ?? 0;
        if (a.lastSeq > after) {
          const delta = registry.timeline(a.id, after, TIMELINE_KEEP);
          for (const e of delta?.events ?? []) {
            if (e.at < last || (!prev && e.at === last) || e.at > now) continue;
            if (e.kind === 'message.user') book.addCount(ref, 'prompts', 1, e.at);
            if (e.kind === 'tool.call' || e.kind === 'terminal' || (a.provider === 'codex' && e.kind === 'file.change')) book.addCount(ref, 'toolCalls', 1, e.at);
            if (e.kind === 'status' && e.status === 'done') book.addCount(ref, 'tasksDone', 1, e.at);
          }
        }
        if (prev && usage) for (const k of ['tokensIn','tokensOut','costUSD'] as const) {
          // O primeiro total do Codex pode incluir o histórico inteiro da sessão.
          if (a.provider === 'codex' && !prev.usage) continue;
          book.addCount(ref, k, (usage[k] ?? 0) - (prev.usage?.[k] ?? 0), now);
        }
      }
    });
    if (changed || now - flushed >= 30_000) { flush(); flushed = now; }
    last = now;
  }

  async function request(parts: string[], params: URLSearchParams, now: number, closedOnly = false) {
    const [kind, arg] = parts;
    if (parts.length > 2 || (kind !== 'history' && arg && arg !== 'days')) throw new HttpError(404, 'Consulta desconhecida.');
    if (kind === 'history') return sessions(arg, params, now, closedOnly);
    const today = key(now);
    const first = addDays(today, kind === 'stats' ? -RETENTION_DAYS : -6);
    const within = (d: string) => d >= first && d <= today;
    const current = kind === 'stats' ? stats : frames;
    const old = kind === 'stats' ? oldStats : oldFrames;
    const days = new Set(current.days().filter(within));
    if (kind === 'stats') for (const d of book.list()) if (within(d.key) && d.hours.size) days.add(d.key);
    const legacyDays = old ? old.days().filter(within) : [];
    const info = { tz, today, demoAvailable: false, warnings: [...warnings] };
    if (arg === 'days') return { ...info, days: [...new Set([...days, ...legacyDays, today])].sort().reverse(), legacyDays, currentDays: [...days] };
    const selected = params.get('day') ?? today;
    if (!parseDayKey(selected) || !within(selected)) throw new HttpError(400, 'Data inválida ou fora do período guardado.');
    const source = params.get('source') ?? (!days.has(selected) && legacyDays.includes(selected) ? 'legacy' : 'real');
    if (source !== 'real' && source !== 'legacy') throw new HttpError(400, 'Origem inválida.');
    const legacy = source === 'legacy';
    if (legacy && (!old || !legacyDays.includes(selected))) throw new HttpError(404, 'Não há dados da 2.x neste dia.');
    const base = { ...info, source, serverTime: now };
    if (kind === 'timeline') {
      const page = await replay(legacy && old ? old : frames, selected, integer(params, 'after', 0, 10_000_000),
        integer(params, 'limit', 120, 500, 1), legacy);
      return { ...base, day: selected, ...page };
    }
    const data = [];
    for (const k of fileDaysForQuery(selected, tz, tz).filter(within)) {
      const d = legacy && old ? old.read(k) : book.peek(k) ?? stats.read(k);
      if (d) data.push(d);
    }
    const result = queryDay(data, selected, tz, now);
    return { ...base, stats: legacy ? legacyView(result) : result, partialUsage: true };
  }
  function close() {
    flush();
    attempt('encerrar o replay', () => film.end(last));
  }
  return { sample, request, close };
}
