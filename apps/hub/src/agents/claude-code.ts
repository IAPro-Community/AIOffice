/**
 * Adaptador do Claude Code. Aqui é só leitura.
 * Lê as sessões recentes em ~/.claude/projects/<projeto>/<sessão>.jsonl e conta o que elas mostram.
 * Não escreve nada e não chama o Claude Code. Sem `talk`, declara só `observe`; com `talk`, declara
 * também o que a entrega de instruções (deliver.ts) consegue fazer por cada sessão, e mostra o
 * pedido de aprovação que um turno aberto pela central deixou parado.
 */
import { amount, accumulate } from '../history/usage.ts';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import type { AgentApproval, AgentStatus } from '@aioffice3/protocol';
import { clip, oneLine } from '../redact.ts';
import { detectGitHubResult, githubCallOf, githubFromExit, type GitHubCall } from './github.ts';
import { sessionFinder, type SessionFile } from './files.ts';
import { projectOf, shortPath } from './project.ts';
import { newTail, readHead, readNewLines, type Tail } from './tail.ts';
import { userText } from './text.ts';
import type { Adapter, Emit, NewEvent, SourceAgent, TalkLink } from './types.ts';

export interface SessionAdapterOptions {
  /** Pasta das sessões. */
  dir: string;
  /** Arquivo já resolvido pela consulta do histórico, sem subagentes nem entrega. */
  only?: SessionFile;
  /** Só entram sessões mexidas nas últimas tantas horas. */
  recentMs: number;
  /** Máximo de sessões acompanhadas. */
  max: number;
  /** Entrega de instruções. Ausente: só observação. */
  talk?: TalkLink;
}

/** `id` na lista de agentes para uma sessão do Claude Code. */
export const claudeAgentId = (sessionId: string): string => `cc_${sessionId.replace(/[^A-Za-z0-9]/g, '').slice(0, 20).toLowerCase() || 'sessao'}`;

/** O que o agente espera, quando um turno aberto pela central pede a sua decisão. */
export const APPROVAL_WORDS: Record<AgentApproval['kind'], string> = {
  command: 'Pede a sua aprovação para rodar um comando.',
  file: 'Pede a sua aprovação para alterar um arquivo.',
  other: 'Pede a sua aprovação para continuar.',
};

/** Com trabalho aberto e sem nenhum sinal de vida por este tempo, a sessão conta como parada. */
export const BUSY_STALE_MS = 15 * 60_000;
/** Por quanto tempo um turno terminado aparece como "Terminou" antes de virar "Parado". */
export const DONE_FOR_MS = 5 * 60_000;
const FIRST_READ_BYTES = 1024 * 1024;
const DEEP_READ_BYTES = 12 * 1024 * 1024;
const TEXT_MAX = 6000;
const SUMMARY_MAX = 300;

/** Ferramentas em que o agente para e espera uma resposta sua. */
const ASKS_USER = new Set(['AskUserQuestion', 'ExitPlanMode']);
const EDITS_FILE = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const TURN_END_REASONS = new Set(['end_turn', 'stop_sequence', 'max_tokens', 'refusal']);
const TURN_END_SYSTEM = new Set(['turn_duration', 'stop_hook_summary', 'away_summary']);
/** Texto que o próprio Claude Code injeta como se fosse do usuário. */
const NOISE = /^\s*(?:<(?:command-|local-command|system-reminder|task-notification|user-prompt-submit-hook)|Caveat: The messages below|This session is being continued from a previous conversation)/;

interface Pending {
  startedAt: number;
  github?: GitHubCall;
  editPath?: string;
  name: string;
  /** Frase para "o que faz agora". */
  doing: string;
  /** Pergunta ao usuário, quando a ferramenta é uma das que esperam resposta. */
  ask?: string;
}

