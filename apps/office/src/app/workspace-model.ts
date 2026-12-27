import type { AgentSnapshot, AgentStatus } from '@aioffice3/protocol';
import { STATUS_ORDER, STATUS_WORDS, parentIdOf, providerName } from '../agents/words.ts';

export interface TopCounters {
  rooms: number;
  agents: number;
  working: number;
  shells: number;
  attention: number;
  subagents: number;
}

export interface ProjectSummary {
  key: string;
  name: string;
  total: number;
  working: number;
  attention: number;
  shells: number;
  subagents: number;
  done: number;
  idle: number;
  providers: string[];
  latestAt: number;
  highlight: string;
  agents: AgentSnapshot[];
}

export type AttentionKind = 'approval' | 'waiting' | 'long_shell';

export interface AttentionItem {
  agentId: string;
  name: string;
  project: string;
  provider: string;
  kind: AttentionKind;
  summary: string;
  since: number;
}

export type ActivityCategory = 'attention' | 'work' | 'done' | 'status';

export interface ActivityEntry {
  id: string;
  at: number;
  agentId: string;
  agentName: string;
  project: string;
  provider: string;
  status: AgentStatus;
  category: ActivityCategory;
  text: string;
}

export interface NotifyCandidate {
  key: string;
  agentId: string;
  title: string;
  body: string;
}

export const LONG_SHELL_MS = 3 * 60_000;
export const MAX_ACTIVITY_ENTRIES = 120;

const ATTENTION_PRIORITY: Record<AttentionKind, number> = {
  approval: 0,
  waiting: 1,
  long_shell: 2,
};

export function computeTopCounters(agents: readonly AgentSnapshot[]): TopCounters {
  const online = agents.filter((a) => a.status !== 'offline');
  const projects = new Set<string>();
  let working = 0;
  let shells = 0;
  let attention = 0;
  let subagents = 0;
  for (const agent of online) {
    if (agent.projectId || agent.projectName) projects.add(agent.projectId || agent.projectName || '');
    if (agent.status === 'working') working += 1;
    if (agent.status === 'shell') shells += 1;
    if (agent.status === 'waiting_user' || !!agent.approval) attention += 1;
    if (parentIdOf(agent)) subagents += 1;
  }
  return { rooms: projects.size, agents: online.length, working, shells, attention, subagents };
}

export function buildProjectSummaries(agents: readonly AgentSnapshot[]): ProjectSummary[] {
  const online = agents.filter((a) => a.status !== 'offline');
  const map = new Map<string, ProjectSummary>();
  for (const agent of online) {
    const key = agent.projectId || agent.projectName || 'Sem projeto';
    let item = map.get(key);
    if (!item) {
      item = {
        key,
        name: agent.projectName ?? 'Sem projeto',
        total: 0,
        working: 0,
        attention: 0,
        shells: 0,
        subagents: 0,
        done: 0,
        idle: 0,
        providers: [],
        latestAt: 0,
        highlight: '',
        agents: [],
      };
      map.set(key, item);
    }
    item.total += 1;
    item.agents.push(agent);
    if (agent.status === 'working') item.working += 1;
    if (agent.status === 'shell') item.shells += 1;
    if (agent.status === 'waiting_user' || !!agent.approval) item.attention += 1;
    if (agent.status === 'done') item.done += 1;
    if (agent.status === 'idle') item.idle += 1;
    if (parentIdOf(agent)) item.subagents += 1;
    const prov = providerName(agent.provider);
    if (!item.providers.includes(prov)) item.providers.push(prov);
    if (agent.statusSince > item.latestAt) item.latestAt = agent.statusSince;
  }

  const out = [...map.values()];
  for (const p of out) {
    p.agents.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, 'pt-BR'));
    p.providers.sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const lead = p.agents[0];
    if (lead) {
      p.highlight = lead.approval
        ? `${lead.name}: pede aprovação (${lead.approval.note || lead.approval.text})`
        : lead.status === 'waiting_user'
          ? `${lead.name}: ${lead.waitingFor || 'espera resposta sua'}`
          : lead.activity
            ? `${lead.name}: ${lead.activity}`
            : `${lead.name}: ${STATUS_WORDS[lead.status]}`;
    }
  }
  return out.sort(
    (a, b) => b.attention - a.attention || b.working - a.working || b.shells - a.shells || a.name.localeCompare(b.name, 'pt-BR'),
  );
}

export function buildAttentionQueue(agents: readonly AgentSnapshot[], now = Date.now()): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const agent of agents) {
    if (agent.status === 'offline') continue;
    const project = agent.projectName ?? 'Sem projeto';
    const provider = providerName(agent.provider);
    if (agent.approval) {
      items.push({
        agentId: agent.id,
        name: agent.name,
        project,
        provider,
        kind: 'approval',
        summary: agent.approval.note || agent.approval.text || 'Pede aprovação para continuar.',
        since: agent.approval.at || agent.statusSince,
      });
    } else if (agent.status === 'waiting_user') {
      items.push({
        agentId: agent.id,
        name: agent.name,
        project,
        provider,
        kind: 'waiting',
        summary: agent.waitingFor || 'Espera uma resposta sua.',
        since: agent.statusSince,
      });
    } else if (agent.status === 'shell' && now - agent.statusSince >= LONG_SHELL_MS) {
      items.push({
        agentId: agent.id,
        name: agent.name,
        project,
        provider,
        kind: 'long_shell',
        summary: agent.activity || 'Comando demorando no terminal.',
        since: agent.statusSince,
      });
    }
  }
  return items.sort(
    (a, b) => ATTENTION_PRIORITY[a.kind] - ATTENTION_PRIORITY[b.kind] || a.since - b.since || a.name.localeCompare(b.name),
  );
}

