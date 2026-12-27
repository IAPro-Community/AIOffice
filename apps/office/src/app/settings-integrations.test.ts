import { describe, expect, it } from 'vitest';
import type { AgentSnapshot, QuotaAccount } from '@aioffice3/protocol';
import { buildIntegrationsModel } from './settings-integrations.ts';

const NOW = 1_700_000_000_000;

function agent(overrides: Partial<AgentSnapshot>): AgentSnapshot {
  return {
    id: 'a1',
    key: { provider: 'claude-code', account: 'default', agent: 'a1', session: 's1' },
    name: 'Claude',
    provider: 'claude-code',
    status: 'working',
    statusSince: NOW - 10_000,
    capabilities: ['observe', 'send_when_idle', 'decide'],
    delivery: { via: 'copy', access: ['talk', 'edit', 'run'] },
    appearanceSeed: 1,
    lastSeq: 1,
    ...overrides,
  };
}

describe('settings-integrations (D07)', () => {
  it('monta o quadro completo das 4 fontes integradas, clientes MCP e fontes inativas usando capabilities reais', () => {
    const quotas: QuotaAccount[] = [
      {
        id: 'claude:1',
        provider: 'claude-code',
        label: 'Claude',
        state: 'ok',
        readAt: NOW - 60_000,
        windows: [{ kind: 'session', usedPercent: 30, resetsAt: NOW + 3_600_000 }],
      },
      {
        id: 'codex:1',
        provider: 'codex',
        label: 'Codex',
        state: 'stale',
        readAt: NOW - 90 * 60_000,
        windows: [{ kind: 'session', usedPercent: 40, resetsAt: NOW + 3_600_000 }],
      },
      {
        id: 'opencode:1',
        provider: 'opencode',
        label: 'OpenCode',
        state: 'ok',
        readAt: NOW - 30_000,
        windows: [],
        activity: { sessions: 12, input: 1000, output: 500, lastAt: NOW - 30_000 },
      },
    ];

    const model = buildIntegrationsModel({
      link: 'hub',
      stale: false,
      replaying: false,
      agents: [
        agent({
          id: 'c1',
          provider: 'claude-code',
          approval: { requestId: 'r1', actionHash: 'h1', kind: 'command', text: 'npm test', at: NOW - 5_000 },
        }),
        agent({ id: 'c2', provider: 'claude-code', parentId: 'c1', capabilities: ['observe'], delivery: undefined }),
        agent({ id: 'o1', provider: 'omp', capabilities: ['observe'], delivery: undefined }),
      ],
      quotas,
      quotasNow: NOW,
      features: { terminal: true, phone: false },
    });

    expect(model.connection.tone).toBe('ok');
    expect(model.providers.map((p) => p.provider)).toEqual(['claude-code', 'codex', 'omp', 'antigravity']);

    const claude = model.providers[0];
    expect(claude.statusLabel).toBe('Ativa agora');
    expect(claude.sessionsLabel).toContain('2 sessões ativas');
    expect(claude.sessionsLabel).toContain('1 subagente');
    expect(claude.capabilities.messages).toContain('1 agente apto');
    expect(claude.capabilities.messages).toContain('por cópia');
    expect(claude.capabilities.terminal).toContain('Terminal local disponível');
    expect(claude.capabilities.approvals).toContain('1 pedido pendente');
    expect(claude.capabilities.usage).toContain('1 conta com leitura recente');

    const codex = model.providers[1];
    expect(codex.statusLabel).toContain('Pronta');
    expect(codex.capabilities.approvals).toContain('Somente leitura');
    expect(codex.capabilities.usage).toContain('leitura antiga');

    const omp = model.providers[2];
    expect(omp.capabilities.messages).toContain('Somente observação');
    expect(omp.capabilities.approvals).toBe('Não disponível');

    // A 3.x não tem a ponte MCP da 2.x: o quadro não pode prometer o que a central não faz.
    expect(Object.values(model.mcp.capabilities).every((text) => text === 'Não disponível nesta versão')).toBe(true);
    expect(model.mcp.summary).toContain('ainda não tem essa ponte');
    expect(model.inactive.map((i) => i.name)).toEqual(['OpenCode', 'Devin']);
    expect(model.inactive[0].note).toContain('Leitura de uso/cotas ativa');
  });

  it('separa replay e modo demonstração do estado real das fontes', () => {
    const replayModel = buildIntegrationsModel({
      link: 'hub',
      stale: false,
      replaying: true,
      agents: [],
      quotas: [],
      quotasNow: NOW,
      features: { terminal: false, phone: false },
    });
    expect(replayModel.connection.label).toContain('replay aberto');
    expect(replayModel.providers[0].capabilities.terminal).toContain('Desligado nos recursos');

    const demoModel = buildIntegrationsModel({
      link: 'local',
      stale: false,
      replaying: false,
      agents: [agent({ id: 'demo-1', demo: true })],
      quotas: [],
      quotasNow: NOW,
      features: null,
    });
    expect(demoModel.connection.label).toBe('Demonstração local');
    expect(demoModel.providers[0].statusLabel).toBe('Modo demonstração');
  });
});
