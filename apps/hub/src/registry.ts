/**
 * Junta os adaptadores numa lista só de agentes e guarda a linha do tempo de cada um.
 * É aqui que os segredos são ocultados: nada entra na memória da central sem passar por `redact`.
 */
import { createHash } from 'node:crypto';
import type { GitHubEventKind } from './agents/github.ts';
import type { AgentApproval, AgentSnapshot, AgentStatus, AgentsResponse, TimelineEvent, TimelineResponse } from '@aioffice3/protocol';
import { APPROVAL_PREVIEW_KEEP, APPROVAL_TEXT_KEEP, clip, oneLine, redact } from './redact.ts';
import { hash32, type Adapter, type NewEvent, type SourceAgent } from './agents/types.ts';

export type DemoMode = 'auto' | 'always' | 'never';

export interface RegistryOptions {
  original?: import('./original.ts').Original;
  profile?: import('./previous-profile.ts').PreviousProfile;
  /** Adaptadores de agentes reais. */
  adapters: Adapter[];
  /** Elenco de demonstração; ausente = sem demonstração. */
  demo?: Adapter;
  demoMode: DemoMode;
  /** Máximo de agentes reais na lista (os de atividade mais recente). */
  maxAgents: number;
  /** Intervalo mínimo entre duas leituras das fontes. */
  minPollMs?: number;
}

export interface Registry {
  /** Lê as fontes de novo, se já passou o intervalo mínimo. */
  refresh(now: number): void;
  list(): AgentsResponse;
  /** Só para métricas locais, sem expor o identificador da última resposta. */
  usage?(id: string): SourceAgent['usage'];
  get(id: string): AgentSnapshot | undefined;
  /** `null` quando a central nunca viu este agente. */
  timeline(id: string, after: number, limit: number): TimelineResponse | null;
  /** Acrescenta um evento gerado pela própria central (recibos de comando). */
  append(agentId: string, event: NewEvent): void;
  adapters(): string[];
  /** Quantos agentes cada adaptador encontrou na última leitura. */
  counts(): Record<string, number>;
}

/** Eventos guardados por agente. Os mais antigos saem quando passa disto. */
export const TIMELINE_KEEP = 1500;
/** Tamanho máximo do texto de um evento guardado. */
const TEXT_KEEP = 8000;
/** Linha do tempo de quem saiu da lista some depois deste tempo. */
const FORGET_AFTER_MS = 30 * 60_000;

type ActivityKind = 'think' | 'message' | 'read' | 'edit' | 'search' | 'shell' | 'delegate' | 'tool' | 'wait';
interface SceneSignals {
  parentId?: string;
  githubEvent?: { seq: number; at: number; kind: GitHubEventKind };
  activityKind?: ActivityKind;
  lastCommand?: AgentSnapshot['lastCommand'];
}

function activityOf(event: TimelineEvent): ActivityKind | undefined {
  switch (event.kind) {
    case 'terminal': return event.tool?.ok === undefined ? 'shell' : 'think';
    case 'file.change': return 'edit';
    case 'message.user':
    case 'tool.result': return 'think';
    case 'message.agent': return 'message';
    case 'tool.call': {
      const name = event.tool?.name ?? '';
      if (name === 'Terminal') return 'shell';
      if (/^(Subagente|task|agent)$/i.test(name)) return 'delegate';
      if (/^(Ler arquivo|Abrir página|read|view_file|read_file)$/i.test(name)) return 'read';
      if (/^(Editar arquivo|edit|write|write_to_file|replace_file_content)$/i.test(name)) return 'edit';
      if (/^(Procurar|Buscar na web|grep|find|search|grep_search|find_by_name)$/i.test(name)) return 'search';
      return 'tool';
    }
  }
}

interface Log extends SceneSignals {
  events: TimelineEvent[];
  lastSeq: number;
  seenAt: number;
}

