import type { AgentSnapshot } from '@aioffice3/protocol';
import { STATUS_ORDER, parentIdOf, providerName } from './words.ts';

export type StatusFilter = 'all' | 'attention' | 'active' | 'idle';

export interface ListFilters {
  query: string;
  provider: string;
  status: StatusFilter;
  account?: string;
}

export interface ProjectGroup {
  key: string;
  name: string;
  agents: AgentSnapshot[];
  working: number;
  shells: number;
  attention: number;
  done: number;
  idle: number;
  subagents: number;
}

/** Mesmas chaves da 2.4.7 para preservar a ordem escolhida ao migrar. */
export const ROOM_ORDER_KEY = 'habblaud.rooms.order';
export const AGENT_ORDER_KEY = 'habblaud.tabs.order';
const MAX_STORED_ROOMS = 100;
const MAX_STORED_AGENT_GROUPS = 50;

export const normalizeText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const needsAttention = (agent: AgentSnapshot): boolean =>
  agent.status === 'waiting_user' || !!agent.approval;

export const isActiveAgent = (agent: AgentSnapshot): boolean =>
  agent.status === 'working' || agent.status === 'shell';

export function matchesStatusFilter(agent: AgentSnapshot, filter: StatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'attention') return needsAttention(agent);
  if (filter === 'active') return isActiveAgent(agent);
  return !needsAttention(agent) && !isActiveAgent(agent);
}

export function matchesQuery(agent: AgentSnapshot, rawQuery: string, placeLabel?: string): boolean {
  const q = normalizeText(rawQuery);
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = normalizeText([
    agent.name,
    agent.projectName ?? '',
    agent.projectId ?? '',
    agent.provider,
    providerName(agent.provider),
    agent.key?.account ?? '',
    agent.activity ?? '',
    agent.waitingFor ?? '',
    placeLabel ?? '',
  ].join(' '));
  return tokens.every((token) => haystack.includes(token));
}

export function availableProviders(agents: readonly AgentSnapshot[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const agent of agents) {
    if (!seen.has(agent.provider)) {
      seen.add(agent.provider);
      out.push(agent.provider);
    }
  }
  return out.sort((a, b) => providerName(a).localeCompare(providerName(b)));
}

