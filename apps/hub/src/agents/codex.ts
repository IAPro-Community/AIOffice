/**
 * Adaptador do Codex. Aqui é só leitura.
 * Lê as sessões recentes em ~/.codex/sessions/<ano>/<mês>/<dia>/rollout-*.jsonl.
 * Não escreve nada e não chama o Codex. Sem `talk`, declara só `observe`; com `talk`, declara
 * também o que a entrega de instruções (deliver.ts) consegue fazer por cada sessão.
 */
import { amount } from '../history/usage.ts';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import type { AgentStatus } from '@aioffice3/protocol';
import { clip, oneLine } from '../redact.ts';
import { BUSY_STALE_MS, DONE_FOR_MS, type SessionAdapterOptions } from './claude-code.ts';
import { detectGitHubResult, githubCallOf } from './github.ts';
import { sessionFinder, type SessionFile } from './files.ts';
import { projectOf, shortPath } from './project.ts';
import { newTail, readHead, readNewLines, type Tail } from './tail.ts';
import { userText } from './text.ts';
import type { Adapter, Emit, NewEvent, SourceAgent } from './types.ts';

/** `id` na lista de agentes para uma sessão do Codex. */
export const codexAgentId = (sessionId: string): string => `cx_${sessionId.replace(/[^A-Za-z0-9]/g, '').slice(0, 20).toLowerCase() || 'sessao'}`;

const FIRST_READ_BYTES = 1024 * 1024;
const HEAD_BYTES = 16 * 1024;
const TEXT_MAX = 6000;