export function createRegistry(options: RegistryOptions): Registry {
  const minPoll = options.minPollMs ?? 1500;
  const reported = new Map<string, { kind: GitHubEventKind; until: number }>();
  const logs = new Map<string, Log>();
  const usage = new Map<string, NonNullable<SourceAgent['usage']>>();
  const known = new Map<string, { status: AgentStatus; since: number }>();
  let agents: AgentSnapshot[] = [];
  let signature = '';
  let version = 0;
  let polledAt = -Infinity;
  let clock = 0;
  let counts: Record<string, number> = {};
  /** O elenco de demonstração está na lista agora. */
  let castOn = options.demoMode === 'always' && !!options.demo;

  const logOf = (agentId: string): Log => {
    let log = logs.get(agentId);
    if (!log) {
      log = { events: [], lastSeq: 0, seenAt: clock };
      logs.set(agentId, log);
    }
    return log;
  };

  const append = (agentId: string, { github, ...event }: NewEvent): void => {
    const log = logOf(agentId);
    let hidden = false;
    const clean = (text: string): string => {
      const out = redact(text);
      hidden ||= out.redacted;
      return clip(out.text, TEXT_KEEP);
    };
    const stored: TimelineEvent = { ...event, seq: ++log.lastSeq, agentId };
    if (event.text !== undefined) stored.text = clean(event.text);
    if (event.tool) stored.tool = { ...event.tool, name: clean(event.tool.name), ...(event.tool.summary !== undefined ? { summary: clean(event.tool.summary) } : {}) };
    if (event.file) stored.file = { ...event.file, path: clean(event.file.path) };
    if (event.receipt?.reason !== undefined) stored.receipt = { ...event.receipt, reason: clean(event.receipt.reason) };
    if (hidden) stored.redacted = true;
    log.activityKind = activityOf(stored) ?? log.activityKind;
    if ((stored.kind === 'terminal' || stored.kind === 'tool.result') &&
        stored.tool?.name === 'Terminal' && typeof stored.tool.ok === 'boolean') {
      const ms = stored.tool.durationMs;
      log.lastCommand = { seq: stored.seq, at: stored.at, ok: stored.tool.ok,
        ...(ms !== undefined && Number.isSafeInteger(ms) && ms >= 0 ? { durationMs: ms } : {}) };
    }
    log.events.push(stored);
    if (log.events.length > TIMELINE_KEEP) log.events.splice(0, log.events.length - TIMELINE_KEEP);
    // Só eventos ao vivo. Uma cópia ou reabertura não aciona a cena de novo.
    if (github && known.has(agentId) && stored.at <= clock && clock - stored.at <= 60_000) {
      const project = agents.find(a => a.id === agentId)?.projectId;
      if (!project) return;
      const { kind, number, branch, repo, tag, workflow } = github;
      const ci = kind.startsWith('ci_');
      const key = createHash('sha256').update(JSON.stringify([project, ci ? 'ci' : kind, number, branch, repo, tag, workflow])).digest('hex');
      if (reported.get(key)?.kind === kind) return;
      reported.set(key, { kind, until: clock + (ci ? 60_000 : 12_000) });
      log.githubEvent = { seq: stored.seq, at: stored.at, kind };
    }
  };

  const short = (text: string | undefined, max: number): string | undefined => {
    const clean = text ? clip(oneLine(redact(text).text), max) : '';
    return clean || undefined;
  };

  /** O pedido de aprovação como vai para a tela: sem segredos e com tamanho limitado. */
  const approvalView = (approval: AgentApproval): AgentApproval => {
    let hidden = false;
    let cut = false;
    const clean = (text: string, max: number): string => {
      const out = redact(text);
      hidden ||= out.redacted;
      cut ||= out.text.length > max;
      return clip(out.text, max);
    };
    const text = clean(approval.text, APPROVAL_TEXT_KEEP);
    const preview = approval.preview ? clean(approval.preview, APPROVAL_PREVIEW_KEEP) : '';
    const note = approval.note ? clip(oneLine(redact(approval.note).text), 300) : '';
    return {
      requestId: approval.requestId, actionHash: approval.actionHash, kind: approval.kind, text,
      ...(note ? { note } : {}), ...(preview ? { preview } : {}), at: approval.at, ...(approval.expiresAt ? { expiresAt: approval.expiresAt } : {}),
      ...(hidden ? { redacted: true } : {}), ...(cut ? { clipped: true } : {}),
    };
  };

  const snapshot = (agent: SourceAgent, now: number): AgentSnapshot & SceneSignals => {
    const before = known.get(agent.id);
    let since = before?.since ?? agent.activeAt;
    if (before && before.status !== agent.status) {
      since = now;
      if (!agent.demo) append(agent.id, { kind: 'status', at: now, status: agent.status });
    }
    known.set(agent.id, { status: agent.status, since });
    const activity = short(agent.activity, 160);
    const waitingFor = agent.status === 'waiting_user' ? short(agent.waitingFor, 400) : undefined;
    const approval = agent.status === 'waiting_user' && agent.approval ? approvalView(agent.approval) : undefined;
    const log = logOf(agent.id);
    if (!before || (log.githubEvent && now - log.githubEvent.at > 60_000)) delete log.githubEvent;
    log.seenAt = now;
    return {
      id: agent.id,
      key: { ...agent.key, session: redact(agent.key.session).text },
      name: short(agent.name, 60) ?? 'Agente',
      provider: agent.provider,
      ...(agent.projectId ? { projectId: agent.projectId } : {}),
      ...(agent.projectName ? { projectName: short(agent.projectName, 100) } : {}),
      status: agent.status,
      statusSince: since,
      ...(agent.parentId ? { parentId: agent.parentId } : {}),
      ...(agent.status === 'shell' ? { activityKind: 'shell' as const }
        : agent.status === 'waiting_user' ? { activityKind: 'wait' as const }
        : agent.status === 'working' ? { activityKind: log.activityKind ?? 'think' } : {}),
      ...(log.githubEvent ? { githubEvent: log.githubEvent } : {}),
      ...(log.lastCommand ? { lastCommand: log.lastCommand } : {}),
      ...(activity ? { activity } : {}),
      ...(waitingFor ? { waitingFor } : {}),
      ...(approval ? { approval } : {}),
      capabilities: agent.capabilities,
      ...(agent.delivery ? { delivery: agent.delivery } : {}),
      ...(agent.continues ? { continues: agent.continues } : {}),
      // A cópia aberta pela central aparece com a mesma cara do agente de origem.
      appearanceSeed: agent.appearanceSeed ?? hash32(agent.continues ?? agent.id),
      ...(agent.demo ? { demo: true } : {}),
      lastSeq: log.lastSeq,
    };
  };

  return {
    refresh(now) {
      if (now - polledAt < minPoll) return;
      polledAt = now;
      clock = now;
      for (const [key, { until }] of reported) if (until <= now) reported.delete(key);
      const nextCounts: Record<string, number> = {};
      let real: SourceAgent[] = [];
      for (const adapter of options.adapters) {
        let found: SourceAgent[] = [];
        try {
          if (adapter.available()) found = adapter.poll(now, append);
        } catch (err) {
          console.error(`[hub] o adaptador ${adapter.name} falhou nesta leitura:`, err instanceof Error ? err.message : err);
        }
        nextCounts[adapter.name] = (nextCounts[adapter.name] ?? 0) + found.length;
        real.push(...found);
      }
      if (options.profile) real = options.profile.identify(real);
      options.original?.observe(real, now);
      real.sort((a, b) => b.activeAt - a.activeAt);
      // Réplicas breves não expulsam o agente que recebe a resposta ou uma aprovação.
      const primary = real.filter(a => !a.parentId).slice(0, options.maxAgents);
      const parents = new Set(primary.map(a => a.id));
      real = [...primary, ...real.filter(a => a.parentId && parents.has(a.parentId)).slice(0, options.maxAgents - primary.length)];
      let cast: SourceAgent[] = [];
      if (options.demo && (options.demoMode === 'always' || (options.demoMode === 'auto' && real.length === 0))) {
        cast = options.demo.poll(now, append);
        nextCounts[options.demo.name] = cast.length;
      }
      counts = nextCounts;
      castOn = cast.length > 0;
      usage.clear();
      for (const a of real) if (a.usage) usage.set(a.id, { ...a.usage });
      const listed = [...real, ...cast];
      agents = listed.map((agent) => snapshot(agent, now));
      // Dois agentes com o mesmo nome: o projeto entra no nome para dar para distinguir.
      const seen = new Map<string, number>();
      for (const a of agents) seen.set(a.name, (seen.get(a.name) ?? 0) + 1);
      for (const a of agents) {
        if ((seen.get(a.name) ?? 0) > 1 && a.projectName && !a.name.includes(a.projectName)) a.name = clip(`${a.name} · ${a.projectName}`, 60);
      }
      // Ainda iguais (mesmo projeto): numera, sempre na mesma ordem, para o número não pular de um para outro.
      const twins = new Map<string, typeof agents>();
      for (const a of agents) twins.set(a.name, [...(twins.get(a.name) ?? []), a]);
      for (const group of twins.values()) {
        if (group.length < 2) continue;
        [...group].sort((x, y) => (x.id < y.id ? -1 : 1)).forEach((a, i) => {
          if (i > 0) a.name = `${clip(a.name, 56)} (${i + 1})`;
        });
      }
      const ids = new Set(agents.map((a) => a.id));
      for (const id of known.keys()) if (!ids.has(id)) known.delete(id);
      for (const [id, log] of logs) if (!ids.has(id) && now - log.seenAt > FORGET_AFTER_MS) logs.delete(id);
      const nextSignature = JSON.stringify(agents);
      if (nextSignature !== signature) {
        signature = nextSignature;
        version += 1;
      }
    },

    usage: id => usage.get(id),
    list: () => ({ agents, version }),

    get: (id) => agents.find((a) => a.id === id),

    timeline(id, after, limit) {
      const log = logs.get(id);
      if (!log) return null;
      const first = log.events[0]?.seq ?? log.lastSeq + 1;
      // A tela pede a partir de um ponto que a central não tem mais (reinício ou eventos antigos descartados).
      const reset = after > log.lastSeq || (after > 0 && after < first - 1);
      const from = reset ? 0 : after;
      const start = Math.max(0, from - first + 1);
      const events = log.events.slice(start, start + limit);
      const last = events[events.length - 1];
      const next = last ? last.seq : reset ? log.lastSeq : after;
      return { events, next, more: next < log.lastSeq, ...(reset ? { reset: true } : {}) };
    },

    // Um comando pode chegar entre duas leituras dos adaptadores.
    append(id, event) {
      append(id, event);
      const agent = agents.find((a) => a.id === id);
      if (agent) {
        agent.lastSeq = logOf(id).lastSeq;
        signature = JSON.stringify(agents);
        version += 1;
      }
    },

    adapters() {
      const names = options.adapters.filter((a) => a.available()).map((a) => a.name);
      if (options.demo && castOn) names.push(options.demo.name);
      return names;
    },

    counts: () => counts,
  };
}