export function availableAccounts(agents: readonly AgentSnapshot[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const agent of agents) {
    const acc = (agent.key?.account ?? '').trim();
    if (acc && !seen.has(acc)) {
      seen.add(acc);
      out.push(acc);
    }
  }
  return out.sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function moveInOrder(order: readonly string[], key: string, delta: -1 | 1, fallbackKeys: readonly string[]): string[] {
  const base = [...order];
  for (const item of fallbackKeys) {
    if (!base.includes(item)) base.push(item);
  }
  const index = base.indexOf(key);
  if (index < 0) return base;
  const target = index + delta;
  if (target < 0 || target >= base.length) return base;
  const next = base.slice();
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function moveBeforeInOrder(
  order: readonly string[],
  draggedKey: string,
  targetKey: string,
  fallbackKeys: readonly string[],
): string[] {
  if (draggedKey === targetKey) return [...order];
  const base = [...order];
  for (const item of fallbackKeys) {
    if (!base.includes(item)) base.push(item);
  }
  const from = base.indexOf(draggedKey);
  const to = base.indexOf(targetKey);
  if (from < 0 || to < 0) return base;
  const next = base.slice();
  const [moved] = next.splice(from, 1);
  const insertAt = next.indexOf(targetKey);
  next.splice(insertAt < 0 ? next.length : insertAt, 0, moved);
  return next;
}

export function orderByList<T>(items: readonly T[], keyOf: (item: T) => string, saved: readonly string[]): T[] {
  if (!saved.length) return items.slice();
  const rank = new Map<string, number>();
  saved.forEach((id, i) => rank.set(id, i));
  return items
    .map((item, idx) => ({ item, idx, r: rank.get(keyOf(item)) }))
    .sort((a, b) => {
      if (a.r !== undefined && b.r !== undefined) return a.r - b.r;
      if (a.r !== undefined) return -1;
      if (b.r !== undefined) return 1;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

export function projectKeyOf(agent: AgentSnapshot): string {
  return agent.projectId || agent.projectName || 'Sem projeto';
}

export function groupAndFilterAgents(
  agents: readonly AgentSnapshot[],
  filters: ListFilters,
  options?: {
    placeLabelOf?: (agentId: string) => string | undefined;
    roomOrder?: readonly string[];
    agentOrder?: Readonly<Record<string, readonly string[]>>;
  },
): ProjectGroup[] {
  const accountFilter = filters.account ?? 'all';
  const filtered = agents.filter((agent) => {
    if (filters.provider !== 'all' && agent.provider !== filters.provider) return false;
    if (accountFilter !== 'all' && (agent.key?.account ?? '').trim() !== accountFilter) return false;
    if (!matchesStatusFilter(agent, filters.status)) return false;
    return matchesQuery(agent, filters.query, options?.placeLabelOf?.(agent.id));
  });

  const sorted = [...filtered].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name),
  );

  const byProject = new Map<string, ProjectGroup>();
  for (const agent of sorted) {
    const key = projectKeyOf(agent);
    let group = byProject.get(key);
    if (!group) {
      group = { key, name: agent.projectName ?? 'Sem projeto', agents: [], working: 0, shells: 0, attention: 0, done: 0, idle: 0, subagents: 0 };
      byProject.set(key, group);
    }
    group.agents.push(agent);
    if (needsAttention(agent)) group.attention += 1;
    else if (agent.status === 'shell') group.shells += 1;
    else if (agent.status === 'working') group.working += 1;
    else if (agent.status === 'done') group.done += 1;
    else if (agent.status === 'idle') group.idle += 1;
    if (parentIdOf(agent)) group.subagents += 1;
  }

  const groups = orderByList([...byProject.values()], (g) => g.key, options?.roomOrder ?? []);
  const perProject = options?.agentOrder ?? {};
  for (const group of groups) {
    const saved = perProject[group.key];
    const base = saved?.length ? orderByList(group.agents, (a) => a.id, saved) : group.agents;
    // Aninha subagentes logo abaixo do agente pai quando ambos estão no mesmo projeto.
    const idsInGroup = new Set(base.map((a) => a.id));
    const childrenByParent = new Map<string, AgentSnapshot[]>();
    const roots: AgentSnapshot[] = [];
    for (const agent of base) {
      const pid = parentIdOf(agent);
      if (pid && pid !== agent.id && idsInGroup.has(pid)) {
        const list = childrenByParent.get(pid) ?? [];
        list.push(agent);
        childrenByParent.set(pid, list);
      } else {
        roots.push(agent);
      }
    }
    const nested: AgentSnapshot[] = [];
    const seen = new Set<string>();
    const pushWithChildren = (item: AgentSnapshot): void => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      nested.push(item);
      for (const child of childrenByParent.get(item.id) ?? []) pushWithChildren(child);
    };
    for (const root of roots) pushWithChildren(root);
    for (const item of base) pushWithChildren(item);
    group.agents = nested;
  }
  return groups;
}

export function loadRoomOrder(storage: Pick<Storage, 'getItem'> | null): string[] {
  if (!storage) return [];
  try {
    const raw = JSON.parse(storage.getItem(ROOM_ORDER_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').slice(0, MAX_STORED_ROOMS) : [];
  } catch {
    return [];
  }
}

export function saveRoomOrder(storage: Pick<Storage, 'setItem'> | null, order: readonly string[]): void {
  if (!storage) return;
  try {
    storage.setItem(ROOM_ORDER_KEY, JSON.stringify(order.slice(0, MAX_STORED_ROOMS)));
  } catch {
    // Navegador sem espaço ou modo privado.
  }
}

export function loadAgentOrder(storage: Pick<Storage, 'getItem'> | null): Record<string, string[]> {
  if (!storage) return {};
  try {
    const raw = JSON.parse(storage.getItem(AGENT_ORDER_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_STORED_AGENT_GROUPS)) {
      if (Array.isArray(v)) out[k] = v.filter((item): item is string => typeof item === 'string');
    }
    return out;
  } catch {
    return {};
  }
}

export function saveAgentOrder(storage: Pick<Storage, 'setItem'> | null, map: Readonly<Record<string, readonly string[]>>): void {
  if (!storage) return;
  try {
    const entries = Object.entries(map).slice(0, MAX_STORED_AGENT_GROUPS);
    storage.setItem(AGENT_ORDER_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Navegador sem espaço ou modo privado.
  }
}
