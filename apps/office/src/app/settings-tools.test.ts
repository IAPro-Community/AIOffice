import { describe, expect, it, vi } from 'vitest';
import {
  applyProviderToolEvent,
  createToolsController,
  formatMaestroSummary,
  formatToolStatus,
  formatToolVersion,
  parseMaestroStatus,
  parseProviderToolEvent,
  parseProviderTools,
  type MaestroFetch,
  type ProviderToolsBridge,
} from './settings-tools.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('settings-tools: parse e formatação', () => {
  it('ordena ferramentas, sanitiza progresso e formata versão ou não instalada', () => {
    const list = parseProviderTools([
      { id: 'omp', name: 'oh-my-pi (OMP)', supported: true, canInstall: true, installed: false, state: 'missing', progress: -10 },
      { id: 'claude', name: 'Claude Code', supported: true, canInstall: true, installed: true, version: '2.1.0', state: 'installed', progress: 140 },
      { id: 'codex', name: 'Codex CLI', supported: false, canInstall: false, installed: false, state: 'missing', progress: Number.NaN },
      { id: 'desconhecido', name: 'Ignorar', supported: true, canInstall: true, installed: false, state: 'missing', progress: 0 },
    ]);
    expect(list?.map((t) => t.id)).toEqual(['codex', 'claude', 'omp']);
    expect(formatToolVersion(list![0])).toBe('Indisponível neste sistema');
    expect(formatToolVersion(list![1])).toBe('v2.1.0');
    expect(formatToolVersion(list![2])).toBe('não instalada');
    expect(list![1].progress).toBe(100);
    expect(list![2].progress).toBe(0);
    expect(formatToolStatus(list![1])).toEqual({ text: 'Instalada · v2.1.0', tone: 'ok' });
  });

  it('aplica eventos de fase, progresso, erro e settled', () => {
    const initial = parseProviderTools([
      { id: 'codex', name: 'Codex CLI', supported: true, canInstall: true, installed: false, state: 'missing', progress: 0 },
    ])!;

    const ev1 = parseProviderToolEvent({ id: 'codex', state: 'installing', phase: 'downloading', progress: 42.4 })!;
    const step1 = applyProviderToolEvent(initial, ev1);
    expect(step1.settled).toBe(false);
    expect(step1.tools[0]).toMatchObject({ state: 'installing', phase: 'downloading', progress: 42 });
    expect(formatToolStatus(step1.tools[0])).toEqual({ text: 'Baixando… 42%', tone: 'busy' });

    const ev2 = parseProviderToolEvent({ id: 'codex', state: 'installed', version: '0.45.0', restartRequired: true })!;
    const step2 = applyProviderToolEvent(step1.tools, ev2);
    expect(step2.restartRequired).toBe(true);
    expect(step2.tools[0]).toMatchObject({ installed: true, state: 'installed', version: '0.45.0', progress: 100 });

    const ev3 = parseProviderToolEvent({ id: 'codex', state: 'settled' })!;
    const step3 = applyProviderToolEvent(step2.tools, ev3);
    expect(step3.settled).toBe(true);
  });

  it('formata status e ações do Orquestrador-Maestro', () => {
    const missing = parseMaestroStatus({
      state: 'missing',
      installed: false,
      latestVersion: '1.3.1',
      available: false,
      canUpdate: true,
    })!;
    expect(formatMaestroSummary(missing)).toMatchObject({
      versions: 'Não instalado · NPM: v1.3.1',
      action: 'install',
      tone: 'warn',
    });

    const updatable = parseMaestroStatus({
      state: 'ok',
      installed: true,
      installedVersion: '1.3.0',
      latestVersion: '1.3.1',
      available: true,
      canUpdate: true,
    })!;
    expect(formatMaestroSummary(updatable)).toMatchObject({
      versions: 'Instalada: v1.3.0 · NPM: v1.3.1',
      action: 'update',
      tone: 'info',
    });

    const locked = parseMaestroStatus({
      state: 'ok',
      installed: true,
      installedVersion: '1.3.0',
      latestVersion: '1.3.1',
      available: true,
      canUpdate: false,
    })!;
    expect(formatMaestroSummary(locked).action).toBeNull();
  });
});