interface Session {
  usage?: import('../history/usage.ts').Usage;
  id: string;
  sessionId: string;
  parentId?: string;
  tail: Tail;
  deep: boolean;
  cwd?: string;
  title?: string;
  customTitle?: string;
  /** Viu ao menos um registro de conversa. */
  seen: boolean;
  /** `busy`: há um turno em andamento. `ended`: o último turno terminou. */
  phase: 'none' | 'busy' | 'ended';
  /** Hora do último registro de conversa. */
  lastAt: number;
  pending: Map<string, Pending>;
  background: Map<string, { task: string; startedAt: number; github?: GitHubCall }>;
  mtime: number;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);

/** Como uma chamada de ferramenta aparece na linha do tempo e na frase de atividade. */
function toolView(name: string, input: Record<string, unknown>, cwd: string | undefined): { event: Omit<NewEvent, 'at'>; doing: string; ask?: string } {
  const path = str(input.file_path) || str(input.notebook_path) || str(input.path);
  const file = path ? shortPath(path, cwd) : '';
  const call = (label: string, summary: string, doing: string): { event: Omit<NewEvent, 'at'>; doing: string } => ({
    event: { kind: 'tool.call', tool: { name: label, ...(summary ? { summary: clip(oneLine(summary), SUMMARY_MAX) } : {}) } },
    doing,
  });
  if (name === 'Bash') {
    const command = str(input.command);
    const about = oneLine(str(input.description));
    return { event: { kind: 'terminal', text: clip(`$ ${command}`, 1200) }, doing: about ? `No terminal: ${clip(about, 90)}` : 'Rodando um comando no terminal' };
  }
  if (EDITS_FILE.has(name)) return call('Editar arquivo', file || 'arquivo', `Editando ${basename(file) || 'um arquivo'}`);
  if (name === 'Read') return call('Ler arquivo', file, `Lendo ${basename(file) || 'um arquivo'}`);
  if (name === 'Grep' || name === 'Glob') return call('Procurar', str(input.pattern), 'Procurando nos arquivos');
  if (name === 'WebSearch') return call('Buscar na web', str(input.query), 'Pesquisando na web');
  if (name === 'WebFetch') return call('Abrir página', str(input.url), 'Lendo uma página da web');
  if (name === 'Task' || name === 'Agent') return call('Subagente', str(input.description), 'Delegando uma parte a um subagente');
  if (name === 'TodoWrite' || name.startsWith('Task')) return call('Lista de tarefas', '', 'Organizando as tarefas');
  if (name === 'Skill') return call('Skill', str(input.skill), 'Usando uma skill');
  if (name === 'AskUserQuestion') {
    const questions = Array.isArray(input.questions) ? input.questions.map((q) => oneLine(str(obj(q)?.question))).filter(Boolean) : [];
    const ask = clip(questions.join(' ') || 'Fez uma pergunta e espera a sua resposta.', 400);
    return { ...call('Pergunta para você', ask, 'Esperando a sua resposta'), ask };
  }
  if (name === 'ExitPlanMode') return { ...call('Plano para aprovar', '', 'Esperando você aprovar o plano'), ask: 'Montou um plano e espera a sua aprovação para começar.' };
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  const label = mcp ? `${mcp[2]} (${mcp[1]})` : name;
  return call(clip(label, 80), '', `Usando ${clip(mcp ? (mcp[2] as string) : name, 60)}`);
}

/** Recupera só a pasta quando a primeira leitura pula o começo da sessão. */
function initialCwd(file: string): string | undefined {
  let head: string;
  try {
    head = readHead(file, 64 * 1024);
  } catch {
    return undefined;
  }
  for (const line of head.split('\n')) {
    if (!line.includes('"cwd"')) continue;
    try {
      const rec = obj(JSON.parse(line));
      if (rec?.isSidechain !== true && typeof rec?.cwd === 'string' && rec.cwd) return rec.cwd;
    } catch {
      // A última linha da amostra pode estar incompleta.
    }
  }
  return undefined;
}

