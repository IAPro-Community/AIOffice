import { describe, expect, it, vi } from 'vitest';
import {
  createHubIntegrationsController,
  formatHubIntegrationBadge,
  parseHubIntegrationsResponse,
  type HubIntegration,
} from './settings-hub-integrations.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleItems: HubIntegration[] = [
  {
    id: 'claude-plugins',
    name: 'Plugins do Claude Code',
    provider: 'claude',
    state: 'missing',
    version: '1.2.0',
    accounts: ['default'],
    canInstall: true,
    canRemove: false,
  },
  {
    id: 'codex-hooks',
    name: 'Ganchos do Codex',
    provider: 'codex',
    state: 'installed',
    installedVersion: '1.0.0',
    version: '1.0.0',
    canInstall: false,
    canRemove: true,
  },
  {
    id: 'omp-bridge',
    name: 'Ponte do OMP',
    provider: 'omp',
    state: 'outdated',
    installedVersion: '0.9.0',
    version: '1.0.0',
    canInstall: true,
    canRemove: true,
  },
  {
    id: 'antigravity-hooks',
    name: 'Ganchos do Antigravity',
    provider: 'antigravity',
    state: 'unavailable',
    message: 'Antigravity não encontrado nesta máquina.',
    canInstall: false,
    canRemove: false,
  },
];

describe('bloco Integrações na aba Ferramentas (C16)', () => {
  it('valida a lista e formata estados conforme o contrato', () => {
    const parsed = parseHubIntegrationsResponse({ items: [...sampleItems, { id: 'desconhecida', name: 'X' }] });
    expect(parsed?.map((i) => i.id)).toEqual(['claude-plugins', 'codex-hooks', 'omp-bridge', 'antigravity-hooks']);
    expect(formatHubIntegrationBadge(sampleItems[0])).toEqual({ label: 'Não instalada · v1.2.0', tone: 'info' });
    expect(formatHubIntegrationBadge(sampleItems[1])).toEqual({ label: 'Instalada · v1.0.0', tone: 'ok' });
    expect(formatHubIntegrationBadge(sampleItems[2])).toEqual({ label: 'Desatualizada · v0.9.0 → v1.0.0', tone: 'warn' });
    expect(formatHubIntegrationBadge(sampleItems[3])).toEqual({ label: 'Ferramenta indisponível', tone: 'info' });
  });

  it('trata 404 como indisponível nesta central sem exibir erro', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: 'not found' }, 404));
    const ctrl = createHubIntegrationsController({ link: 'hub', fetchImpl: fetchMock, pollIntervalMs: 10, onChange: () => undefined });
    await ctrl.load();
    expect(ctrl.state()).toMatchObject({ unavailable: true, items: [], error: null });
    ctrl.dispose();
  });

  it('instala com POST {}, acompanha 202 em working até concluir e trata 409', async () => {
    let getCount = 0;
    const seenPosts: { url: string; body: string }[] = [];
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (input === '/api/integrations' && (!init?.method || init.method === 'GET')) {
        getCount += 1;
        if (getCount === 1) return jsonResponse({ items: sampleItems });
        return jsonResponse({
          items: sampleItems.map((i) =>
            i.id === 'claude-plugins'
              ? { ...i, state: 'installed', installedVersion: '1.2.0', canInstall: false, canRemove: true }
              : i,
          ),
        });
      }
      if (init?.method === 'POST') {
        seenPosts.push({ url: input, body: String(init.body) });
        if (input === '/api/integrations/claude-plugins/install') {
          return jsonResponse({ ...sampleItems[0], state: 'working', canInstall: false, canRemove: false }, 202);
        }
        if (input === '/api/integrations/codex-hooks/remove') {
          return jsonResponse({ message: 'Integração ocupada no momento.' }, 409);
        }
      }
      return jsonResponse({}, 404);
    });

    const ctrl = createHubIntegrationsController({ link: 'hub', fetchImpl: fetchMock, pollIntervalMs: 15, onChange: () => undefined });
    await ctrl.load();
    expect(ctrl.state().items).toHaveLength(4);
    // Nada é instalado ao carregar
    expect(seenPosts).toHaveLength(0);

    await ctrl.install('claude-plugins');
    expect(seenPosts[0]).toEqual({ url: '/api/integrations/claude-plugins/install', body: '{}' });
    expect(ctrl.state().items.find((i) => i.id === 'claude-plugins')?.state).toBe('working');

    await new Promise((r) => setTimeout(r, 45));
    expect(ctrl.state().items.find((i) => i.id === 'claude-plugins')).toMatchObject({
      state: 'installed',
      installedVersion: '1.2.0',
      canRemove: true,
    });

    await ctrl.remove('codex-hooks');
    expect(ctrl.state().itemErrors['codex-hooks']).toBe('Integração ocupada no momento.');
    ctrl.dispose();
  });
});
