/** Lista de agentes, renovada a cada 2 s enquanto a aba está visível. */
import type { AgentSnapshot } from '@aioffice3/protocol';
import type { OfficeApi } from './api.ts';
import type { AgentsSource } from './contracts.ts';

const POLL_MS = 2000;

export function createAgentsSource(api: OfficeApi): AgentsSource {
  let agents: AgentSnapshot[] = [];
  let version = -1;
  let failures = 0;
  let stale = false;
  let busy = false;
  const listeners = new Set<() => void>();
  const emit = (): void => listeners.forEach((fn) => fn());

  async function refresh(): Promise<void> {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const res = await api.agents();
      const list = Array.isArray(res?.agents) ? res.agents : [];
      const changed = res.version !== version || stale;
      agents = list;
      version = res.version;
      failures = 0;
      stale = false;
      if (changed) emit();
    } catch {
      failures += 1;
      if (failures >= 2 && !stale) {
        stale = true;
        emit();
      }
    } finally {
      busy = false;
    }
  }

  void refresh();
  setInterval(() => void refresh(), POLL_MS);
  document.addEventListener('visibilitychange', () => void refresh());

  return {
    link: api.link,
    list: () => agents,
    stale: () => stale,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    timeline: (agentId, after, limit) => api.timeline(agentId, after, limit),
    send: (command) => api.sendCommand(command),
    receipt: (id) => api.receipt(id),
    live: (agentId, after) => api.live(agentId, after),
    queue: () => api.queue(),
    queueAct: (id, action) => api.queueAct(id, action),
  };
}
