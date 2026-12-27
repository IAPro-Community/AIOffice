import { describe, expect, it } from 'vitest';
import type { AgentSnapshot } from '@aioffice3/protocol';
import { availableAccounts, availableProviders, groupAndFilterAgents, moveBeforeInOrder, moveInOrder, normalizeText } from './list-model.ts';

function sampleAgent(partial: Partial<AgentSnapshot> & Pick<AgentSnapshot, 'id' | 'name'>): AgentSnapshot {
  const provider = partial.provider ?? 'claude-code';
  return {
    key: { provider, account: 'default', agent: partial.id, session: partial.id },
    provider,
    status: 'idle',
    statusSince: 1000,
    capabilities: ['observe'],
    appearanceSeed: 1,
    lastSeq: 0,
    ...partial,
  };
}

describe('list-model', () => {
  const agents: AgentSnapshot[] = [
    sampleAgent({ id: 'a1', name: 'Natália', provider: 'claude-code', status: 'waiting_user', projectId: 'p-site', projectName: 'Site', waitingFor: 'Aprovar deploy' }),
    sampleAgent({ id: 'a2', name: 'Marcelo', provider: 'codex', status: 'working', projectId: 'p-site', projectName: 'Site', activity: 'Rodando revisão de testes' }),
    sampleAgent({ id: 'a3', name: 'Rebeca', provider: 'claude-code', status: 'done', projectId: 'p-app', projectName: 'Aplicativo', activity: 'Build pronta' }),
  ];

  it('normaliza acentos na busca e encontra por nome, projeto, ferramenta ou atividade', () => {
    expect(normalizeText('Natália Revisão')).toBe('natalia revisao');
    const byName = groupAndFilterAgents(agents, { query: 'natalia', provider: 'all', status: 'all' });
    expect(byName).toHaveLength(1);
    expect(byName[0].agents.map((a) => a.id)).toEqual(['a1']);

    const byActivity = groupAndFilterAgents(agents, { query: 'revisao codex', provider: 'all', status: 'all' });
    expect(byActivity).toHaveLength(1);
    expect(byActivity[0].agents.map((a) => a.id)).toEqual(['a2']);
  });

  it('filtra por provedor e grupo de estado', () => {
    expect(availableProviders(agents)).toEqual(['claude-code', 'codex']);
    const attention = groupAndFilterAgents(agents, { query: '', provider: 'all', status: 'attention' });
    expect(attention.flatMap((g) => g.agents.map((a) => a.id))).toEqual(['a1']);

    const codexOnly = groupAndFilterAgents(agents, { query: '', provider: 'codex', status: 'active' });
    expect(codexOnly.flatMap((g) => g.agents.map((a) => a.id))).toEqual(['a2']);
  });

  it('respeita e move a ordem personalizada das salas e agentes', () => {
    const ordered = groupAndFilterAgents(agents, { query: '', provider: 'all', status: 'all' }, {
      roomOrder: ['p-app', 'p-site'],
      agentOrder: { 'p-site': ['a2', 'a1'] },
    });
    expect(ordered.map((g) => g.key)).toEqual(['p-app', 'p-site']);
    expect(ordered[1].agents.map((a) => a.id)).toEqual(['a2', 'a1']);

    expect(moveInOrder(['p-app', 'p-site'], 'p-site', -1, ['p-app', 'p-site'])).toEqual(['p-site', 'p-app']);
    expect(moveBeforeInOrder(['a', 'b', 'c'], 'c', 'a', ['a', 'b', 'c'])).toEqual(['c', 'a', 'b']);
  });

  it('calcula a distribuição de estados por projeto para a barra de andamento', () => {
    const rich: AgentSnapshot[] = [
      sampleAgent({ id: 'r1', name: 'A', status: 'waiting_user', projectId: 'p', projectName: 'Core' }),
      sampleAgent({ id: 'r2', name: 'B', status: 'working', projectId: 'p', projectName: 'Core' }),
      sampleAgent({ id: 'r3', name: 'C', status: 'shell', projectId: 'p', projectName: 'Core' }),
      sampleAgent({ id: 'r4', name: 'D', status: 'done', projectId: 'p', projectName: 'Core' }),
      sampleAgent({ id: 'r5', name: 'E', status: 'idle', projectId: 'p', projectName: 'Core' }),
    ];
    const [group] = groupAndFilterAgents(rich, { query: '', provider: 'all', status: 'all' });
    expect(group).toMatchObject({ attention: 1, working: 1, shells: 1, done: 1, idle: 1 });
  });

  it('filtra por conta e aninha subagentes logo abaixo do agente pai', () => {
    const withSub: AgentSnapshot[] = [
      sampleAgent({ id: 'p1', name: 'Pai', status: 'idle', projectId: 'proj', projectName: 'Core', key: { provider: 'claude-code', account: 'pessoal', agent: 'p1', session: 'p1' } }),
      sampleAgent({ id: 'other', name: 'Outro', status: 'working', projectId: 'proj', projectName: 'Core', key: { provider: 'claude-code', account: 'trabalho', agent: 'other', session: 'other' } }),
      { ...sampleAgent({ id: 's1', name: 'Filho', status: 'working', projectId: 'proj', projectName: 'Core', key: { provider: 'claude-code', account: 'pessoal', agent: 's1', session: 's1' } }), parentId: 'p1' } as AgentSnapshot,
    ];

    expect(availableAccounts(withSub)).toEqual(['pessoal', 'trabalho']);
    const grouped = groupAndFilterAgents(withSub, { query: '', provider: 'all', account: 'all', status: 'all' });
    expect(grouped[0].subagents).toBe(1);
    expect(grouped[0].agents.map((a) => a.id)).toEqual(['other', 'p1', 's1']);

    const onlyPessoal = groupAndFilterAgents(withSub, { query: '', provider: 'all', account: 'pessoal', status: 'all' });
    expect(onlyPessoal[0].agents.map((a) => a.id)).toEqual(['p1', 's1']);
  });
});