describe('settings-tools: controlador de Ferramentas e Maestro', () => {
  it('avisa modo navegador sem quebrar quando não há ponte desktop', async () => {
    const fetchMock = vi.fn<MaestroFetch>(async () => jsonResponse({ error: 'indisponível' }, 404));
    const ctrl = createToolsController({
      link: 'hub',
      desktop: null,
      fetchImpl: fetchMock,
      onChange: () => undefined,
    });
    await ctrl.load();
    const st = ctrl.state();
    expect(st.desktopAvailable).toBe(false);
    expect(st.maestroUnavailable).toBe(true);
    expect(st.maestroError).toBeNull();
    ctrl.dispose();
  });

  it('instala uma ferramenta por vez, acompanha andamento, recarrega em settled, abre login e reinicia', async () => {
    const listeners: ((ev: unknown) => void)[] = [];
    const emit = (ev: unknown) => listeners.forEach((fn) => fn(ev));
    let resolveInstall!: (v: unknown) => void;
    let codexInstalled = false;

    const getProviderTools = vi.fn(async () => [
      {
        id: 'codex',
        name: 'Codex CLI',
        supported: true,
        canInstall: true,
        installed: codexInstalled,
        ...(codexInstalled ? { version: '0.45.0' } : {}),
        state: codexInstalled ? 'installed' : 'missing',
        progress: codexInstalled ? 100 : 0,
      },
      {
        id: 'claude',
        name: 'Claude Code',
        supported: true,
        canInstall: true,
        installed: true,
        version: '2.1.0',
        state: 'installed',
        progress: 100,
      },
    ]);
    const installProviderTool = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveInstall = resolve;
        }),
    );
    const openProviderLogin = vi.fn(async () => ({ ok: true }));
    const restartAfterProviderInstall = vi.fn(async () => ({ ok: true }));
    const unsub = vi.fn();

    const bridge: ProviderToolsBridge = {
      getProviderTools,
      installProviderTool,
      cancelProviderInstall: vi.fn(async () => ({ ok: true })),
      openProviderLogin,
      restartAfterProviderInstall,
      onProviderToolsState: (cb) => {
        listeners.push(cb);
        return unsub;
      },
    };

    const fetchMock = vi.fn<MaestroFetch>(async () => jsonResponse({}, 503));
    const ctrl = createToolsController({
      link: 'hub',
      desktop: bridge,
      fetchImpl: fetchMock,
      onChange: () => undefined,
    });

    await ctrl.load();
    expect(ctrl.state().desktopAvailable).toBe(true);
    expect(ctrl.state().maestroUnavailable).toBe(true);
    expect(ctrl.state().tools).toHaveLength(2);

    const installing = ctrl.installTool('codex');
    // Segunda instalação simultânea deve ser bloqueada ("uma instalação por vez").
    await ctrl.installTool('claude');
    await ctrl.openLogin('claude');
    expect(installProviderTool).toHaveBeenCalledTimes(1);
    expect(installProviderTool).toHaveBeenCalledWith('codex');
    expect(openProviderLogin).not.toHaveBeenCalled();

    emit({ id: 'codex', state: 'installing', phase: 'downloading', progress: 55 });
    expect(ctrl.state().tools[0]).toMatchObject({ state: 'installing', phase: 'downloading', progress: 55 });

    codexInstalled = true;
    emit({ id: 'codex', state: 'installed', version: '0.45.0', restartRequired: true });
    emit({ id: 'codex', state: 'settled' });
    resolveInstall({ ok: true, version: '0.45.0', restartRequired: true });
    await installing;

    expect(ctrl.state().restartRequired).toBe(true);
    expect(ctrl.state().tools[0]).toMatchObject({ installed: true, version: '0.45.0' });
    expect(getProviderTools.mock.calls.length).toBeGreaterThanOrEqual(2);

    await ctrl.openLogin('codex');
    expect(openProviderLogin).toHaveBeenCalledWith('codex');
    expect(ctrl.state().toolsNotice).toContain('não vê sua senha');

    await ctrl.restartApp();
    expect(restartAfterProviderInstall).toHaveBeenCalledTimes(1);

    ctrl.dispose();
    expect(unsub).toHaveBeenCalledTimes(1);
  });

  it('trata cancelamento e erro claro de instalação', async () => {
    let resolveInstall!: (v: unknown) => void;
    const cancelProviderInstall = vi.fn(async () => ({ ok: true }));
    const installProviderTool = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveInstall = resolve; }))
      .mockResolvedValueOnce({ ok: false, error: 'Falha ao baixar pacote oficial.' });

    const bridge: ProviderToolsBridge = {
      getProviderTools: vi.fn(async () => [
        { id: 'omp', name: 'oh-my-pi (OMP)', supported: true, canInstall: true, installed: false, state: 'missing', progress: 0 },
      ]),
      installProviderTool,
      cancelProviderInstall,
    };

    const ctrl = createToolsController({
      link: 'local',
      desktop: bridge,
      onChange: () => undefined,
    });
    await ctrl.loadTools();

    const pending = ctrl.installTool('omp');
    await ctrl.cancelInstall();
    expect(cancelProviderInstall).toHaveBeenCalledTimes(1);
    resolveInstall({ ok: false, cancelled: true });
    await pending;
    expect(ctrl.state().tools[0].state).toBe('cancelled');
    expect(ctrl.state().toolsError).toBeNull();

    await ctrl.installTool('omp');
    expect(ctrl.state().tools[0].state).toBe('error');
    expect(ctrl.state().tools[0].error).toBe('Falha ao baixar pacote oficial.');
    ctrl.dispose();
  });

  it('consulta Maestro, verifica no NPM, atualiza com { target: latestVersion }, faz poll após 202 e exibe 409', async () => {
    const calls: { url: string; method: string; body?: unknown }[] = [];
    let current = {
      state: 'ok',
      installed: true,
      installedVersion: '1.3.0',
      latestVersion: '1.3.0',
      available: false,
      canUpdate: true,
    };
    let pollsAfterCheck = 0;
    let pollsAfterUpdate = 0;

    const fetchMock = vi.fn<MaestroFetch>(async (url, init) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });

      if (url === '/api/maestro' && method === 'GET') {
        if (current.state === 'checking') {
          pollsAfterCheck += 1;
          if (pollsAfterCheck >= 1) {
            current = {
              state: 'ok',
              installed: true,
              installedVersion: '1.3.0',
              latestVersion: '1.3.1',
              available: true,
              canUpdate: true,
            };
          }
        } else if (current.state === 'updating') {
          pollsAfterUpdate += 1;
          if (pollsAfterUpdate >= 1) {
            current = {
              state: 'ok',
              installed: true,
              installedVersion: '1.3.1',
              latestVersion: '1.3.1',
              available: false,
              canUpdate: true,
            };
          }
        }
        return jsonResponse(current, 200);
      }

      if (url === '/api/maestro/check' && method === 'POST') {
        current = { ...current, state: 'checking', canUpdate: false };
        return jsonResponse(current, 202);
      }

      if (url === '/api/maestro/update' && method === 'POST') {
        current = { ...current, state: 'updating', canUpdate: false };
        return jsonResponse(current, 202);
      }

      if (url === '/api/maestro/install' && method === 'POST') {
        return jsonResponse(
          { state: 'blocked', installed: false, available: false, canUpdate: false, message: 'Outra instalação em andamento.' },
          409,
        );
      }

      return jsonResponse({}, 404);
    });

    const ctrl = createToolsController({
      link: 'hub',
      desktop: null,
      fetchImpl: fetchMock,
      pollIntervalMs: 10,
      onChange: () => undefined,
    });

    await ctrl.loadMaestro();
    expect(ctrl.state().maestroStatus).toMatchObject({ installedVersion: '1.3.0', available: false });

    await ctrl.checkMaestro();
    await new Promise((r) => setTimeout(r, 35));
    expect(ctrl.state().maestroStatus).toMatchObject({ installedVersion: '1.3.0', latestVersion: '1.3.1', available: true });

    await ctrl.updateMaestro();
    await new Promise((r) => setTimeout(r, 35));
    expect(ctrl.state().maestroStatus).toMatchObject({ installedVersion: '1.3.1', latestVersion: '1.3.1', available: false });

    const updateCall = calls.find((c) => c.url === '/api/maestro/update');
    expect(updateCall).toEqual({ url: '/api/maestro/update', method: 'POST', body: { target: '1.3.1' } });

    // Testa cenário missing + 409 blocked.
    current = {
      state: 'missing',
      installed: false,
      installedVersion: undefined as unknown as string,
      latestVersion: '1.3.1',
      available: false,
      canUpdate: true,
    };
    await ctrl.loadMaestro();
    await ctrl.installMaestro();
    expect(ctrl.state().maestroStatus?.state).toBe('blocked');
    expect(ctrl.state().maestroError).toBe('Outra instalação em andamento.');

    ctrl.dispose();
  });

  it('instala Maestro quando missing + canUpdate e recusa ação quando canUpdate é false', async () => {
    const posts: string[] = [];
    let state: Record<string, unknown> = {
      state: 'missing',
      installed: false,
      latestVersion: '1.3.1',
      available: false,
      canUpdate: false,
      message: 'npm não encontrado',
    };
    const fetchMock = vi.fn<MaestroFetch>(async (url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'POST') posts.push(url);
      if (url === '/api/maestro' && method === 'GET') {
        if (state.state === 'updating') {
          state = { state: 'ok', installed: true, installedVersion: '1.3.1', latestVersion: '1.3.1', available: false, canUpdate: true };
        }
        return jsonResponse(state, 200);
      }
      if (url === '/api/maestro/install' && method === 'POST') {
        state = { state: 'updating', installed: false, latestVersion: '1.3.1', available: false, canUpdate: false };
        return jsonResponse(state, 202);
      }
      return jsonResponse({}, 404);
    });

    const ctrl = createToolsController({
      link: 'hub',
      desktop: null,
      fetchImpl: fetchMock,
      pollIntervalMs: 10,
      onChange: () => undefined,
    });

    await ctrl.loadMaestro();
    // Com canUpdate: false, installMaestro não dispara POST.
    await ctrl.installMaestro();
    expect(posts).toEqual([]);

    // Com canUpdate: true, instala e acompanha até ok.
    state = { state: 'missing', installed: false, latestVersion: '1.3.1', available: false, canUpdate: true };
    await ctrl.loadMaestro();
    await ctrl.installMaestro();
    await new Promise((r) => setTimeout(r, 35));
    expect(posts).toEqual(['/api/maestro/install']);
    expect(ctrl.state().maestroStatus).toMatchObject({ state: 'ok', installed: true, installedVersion: '1.3.1' });

    ctrl.dispose();
  });

  it('trata erro ao listar ferramentas, abrir login e reiniciar aplicativo', async () => {
    const bridge: ProviderToolsBridge = {
      getProviderTools: vi.fn()
        .mockRejectedValueOnce(new Error('ipc offline'))
        .mockResolvedValueOnce([
          { id: 'claude', name: 'Claude Code', supported: true, canInstall: true, installed: true, version: '2.1.0', state: 'installed', progress: 100 },
        ]),
      installProviderTool: vi.fn(async () => ({ ok: true, version: '2.2.0', restartRequired: true })),
      openProviderLogin: vi.fn(async () => ({ ok: false, error: 'Nenhum terminal gráfico encontrado.' })),
      restartAfterProviderInstall: vi.fn(async () => ({ ok: false, error: 'Reinício adiado pelo sistema.' })),
    };

    const ctrl = createToolsController({
      link: 'local',
      desktop: bridge,
      onChange: () => undefined,
    });

    await ctrl.loadTools();
    expect(ctrl.state().toolsError).toContain('Não foi possível consultar');

    await ctrl.loadTools();
    expect(ctrl.state().toolsError).toBeNull();

    await ctrl.openLogin('claude');
    expect(ctrl.state().toolsError).toBe('Nenhum terminal gráfico encontrado.');

    await ctrl.installTool('claude');
    expect(ctrl.state().restartRequired).toBe(true);

    await ctrl.restartApp();
    expect(ctrl.state().toolsError).toBe('Reinício adiado pelo sistema.');
    ctrl.dispose();
  });
});