/** Aplica um registro da sessão ao estado e emite os eventos que ele gera. */
function apply(session: Session, line: string, emit: Emit): void {
  // Registros de bastidor (pedidos à API, anexos, medições) começam pelo tipo: pula sem interpretar.
  if (line.startsWith('{"type":"')) {
    const type = line.slice(9, line.indexOf('"', 9));
    if (type !== 'ai-title' && type !== 'custom-title' && type !== 'user' && type !== 'assistant' && type !== 'system' && type !== 'attachment' && type !== 'queue-operation' && !line.includes('"cwd"')) return;
  }
  let rec: Record<string, unknown> | undefined;
  try {
    rec = obj(JSON.parse(line));
  } catch {
    return;
  }
  if (!rec || (!session.parentId && rec.isSidechain === true)) return;
  if (session.parentId && rec.sessionId && rec.sessionId !== session.sessionId) return;
  if (typeof rec.cwd === 'string' && rec.cwd) session.cwd = rec.cwd;
  const type = rec.type;
  if (type === 'ai-title') {
    session.title = oneLine(str(rec.aiTitle)) || session.title;
    return;
  }
  if (type === 'custom-title') {
    session.customTitle = oneLine(str(rec.customTitle)) || session.customTitle;
    return;
  }
  const at = Date.parse(str(rec.timestamp));
  if (!Number.isFinite(at)) return;
  const send = (event: Omit<NewEvent, 'at'>): void => emit(session.id, { ...event, at });

  // O Claude pode repetir o mesmo aviso na fila, no anexo e na mensagem do usuário.
  const notification = (value: unknown): boolean => {
    const text = str(value).trimStart();
    if (!text.startsWith('<task-notification>')) return false;
    const field = (key: string) => new RegExp('<' + key + '>([\\s\\S]*?)</' + key + '>').exec(text)?.[1]?.trim() ?? '';
    const id = field('tool-use-id');
    const job = session.background.get(id);
    if (!job || (field('task-id') && field('task-id') !== job.task)) return true;
    const status = field('status');
    const code = /exit code (-?\d+)/i.exec(field('summary'))?.[1];
    const failed = /^(failed|failure|error|errored|timeout|timed[_ -]?out)$/i.test(status);
    const stopped = /^(killed|stopped|cancell?ed|aborted|interrupted|terminated)$/i.test(status);
    if (!failed && !stopped && !/^(completed?|success|succeeded|done|finished|exited)$/i.test(status) && (status || !code)) return true;
    session.background.delete(id);
    session.lastAt = Math.max(session.lastAt, at);
    const exit = code ? Number(code) : failed ? 1 : 0;
    const github = !stopped && job.github && !(failed && exit === 0) && githubFromExit(job.github, exit, str(rec.gitBranch));
    send({ kind: 'tool.result', tool: { name: 'Terminal', ok: !stopped && !failed && exit === 0,
      ...(at >= job.startedAt ? { durationMs: at - job.startedAt } : {}) }, ...(github ? { github } : {}) });
    return true;
  };
  if (type === 'queue-operation' && rec.operation === 'enqueue') return void notification(rec.content);
  const attachment = type === 'attachment' && obj(rec.attachment);
  if (attachment && attachment.type === 'queued_command') return void notification(attachment.prompt);

  if (type === 'system') {
    if (TURN_END_SYSTEM.has(str(rec.subtype))) {
      session.phase = 'ended';
      session.pending.clear();
      session.lastAt = at;
    }
    return;
  }
  const message = obj(rec.message);
  if (!message) return;

  if (type === 'user') {
    if (rec.isCompactSummary === true || notification(message.content)) return;
    const content = message.content;
    const blocks: unknown[] = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : [];
    let counted = false;
    for (const raw of blocks) {
      const block = obj(raw);
      if (!block) continue;
      if (block.type === 'text' && notification(block.text)) continue;
      if (rec.isMeta === true) continue;
      if (block.type === 'text') {
        // A instrução interna delegada não é uma mensagem da pessoa.
        if (session.parentId) continue;
        const text = userText(str(block.text));
        if (!text || NOISE.test(text)) continue;
        counted = true;
        if (/^\s*\[Request interrupted by user/.test(text)) {
          send({ kind: 'status', text: 'Você interrompeu o agente.' });
          session.phase = 'ended';
          session.pending.clear();
          continue;
        }
        send({ kind: 'message.user', text: clip(text, TEXT_MAX) });
        session.phase = 'busy';
        session.pending.clear();
      } else if (block.type === 'tool_result') {
        counted = true;
        const id = str(block.tool_use_id);
        const call = session.pending.get(id);
        session.pending.delete(id);
        const failed = block.is_error !== undefined && block.is_error !== false;
        const tur = obj(rec.toolUseResult) ?? {};
        if (id && call?.name === 'Terminal' && !failed) {
          const text = Array.isArray(block.content) ? str(obj(block.content[0])?.text) : str(block.content);
          const task = str(tur.backgroundTaskId) || str(tur.backgroundId) || str(tur.shellId) || str(tur.bash_id)
            || /^Command\b[^"\n]{0,60}?\bbackground\w*\b[^"\n]{0,60}?\bID:\s*([A-Za-z0-9_-]{4,})/i.exec(text.trimStart())?.[1];
          if (task) {
            session.background.set(id, { task, startedAt: call.startedAt, github: call.github });
            if (session.background.size > 64) session.background.delete(session.background.keys().next().value!);
            send({ kind: 'status', text: 'Comando em segundo plano.' });
            continue;
          }
        }
        const detail = failed ? (typeof block.content === 'string' ? block.content : Array.isArray(block.content) ? block.content.map((c) => str(obj(c)?.text)).join('\n') : '') : '';
        // O pedido de edição pode ter sido recusado. Só o resultado confirma a alteração.
        if (call?.editPath && !failed) {
          send({ kind: 'file.change', file: { path: call.editPath } });
        } else {
          const text = [call?.editPath, detail.trim()].filter(Boolean).join('\n');
          const github = call?.github && detectGitHubResult(call.github, {
            content: block.content, tur, isError: failed, branch: str(rec.gitBranch),
          });
          send({ kind: 'tool.result', ...(github ? { github } : {}), tool: { name: call?.name ?? 'Ferramenta', ok: !failed,
            ...(call?.name === 'Terminal' && at >= call.startedAt ? { durationMs: at - call.startedAt } : {}) }, ...(text ? { text: clip(text, 600) } : {}) });
        }
        if (session.phase !== 'ended') session.phase = 'busy';
      }
    }
    if (counted) {
      session.seen = true;
      session.lastAt = at;
    }
    return;
  }

  if (type === 'assistant') {
    const u = obj(message.usage);
    if (u) accumulate(session, str(message.id), amount(u.input_tokens) + amount(u.cache_read_input_tokens) + amount(u.cache_creation_input_tokens), amount(u.output_tokens));
    const blocks = Array.isArray(message.content) ? message.content : [];
    for (const raw of blocks) {
      const block = obj(raw);
      if (!block) continue;
      if (block.type === 'text') {
        const text = str(block.text);
        if (text.trim()) send({ kind: 'message.agent', text: clip(text, TEXT_MAX) });
      } else if (block.type === 'tool_use') {
        const name = str(block.name) || 'Ferramenta';
        const view = toolView(name, obj(block.input) ?? {}, session.cwd);
        send(view.event);
        session.pending.set(str(block.id), {
          startedAt: at,
          name: view.event.tool?.name ?? (view.event.kind === 'terminal' ? 'Terminal' : name),
          doing: view.doing,
          github: block.id ? githubCallOf(name, obj(block.input) ?? {}) : undefined,
          ...(view.ask ? { ask: view.ask } : {}),
          ...(str(block.id) && EDITS_FILE.has(name) ? { editPath: view.event.tool?.summary } : {}),
        });
      }
    }
    session.seen = true;
    session.lastAt = at;
    if (TURN_END_REASONS.has(str(message.stop_reason))) {
      session.phase = 'ended';
      session.pending.clear();
    } else {
      session.phase = 'busy';
    }
  }
}

/** Estado do agente, por regra simples e a partir do que o arquivo mostra. Na dúvida, parado. */
function view(session: Session, now: number): { status: AgentStatus; activity?: string; waitingFor?: string } {
  const pending = [...session.pending.values()];
  const ask = pending.find((p) => p.ask);
  if (ask) return { status: 'waiting_user', waitingFor: ask.ask };
  if (session.phase === 'busy') {
    // Qualquer escrita no arquivo conta como sinal de vida, não só os registros de conversa.
    if (now - Math.max(session.mtime, session.lastAt) > BUSY_STALE_MS) return { status: 'idle' };
    const last = pending[pending.length - 1];
    if (!last) return { status: 'working', activity: 'Pensando' };
    return { status: last.name === 'Terminal' ? 'shell' : 'working', activity: last.doing };
  }
  // O turno pode terminar antes da tarefa. Uma nova conversa ou pergunta tem prioridade.
  if (session.phase === 'ended' && [...session.background.values()].some(job => now - job.startedAt < 24 * 3_600_000)) {
    return { status: 'shell', activity: 'Comando em segundo plano' };
  }
  if (session.phase === 'ended' && now - session.lastAt <= DONE_FOR_MS) return { status: 'done' };
  return { status: 'idle' };
}

export function claudeCodeAdapter(options: SessionAdapterOptions): Adapter {
  const finder = sessionFinder(options.dir, 1);
  // Formatos da 2.4.7, inclusive tarefas em subagents/workflows/<execução>.
  const childFile = /^agent-[\w-]+\.jsonl$/;
  const childPath = [/./, /^[\w-]+$/, 'subagents'];
  const children = sessionFinder(options.dir, 3, [...childPath, childFile]);
  const workflows = sessionFinder(options.dir, 5, [...childPath, 'workflows', /./, childFile]);
  const sessions = new Map<string, Session>();

  const track = (found: SessionFile): Session => {
    let session = sessions.get(found.file);
    if (!session || found.size < session.tail.offset) {
      const path = relative(options.dir, found.file);
      const parts = path.split(sep);
      const parent = parts.length > 2 ? parts[1] : undefined;
      const sessionId = parent || basename(found.file, '.jsonl');
      session = {
        cwd: found.size > FIRST_READ_BYTES ? initialCwd(found.file) : undefined,
        id: parent ? 'cc_sub_' + createHash('sha256').update(path).digest('hex').slice(0, 24) : claudeAgentId(sessionId),
        ...(parent ? { parentId: claudeAgentId(parent) } : {}),
        sessionId, tail: newTail(found.file), deep: false, seen: false, phase: 'none', lastAt: found.mtime, pending: new Map(), background: new Map(), mtime: found.mtime,
      };
      sessions.set(found.file, session);
    }
    return session;
  };

  return {
    name: 'claude-code',
    available: () => existsSync(options.dir),
    poll(now, emit) {
      const found = options.only ? [options.only] : finder.recent(now, now - options.recentMs, options.max);
      const parents = new Set(found.map(f => f.file.slice(0, -6)));
      const since = now - Math.min(options.recentMs, 10 * 60_000);
      const tasks = options.only ? [] : [...children.recent(now, since, options.max), ...workflows.recent(now, since, options.max)]
        .filter(f => parents.has(join(options.dir, ...relative(options.dir, f.file).split(sep).slice(0, 2))))
        .sort((a, b) => b.mtime - a.mtime).slice(0, options.max);
      found.push(...tasks);
      const live = new Set(found.map((f) => f.file));
      for (const file of sessions.keys()) if (!live.has(file)) sessions.delete(file);
      const out: SourceAgent[] = [];
      for (const item of found) {
        const session = track(item);
        session.mtime = item.mtime;
        let readable = true;
        try {
          let lines = readNewLines(session.tail, item.size, FIRST_READ_BYTES);
          // Sessões com blocos enormes no fim: uma segunda tentativa, mais funda, só na primeira leitura.
          if (!session.deep) {
            session.deep = true;
            const buffered: [string, NewEvent][] = [];
            for (const line of lines) apply(session, line, (id, event) => buffered.push([id, event]));
            if (!session.seen && item.size > FIRST_READ_BYTES) {
              session.tail = newTail(item.file);
              session.pending.clear();
              session.phase = 'none';
              buffered.length = 0;
              lines = readNewLines(session.tail, item.size, DEEP_READ_BYTES);
              for (const line of lines) apply(session, line, (id, event) => buffered.push([id, event]));
            }
            for (const [id, event] of buffered) emit(id, event);
          } else {
            for (const line of lines) apply(session, line, emit);
          }
        } catch {
          readable = false;
        }
        if (!session.seen) continue;
        if (session.parentId) {
          const parent = out.find(a => a.id === session.parentId);
          if (!parent || !readable) continue;
          const state = view(session, now);
          const quiet = now - item.mtime;
          if (quiet > (session.phase === 'ended' ? 5000 : session.pending.size ? 600_000 : 120_000)) continue;
          out.push({
            id: session.id, parentId: parent.id, provider: parent.provider,
            key: { ...parent.key, agent: session.id },
            name: 'Subagente · ' + parent.name, projectId: parent.projectId, projectName: parent.projectName,
            ...state, ...(session.usage ? { usage: session.usage } : {}), capabilities: ['observe'], activeAt: item.mtime,
          });
          continue;
        }
        const project = projectOf(session.cwd);
        const title = session.customTitle || session.title;
        const name = title || (project ? `Claude · ${project.projectName}` : 'Claude Code');
        const talk = options.talk;
        // Conversa aberta pela central como cópia de outra sessão: é a única em que ela escreve.
        const origin = talk?.originOf('claude-code', session.sessionId);
        const access = talk?.access('claude-code') ?? [];
        const reachable = !!talk && readable && !!session.cwd && talk.ready('claude-code') && access.length > 0;
        let state: { status: AgentStatus; activity?: string; waitingFor?: string; approval?: AgentApproval } = readable ? view(session, now) : { status: 'offline' };
        if (talk && origin && readable) {
          // Aqui a central sabe ao certo se há um turno aberto: vale mais do que o que o arquivo sugere.
          const busy = state.status === 'working' || state.status === 'shell';
          const approval = talk.asking('claude-code', session.sessionId);
          if (approval) state = { status: 'waiting_user', waitingFor: APPROVAL_WORDS[approval.kind], approval };
          else if (talk.running('claude-code', session.sessionId)) {
            // Num turno da central, o que pediria aprovação é negado na hora ou vira o cartão acima.
            if (!busy) state = { status: 'working', activity: 'Respondendo a você' };
          } else if (busy) state = { status: 'idle' };
        }
        out.push({
          id: session.id,
          key: { provider: 'claude-code', account: 'default', agent: 'main', session: session.sessionId },
          name: clip(origin ? `Conversa: ${name}` : name, 48),
          provider: 'claude-code',
          ...project,
          ...state,
          capabilities: !reachable ? ['observe'] : origin ? ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt', ...(access.includes('run') ? ['decide' as const] : [])] : ['observe', 'send_when_idle', 'queue_next_turn'],
          ...(reachable ? { delivery: { via: origin ? 'direct' as const : 'copy' as const, access } } : {}),
          ...(origin ? { continues: claudeAgentId(origin) } : {}),
          activeAt: session.mtime, ...(session.usage ? { usage: session.usage } : {}),
        });
      }
      return out;
    },
    locate(agentId) {
      for (const session of sessions.values()) if (!session.parentId && session.id === agentId) return { sessionId: session.sessionId, ...(session.cwd ? { cwd: session.cwd } : {}) };
      return undefined;
    },
  };
}
