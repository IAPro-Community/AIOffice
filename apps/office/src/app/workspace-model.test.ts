import { describe, expect, it } from 'vitest';
import type { AgentSnapshot } from '@aioffice3/protocol';
import {
  LONG_SHELL_MS,
  buildAttentionQueue,
  computeTopCounters,
  detectNotifyEvents,
  diffActivityEvents,
  signatureOf,
} from './workspace-model.ts';

function makeAgent(partial: Partial<AgentSnapshot> & Pick<AgentSnapshot, 'id' | 'name'>): AgentSnapshot {
  const provider = partial.provider ?? 'claude-code';
  return {
    key: { provider, account: 'default', agent: partial.id, session: partial.id },
    provider,
    status: 'idle',
    statusSince: 1_000,
    capabilities: ['observe'],
    appearanceSeed: 1,
    lastSeq: 0,
    ...partial,
  };
}

describe('workspace-model', () => {
  it('calcula contadores da barra superior e fila de atenção por prioridade', () => {
    const now = 500_000;
    const agents: AgentSnapshot[] = [
      makeAgent({ id: 'a1', name: 'Bia', status: 'shell', statusSince: now - LONG_SHELL_MS - 10_000, projectId: 'p1', projectName: 'API', activity: 'npm test' }),
      makeAgent({ id: 'a2', name: 'Caio', status: 'waiting_user', statusSince: now - 5_000, projectId: 'p2', projectName: 'Web', waitingFor: 'Escolher banco' }),
      makeAgent({
        id: 'a3', name: 'Duda', status: 'working', statusSince: now - 1_000, projectId: 'p2', projectName: 'Web',
        approval: { requestId: 'r1', kind: 'command', text: 'npm run migrate', note: 'Rodar migração', actionHash: 'h1', at: now - 1_000, expiresAt: now + 60_000 },
      }),
      makeAgent({ id: 'a4', name: 'Off', status: 'offline', projectId: 'p3', projectName: 'Outro' }),
    ];

    expect(computeTopCounters(agents)).toEqual({ rooms: 2, agents: 3, working: 1, shells: 1, attention: 2 });

    const queue = buildAttentionQueue(agents, now);
    expect(queue.map((i) => `${i.agentId}:${i.kind}`)).toEqual(['a3:approval', 'a2:waiting', 'a1:long_shell']);
  });

  it('gera eventos de atividade e notificações apenas em transições reais', () => {
    const first = [
      makeAgent({ id: 'a2', name: 'Ciro', status: 'idle', statusSince: 15_000 }),
      makeAgent({ id: 'a1', name: 'Lara', status: 'working', statusSince: 10_000, activity: 'Editando CSS' }),
    ];
    const r1 = diffActivityEvents(new Map(), first, 16_000, 0);
    expect(r1.entries.map((e) => e.agentId)).toEqual(['a1', 'a2']);
    expect(detectNotifyEvents(new Map(), first)).toEqual([]);

    const second = [
      makeAgent({ id: 'a2', name: 'Ciro', status: 'idle', statusSince: 15_000 }),
      makeAgent({ id: 'a1', name: 'Lara', status: 'done', statusSince: 20_000, activity: 'CSS pronto' }),
    ];
    const r2 = diffActivityEvents(r1.nextMap, second, 20_500, r1.nextSeq);
    expect(r2.entries).toHaveLength(1);
    expect(r2.entries[0].category).toBe('done');

    const prevMap = new Map([['a1', signatureOf(first[1])]]);
    const notes = detectNotifyEvents(prevMap, second);
    expect(notes).toHaveLength(1);
    expect(notes[0].title).toContain('Lara');
  });
});
