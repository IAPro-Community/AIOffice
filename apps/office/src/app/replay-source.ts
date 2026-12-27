/**
 * Fonte de agentes com modo replay (D11), equivalente ao `pushReplay` da 2.4.7.
 * Enquanto o replay está ativo, toda a tela (contadores, lista de salas, lista de agentes
 * e fila de atenção) lê o quadro reproduzido. Ao voltar ao vivo, restaura a lista real sem sobras.
 */
import type { ActivityKind, AgentSnapshot } from '@aioffice3/protocol';
import { providerName } from '../agents/words.ts';
import type { AgentsSource } from './contracts.ts';
import type { ReplayFrame } from './history-model.ts';

const ACTIVITY_WORDS: Record<ActivityKind, string> = {
  think: 'Pensando',
  message: 'Escrevendo resposta',
  read: 'Lendo arquivos',
  edit: 'Editando código',
  search: 'Pesquisando no projeto',
  shell: 'Rodando comando no terminal',
  delegate: 'Coordenando subagente',
  tool: 'Usando ferramenta',
  wait: 'Esperando resposta',
};

export const isReplayAgentId = (id: string): boolean => id.startsWith('replay:');

/** Converte um quadro gravado do replay em snapshots somente leitura para as listas do topo. */
export function replayFrameToSnapshots(frame: ReplayFrame): AgentSnapshot[] {
  if (frame.end) return [];
  return frame.agents
    .filter((a) => a.status !== 'offline')
    .map((a): AgentSnapshot => {
      const prov = providerName(a.provider);
      const name = a.projectName ? `${prov} · ${a.projectName}` : prov;
      const activity = a.activityKind ? ACTIVITY_WORDS[a.activityKind] : undefined;
      return {
        id: `replay:${a.id}`,
        key: { provider: a.provider, account: '', agent: a.id, session: a.id },
        name,
        provider: a.provider,
        ...(a.projectId ? { projectId: a.projectId } : {}),
        ...(a.projectName ? { projectName: a.projectName } : {}),
        status: a.status,
        statusSince: a.statusSince,
        ...(activity ? { activity } : {}),
        ...(a.status === 'waiting_user' ? { waitingFor: 'Esperando sua resposta neste instante do replay.' } : {}),
        capabilities: ['observe'],
        appearanceSeed: a.appearanceSeed,
        ...(a.parentId ? { parentId: `replay:${a.parentId}` } : {}),
        ...(a.activityKind ? { activityKind: a.activityKind } : {}),
        lastSeq: 0,
      };
    });
}

export interface ReplayAgentsSource extends AgentsSource {
  pushReplay(frame: ReplayFrame): void;
  stopReplay(): void;
  isReplaying(): boolean;
  replayAt(): number | null;
  liveList(): AgentSnapshot[];
  liveStale(): boolean;
}

export function createReplayAgentsSource(live: AgentsSource): ReplayAgentsSource {
  let replaying = false;
  let replaySnapshots: AgentSnapshot[] = [];
  let currentAt: number | null = null;
  const listeners = new Set<() => void>();
  const emit = (): void => {
    for (const fn of listeners) fn();
  };

  live.subscribe(() => {
    // Durante o replay, os quadros reproduzidos comandam a tela; o estado ao vivo fica guardado para a volta.
    if (!replaying) emit();
  });

  return {
    link: live.link,
    list: () => (replaying ? replaySnapshots : live.list()),
    stale: () => (replaying ? false : live.stale()),
    liveList: () => live.list(),
    liveStale: () => live.stale(),
    isReplaying: () => replaying,
    replayAt: () => currentAt,
    pushReplay(frame) {
      replaying = true;
      currentAt = frame.at;
      replaySnapshots = replayFrameToSnapshots(frame);
      emit();
    },
    stopReplay() {
      if (!replaying) return;
      replaying = false;
      currentAt = null;
      replaySnapshots = [];
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    timeline(agentId, after, limit) {
      if (replaying || isReplayAgentId(agentId)) {
        return Promise.resolve({ agentId, events: [], next: after, total: 0, more: false });
      }
      return live.timeline(agentId, after, limit);
    },
    send(command) {
      if (replaying || isReplayAgentId(command.agentId)) {
        return Promise.resolve({
          commandId: command.id,
          state: 'rejected',
          at: Date.now(),
          reason: 'O escritório está em modo replay (somente leitura). Volte ao vivo para enviar instruções.',
          history: [{ state: 'rejected', at: Date.now() }],
        });
      }
      return live.send(command);
    },
    receipt: (id) => live.receipt(id),
    live(agentId, after) {
      if (replaying || isReplayAgentId(agentId) || !live.live) return Promise.resolve(undefined);
      return live.live(agentId, after);
    },
    queue() {
      if (replaying || !live.queue) return Promise.resolve([]);
      return live.queue();
    },
    queueAct(id, action) {
      if (replaying || !live.queueAct) {
        return Promise.resolve({
          commandId: id,
          state: 'rejected',
          at: Date.now(),
          reason: 'O escritório está em modo replay (somente leitura).',
          history: [{ state: 'rejected', at: Date.now() }],
        });
      }
      return live.queueAct(id, action);
    },
  };
}