interface Session {
  usage?: import('../history/usage.ts').Usage;
  id: string;
  sessionId: string;
  tail: Tail;
  cwd?: string;
  seen: boolean;
  phase: 'none' | 'busy' | 'ended';
  lastAt: number;
  /** O que o agente faz agora, pela última etapa vista. */
  doing?: string;
  /** Pedido de aprovação em aberto. */
  ask?: string;
  mtime: number;
  /** Ao trocar de formato, um comando pode vir no registro antigo e no atual. */
  commandIds: Set<string>;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** Junta os pedaços de texto de uma mensagem. */
function textOf(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content.map((c) => str(obj(c)?.text)).filter(Boolean).join('\n');
}

function apply(session: Session, line: string, emit: Emit): void {
  // Só os eventos da conversa interessam; o resto (contagem de tokens, cópias para o modelo) é pulado sem interpretar.
  if (!/"type"\s*:\s*"(?:event_msg|turn_context|session_meta)"/.test(line)) return;
  let rec: Record<string, unknown> | undefined;
  try {
    rec = obj(JSON.parse(line));
  } catch {
    return;
  }
  const payload = obj(rec?.payload);
  if (!rec || !payload) return;
  if (rec.type === 'turn_context' || rec.type === 'session_meta') {
    if (typeof payload.cwd === 'string' && payload.cwd) session.cwd = payload.cwd;
    return;
  }
  if (rec.type !== 'event_msg') return;
  const at = Date.parse(str(rec.timestamp));
  if (!Number.isFinite(at)) return;
  const send = (event: Omit<NewEvent, 'at'>): void => emit(session.id, { ...event, at });
  const kind = str(payload.type);

  if (kind === 'token_count') {
    const u = obj(obj(payload.info)?.total_token_usage);
    if (u) session.usage = { tokensIn: amount(u.input_tokens), tokensOut: amount(u.output_tokens) };
    return;
  }
  if (kind === 'task_started') {
    session.seen = true;
    session.phase = 'busy';
    session.lastAt = at;
    session.doing = 'Pensando';
    session.ask = undefined;
    return;
  }
  if (kind === 'task_complete' || kind === 'turn_aborted') {
    session.seen = true;
    session.phase = kind === 'task_complete' ? 'ended' : 'none';
    session.lastAt = at;
    session.doing = undefined;
    session.ask = undefined;
    const error = oneLine(str(obj(payload.error)?.message));
    if (error) send({ kind: 'error', text: clip(error, 600) });
    return;
  }
  if (kind.endsWith('_approval_request')) {
    session.seen = true;
    session.phase = 'busy';
    session.lastAt = at;
    session.ask = 'Pede a sua aprovação para continuar.';
    send({ kind: 'approval.requested', text: session.ask });
    return;
  }
  const item: Record<string, unknown> | undefined = kind === 'exec_command_end'
    ? { ...payload, type: 'CommandExecution', id: payload.call_id }
    : kind === 'item_completed' ? obj(payload.item) : undefined;
  if (!item) return;
  if (item.type === 'CommandExecution' && str(item.id)) {
    const id = str(item.id);
    if (session.commandIds.has(id)) return;
    session.commandIds.add(id);
    if (session.commandIds.size > 512) session.commandIds.delete(session.commandIds.values().next().value!);
  }
  session.seen = true;
  session.lastAt = at;
  session.ask = undefined;
  switch (item.type) {
    case 'UserMessage': {
      const text = userText(textOf(item.content));
      if (text) send({ kind: 'message.user', text: clip(text, TEXT_MAX) });
      break;
    }
    case 'AgentMessage': {
      const text = textOf(item.content);
      if (text.trim()) send({ kind: 'message.agent', text: clip(text, TEXT_MAX) });
      session.doing = 'Escrevendo a resposta';
      break;
    }
    case 'CommandExecution': {
      const command = Array.isArray(item.command) ? item.command.map(str).join(' ') : str(item.command);
      const duration = obj(item.duration);
      const ms = duration ? Math.round(Number(duration.secs ?? 0) * 1000 + Number(duration.nanos ?? 0) / 1e6) : undefined;
      if (typeof item.cwd === 'string' && item.cwd && !session.cwd) session.cwd = item.cwd;
      const script = Array.isArray(item.command) && ['-c', '-lc'].includes(str(item.command.at(-2)))
        ? str(item.command.at(-1)) : command;
      const confirmed = typeof item.exit_code === 'number' && item.status !== 'declined' && item.status !== 'cancelled';
      const call = confirmed && githubCallOf('Bash', { command: script });
      const output = str(item.aggregated_output) || str(item.formatted_output) || str(item.output) || str(item.stdout);
      const github = call && detectGitHubResult(call, {
        content: item.exit_code === 0 ? output : 'Exit code ' + item.exit_code + '\n' + output,
        isError: item.exit_code !== 0, tur: {},
      });
      send({ kind: 'terminal', ...(github ? { github } : {}), text: clip(`$ ${command}`, 1200), tool: { name: 'Terminal', ...(confirmed ? { ok: item.exit_code === 0 } : {}), ...(ms !== undefined && Number.isFinite(ms) ? { durationMs: ms } : {}) } });
      session.doing = 'Rodando comandos no terminal';
      break;
    }
    case 'FileChange': {
      const paths = Object.keys(obj(item.changes) ?? {});
      for (const path of paths.slice(0, 8)) send({ kind: 'file.change', file: { path: clip(shortPath(path, session.cwd), 300) } });
      const first = paths[0];
      session.doing = first ? `Editando ${basename(first)}` : 'Editando arquivos';
      break;
    }
    case 'Extension': {
      const query = oneLine(str(item.query));
      if (query) send({ kind: 'tool.call', tool: { name: 'Buscar na web', summary: clip(query, 300) } });
      session.doing = 'Pesquisando na web';
      break;
    }
    default:
      // Raciocínio, imagens e outros itens não entram na linha do tempo.
      break;
  }
}

function view(session: Session, now: number): { status: AgentStatus; activity?: string; waitingFor?: string } {
  if (session.phase === 'busy') {
    if (now - Math.max(session.mtime, session.lastAt) > BUSY_STALE_MS) return { status: 'idle' };
    if (session.ask) return { status: 'waiting_user', waitingFor: session.ask };
    return { status: 'working', ...(session.doing ? { activity: session.doing } : {}) };
  }
  if (session.phase === 'ended' && now - session.lastAt <= DONE_FOR_MS) return { status: 'done' };
  return { status: 'idle' };
}

/** A pasta de trabalho aparece na abertura da sessão, que fica no começo do arquivo. */
function cwdFromHead(file: string): string | undefined {
  try {
    const match = /"cwd"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(readHead(file, HEAD_BYTES));
    const value: unknown = match ? JSON.parse(match[1] as string) : undefined;
    return typeof value === 'string' && value ? value : undefined;
  } catch {
    return undefined;
  }
}

export function codexAdapter(options: SessionAdapterOptions): Adapter {
  const finder = sessionFinder(options.dir, 3);
  const sessions = new Map<string, Session>();

  const track = (found: SessionFile): Session => {
    let session = sessions.get(found.file);
    if (!session || found.size < session.tail.offset) {
      const name = basename(found.file, '.jsonl');
      const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(name)?.[0] ?? name;
      session = {
        id: codexAgentId(uuid), commandIds: new Set(),
        sessionId: uuid, tail: newTail(found.file), cwd: cwdFromHead(found.file), seen: false, phase: 'none', lastAt: found.mtime, mtime: found.mtime,
      };
      sessions.set(found.file, session);
    }
    return session;
  };

  return {
    name: 'codex',
    available: () => existsSync(options.dir),
    poll(now, emit) {
      const found = options.only ? [options.only] : finder.recent(now, now - options.recentMs, options.max);
      const live = new Set(found.map((f) => f.file));
      for (const file of sessions.keys()) if (!live.has(file)) sessions.delete(file);
      const out: SourceAgent[] = [];
      for (const item of found) {
        const session = track(item);
        session.mtime = item.mtime;
        let readable = true;
        try {
          for (const line of readNewLines(session.tail, item.size, FIRST_READ_BYTES)) apply(session, line, emit);
        } catch {
          readable = false;
        }
        if (!session.seen) continue;
        const project = projectOf(session.cwd);
        const name = project ? `Codex · ${project.projectName}` : 'Codex';
        const talk = options.talk;
        // Conversa aberta pela central como cópia de outra sessão: é a única em que ela escreve.
        const origin = talk?.originOf('codex', session.sessionId);
        const access = talk?.access('codex').filter(level => level === 'talk') ?? [];
        const reachable = !!talk && readable && !!session.cwd && talk.ready('codex') && access.length > 0;
        let state = readable ? view(session, now) : { status: 'offline' as const };
        if (talk && origin && readable) {
          // Aqui a central sabe ao certo se há um turno aberto: vale mais do que o que o arquivo sugere.
          const busy = state.status === 'working' || state.status === 'shell';
          if (talk.running('codex', session.sessionId)) {
            if (!busy) state = { status: 'working', activity: 'Respondendo a você' };
          } else if (busy || state.status === 'waiting_user') state = { status: 'idle' };
        }
        out.push({
          id: session.id,
          key: { provider: 'codex', account: 'default', agent: 'main', session: session.sessionId },
          name: clip(origin ? `Conversa: ${name}` : name, 48),
          provider: 'codex',
          ...project,
          ...state,
          capabilities: !reachable ? ['observe'] : origin ? ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt'] : ['observe', 'send_when_idle', 'queue_next_turn'],
          ...(reachable ? { delivery: { via: origin ? 'direct' as const : 'copy' as const, access } } : {}),
          ...(origin ? { continues: codexAgentId(origin) } : {}),
          activeAt: session.mtime, ...(session.usage ? { usage: session.usage } : {}),
        });
      }
      return out;
    },
    locate(agentId) {
      for (const session of sessions.values()) if (session.id === agentId) return { sessionId: session.sessionId, ...(session.cwd ? { cwd: session.cwd } : {}) };
      return undefined;
    },
  };
}
