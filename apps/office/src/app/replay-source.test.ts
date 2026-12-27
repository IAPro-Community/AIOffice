import { describe, expect, it, vi } from 'vitest';
import type { AgentSnapshot } from '@aioffice3/protocol';
import type { AgentsSource } from './contracts.ts';
import type { ReplayFrame } from './history-model.ts';
import { createReplayAgentsSource, replayFrameToSnapshots } from './replay-source.ts';

function liveAgent(overrides: Partial<AgentSnapshot> = {}): AgentSnapshot {
  return {
    id: 'live-1',
    key: { provider: 'claude-code', account: 'default', agent: 'a1', session: 's1' },
    name: 'Claude ao vivo',
    provider: 'claude-code',
    projectId: 'proj-live',
    projectName: 'Projeto Agora',
    status: 'working',
    statusSince: 1_700_000_000_000,
    capabilities: ['observe', 'send_when_idle'],
    appearanceSeed: 42,
    lastSeq: 5,
    ...overrides,
  };
}

function fakeLiveSource(initial: AgentSnapshot[]): {
  source: AgentsSource;
  setAgents: (next: AgentSnapshot[]) => void;
  setStale: (v: boolean) => void;
  timelineSpy: ReturnType<typeof vi.fn>;
} {
  let list = initial;
  let stale = false;
  const listeners = new Set<() => void>();
  const timelineSpy = vi.fn(async (agentId: string) => ({ agentId, events: [], next: 0, total: 0, more: false }));
  const source: AgentsSource = {
    link: 'hub',
    list: () => list,
    stale: () => stale,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    timeline: timelineSpy,
    send: vi.fn(),
    receipt: vi.fn(),
    live: vi.fn(async () => ({})),
    queue: vi.fn(async () => [{ id: 'q1', agentId: 'live-1', text: 'oi', at: 1, canResume: true }]),
  };
  return {
    source,
    timelineSpy,
    setAgents(next) {
      list = next;
      listeners.forEach((fn) => fn());
    },
    setStale(v) {
      stale = v;
      listeners.forEach((fn) => fn());
    },
  };
}

describe('replay-source (D11)', () => {
  it('converte quadro de replay em snapshots somente leitura e ignora offline ou frame.end', () => {
    const frame: ReplayFrame = {
      seq: 3,
      at: 1_700_000_060_000,
      boot: false,
      end: false,
      agents: [
        {
          id: 'p1',
          status: 'waiting_user',
          statusSince: 1_700_000_010_000,
          appearanceSeed: 10,
          provider: 'claude-code',
          projectId: 'proj-a',
          projectName: 'Alpha',
          activityKind: 'wait',
        },
        {
          id: 'sub1',
          status: 'working',
          statusSince: 1_700_000_020_000,
          appearanceSeed: 11,
          provider: 'codex',
          parentId: 'p1',
          projectId: 'proj-a',
          projectName: 'Alpha',
          activityKind: 'edit',
        },
        {
          id: 'off1',
          status: 'offline',
          statusSince: 1_700_000_000_000,
          appearanceSeed: 12,
          provider: 'omp',
        },
      ],
    };

    const snaps = replayFrameToSnapshots(frame);
    expect(snaps).toHaveLength(2);
    expect(snaps[0]).toMatchObject({
      id: 'replay:p1',
      name: 'Claude Code · Alpha',
      status: 'waiting_user',
      capabilities: ['observe'],
      key: { provider: 'claude-code', account: '', agent: 'p1', session: 'p1' },
    });
    expect(snaps[0].delivery).toBeUndefined();
    expect(snaps[0].waitingFor).toContain('replay');
    expect(snaps[1].parentId).toBe('replay:p1');
    expect(snaps[1].activity).toBe('Editando código');

    expect(replayFrameToSnapshots({ ...frame, end: true })).toEqual([]);
  });

  it('troca a lista para o quadro reproduzido, segura atualizações ao vivo e volta ao agora sem sobras', async () => {
    const fake = fakeLiveSource([liveAgent()]);
    const replay = createReplayAgentsSource(fake.source);
    const seen: string[][] = [];
    replay.subscribe(() => seen.push(replay.list().map((a) => a.id)));

    expect(replay.isReplaying()).toBe(false);
    expect(replay.list().map((a) => a.id)).toEqual(['live-1']);

    const frame: ReplayFrame = {
      seq: 1,
      at: 1_700_000_500_000,
      boot: false,
      end: false,
      agents: [
        {
          id: 'old-1',
          status: 'shell',
          statusSince: 1_700_000_100_000,
          appearanceSeed: 99,
          provider: 'codex',
          projectId: 'proj-old',
          projectName: 'Antigo',
          activityKind: 'shell',
        },
      ],
    };

    replay.pushReplay(frame);
    expect(replay.isReplaying()).toBe(true);
    expect(replay.replayAt()).toBe(1_700_000_500_000);
    expect(replay.list().map((a) => a.id)).toEqual(['replay:old-1']);
    expect(replay.liveList().map((a) => a.id)).toEqual(['live-1']);

    // Atualização ao vivo enquanto o replay roda não substitui o quadro reproduzido.
    const countBefore = seen.length;
    fake.setAgents([liveAgent({ id: 'live-2', name: 'Novo ao vivo' })]);
    expect(seen.length).toBe(countBefore);
    expect(replay.list().map((a) => a.id)).toEqual(['replay:old-1']);
    expect(replay.liveList().map((a) => a.id)).toEqual(['live-2']);

    // Chamadas de rede de conversa/fila são bloqueadas em modo replay.
    const tl = await replay.timeline('replay:old-1', 0);
    expect(tl.events).toEqual([]);
    expect(fake.timelineSpy).not.toHaveBeenCalled();
    expect(await replay.queue?.()).toEqual([]);

    const receipt = await replay.send({ id: 'c1', type: 'instruction.send', agentId: 'replay:old-1', text: 'teste' });
    expect(receipt.state).toBe('rejected');

    // Voltar ao vivo devolve exatamente a lista real mais recente, sem sobras do replay.
    replay.stopReplay();
    expect(replay.isReplaying()).toBe(false);
    expect(replay.replayAt()).toBeNull();
    expect(replay.list().map((a) => a.id)).toEqual(['live-2']);
    expect(seen.at(-1)).toEqual(['live-2']);
  });
});