export interface AgentSignature {
  status: AgentStatus;
  activity: string;
  waitingFor: string;
  approvalId: string;
}

export const signatureOf = (agent: AgentSnapshot): AgentSignature => ({
  status: agent.status,
  activity: (agent.activity ?? '').trim(),
  waitingFor: (agent.waitingFor ?? '').trim(),
  approvalId: agent.approval?.requestId ?? '',
});

function categoryOf(agent: AgentSnapshot): ActivityCategory {
  if (agent.approval || agent.status === 'waiting_user') return 'attention';
  if (agent.status === 'done') return 'done';
  if (agent.status === 'working' || agent.status === 'shell') return 'work';
  return 'status';
}

function describeAgent(agent: AgentSnapshot, isNew: boolean): string {
  if (agent.approval) return `Pediu aprovação: ${agent.approval.note || agent.approval.text || 'ação pendente'}`;
  if (agent.status === 'waiting_user') return agent.waitingFor || 'Precisa da sua resposta.';
  if (agent.activity) return agent.activity;
  if (agent.status === 'done') return 'Concluiu a tarefa.';
  if (isNew) return `Entrou no escritório (${STATUS_WORDS[agent.status]}).`;
  return `Mudou para: ${STATUS_WORDS[agent.status]}.`;
}

export function diffActivityEvents(
  prev: ReadonlyMap<string, AgentSignature>,
  agents: readonly AgentSnapshot[],
  now: number,
  seqStart: number,
): { entries: ActivityEntry[]; nextMap: Map<string, AgentSignature>; nextSeq: number } {
  const nextMap = new Map<string, AgentSignature>();
  const entries: ActivityEntry[] = [];
  let seq = seqStart;
  const initial = prev.size === 0;

  for (const agent of agents) {
    const sig = signatureOf(agent);
    nextMap.set(agent.id, sig);
    const old = prev.get(agent.id);
    if (initial) {
      if (agent.status !== 'offline') {
        entries.push({
          id: `act-${++seq}`,
          at: agent.statusSince || now,
          agentId: agent.id,
          agentName: agent.name,
          project: agent.projectName ?? 'Sem projeto',
          provider: providerName(agent.provider),
          status: agent.status,
          category: categoryOf(agent),
          text: describeAgent(agent, true),
        });
      }
      continue;
    }
    const changed =
      !old ||
      old.status !== sig.status ||
      old.approvalId !== sig.approvalId ||
      (sig.activity && old.activity !== sig.activity) ||
      (sig.waitingFor && old.waitingFor !== sig.waitingFor);
    if (!changed) continue;
    entries.push({
      id: `act-${++seq}`,
      at: now,
      agentId: agent.id,
      agentName: agent.name,
      project: agent.projectName ?? 'Sem projeto',
      provider: providerName(agent.provider),
      status: agent.status,
      category: categoryOf(agent),
      text: describeAgent(agent, !old),
    });
  }

  // Ordem cronológica crescente para que o painel inverta colocando o mais recente no topo.
  if (initial) entries.sort((a, b) => a.at - b.at);
  return { entries, nextMap, nextSeq: seq };
}

export function detectNotifyEvents(
  prev: ReadonlyMap<string, AgentSignature>,
  agents: readonly AgentSnapshot[],
): NotifyCandidate[] {
  if (prev.size === 0) return [];
  const out: NotifyCandidate[] = [];
  for (const agent of agents) {
    const old = prev.get(agent.id);
    const sig = signatureOf(agent);
    if (sig.approvalId && old?.approvalId !== sig.approvalId) {
      out.push({
        key: `approval:${agent.id}:${sig.approvalId}`,
        agentId: agent.id,
        title: `${agent.name} pede aprovação`,
        body: agent.approval?.note || agent.approval?.text || 'Abra o AiOffice para aprovar ou recusar.',
      });
    } else if (sig.status === 'waiting_user' && old?.status !== 'waiting_user') {
      out.push({
        key: `wait:${agent.id}:${agent.statusSince}`,
        agentId: agent.id,
        title: `${agent.name} precisa de você`,
        body: agent.waitingFor || 'Espera sua resposta no escritório.',
      });
    } else if (sig.status === 'done' && (old?.status === 'working' || old?.status === 'shell')) {
      out.push({
        key: `done:${agent.id}:${agent.statusSince}`,
        agentId: agent.id,
        title: `${agent.name} concluiu`,
        body: agent.activity || (agent.projectName ? `Projeto ${agent.projectName}` : 'Tarefa finalizada.'),
      });
    }
  }
  return out;
}
