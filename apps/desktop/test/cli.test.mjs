import assert from 'node:assert/strict';
import test from 'node:test';
import { findHub, parseCli, pickAgent, runCli } from '../cli.mjs';

const json = (status, body) => ({ status, json: async () => body });
const health = { ok: true, name: 'aioffice-hub', version: '3.0.0', features: ['building', 'quotas', 'talk'] };
const agents = [
  { id: 'cc_1', name: 'Claude · loja', provider: 'claude-code', status: 'idle', statusSince: 1000, lastSeq: 4, capabilities: [] },
  { id: 'cx_2', name: 'Codex · site', provider: 'codex', status: 'waiting_user', statusSince: 1000, waitingFor: 'Posso publicar?', lastSeq: 2, capabilities: [] },
  { id: 'cc_3', name: 'Claude · blog', provider: 'claude-code', status: 'offline', statusSince: 1000, lastSeq: 0, capabilities: [] },
];

/** Central de mentira: só a porta 4852 responde. */
function fakeHub(routes = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const { port, pathname, search } = new URL(url);
    calls.push({ port, path: pathname + search, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers ?? {} });
    if (port !== '4852') throw new Error('ECONNREFUSED');
    if (pathname === '/api/health') return json(200, health);
    const route = routes[`${init.method ?? 'GET'} ${pathname}`];
    if (route) return route(init, calls);
    if (pathname === '/api/agents') return json(200, { agents });
    return json(404, { error: 'A central não conhece este endereço.' });
  };
  return { fetch, calls };
}

function io() {
  const out = [], err = [];
  return { out, err, deps: { out: (l) => out.push(l), err: (l) => err.push(l), env: {}, now: () => 10_000, sleep: async () => undefined, newId: () => 'cli-teste-1' } };
}

test('linha de comando: só os comandos conhecidos tiram o aplicativo do caminho normal', () => {
  assert.equal(parseCli([]), undefined);
  assert.equal(parseCli(['--no-sandbox', '--enable-features=X']), undefined);
  assert.equal(parseCli(['/home/voce/arquivo.txt']), undefined);
  assert.deepEqual(parseCli(['status']), { command: 'status', args: [], json: false, wait: true, yes: false });
  assert.deepEqual(parseCli(['--no-sandbox', 'agents', '--json']), { command: 'agents', args: [], json: true, wait: true, yes: false });
  assert.deepEqual(parseCli(['send', 'claude', 'rode', 'os', 'testes', '--no-wait']), { command: 'send', args: ['claude', 'rode', 'os', 'testes'], json: false, wait: false, yes: false });
  assert.deepEqual(parseCli(['send', 'claude', '--', '--texto', 'com', 'traço']).args, ['claude', '--texto', 'com', 'traço']);
  assert.equal(parseCli(['--help']).command, 'help');
  assert.equal(parseCli(['send', '-h']).command, 'help');
});

test('linha de comando: acha a central entre 4850 e 4859 e só aceita a do AiOffice', async () => {
  const { fetch, calls } = fakeHub();
  const hub = await findHub({ env: {}, fetch });
  assert.equal(hub.url, 'http://127.0.0.1:4852');
  assert.deepEqual([...new Set(calls.map((c) => c.port))].sort(), ['4850', '4851', '4852', '4853', '4854', '4855', '4856', '4857', '4858', '4859']);
  assert.equal(await findHub({ env: { AIOFFICE_V3_PORT: '4850' }, fetch }), undefined);
  const other = async () => json(200, { ok: true, name: 'outro-programa' });
  assert.equal(await findHub({ env: {}, fetch: other }), undefined);
});

test('linha de comando: central desligada sai com 3 e diz o que fazer', async () => {
  const { out, err, deps } = io();
  const code = await runCli(parseCli(['status']), { ...deps, fetch: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal(code, 3);
  assert.equal(out.length, 0);
  assert.match(err[0], /não está ligada/);
});

test('linha de comando: status e agents', async () => {
  const { fetch } = fakeHub({ 'GET /api/remote/status': () => json(200, { available: true, state: 'off' }) });
  const a = io();
  assert.equal(await runCli(parseCli(['status']), { ...a.deps, fetch }), 0);
  const text = a.out.join('\n');
  assert.match(text, /ligada em http:\/\/127\.0\.0\.1:4852/);
  assert.match(text, /Agentes\s+3, 1 precisa de você/);
  assert.match(text, /Terminal\s+desligado/);
  assert.match(text, /Celular\s+ligado, endereço fechado/);

  const b = io();
  assert.equal(await runCli(parseCli(['agents', '--json']), { ...b.deps, fetch }), 0);
  const parsed = JSON.parse(b.out[0]);
  assert.equal(parsed.agents.length, 3);
  assert.equal(parsed.agents[1].waitingFor, 'Posso publicar?');
  assert.equal('capabilities' in parsed.agents[0], false);
});

test('linha de comando: quotas mostra quanto resta', async () => {
  const { fetch } = fakeHub({ 'GET /api/quotas': () => json(200, { now: 0, accounts: [{ id: 'a', provider: 'claude-code', label: 'Claude', plan: 'Max', state: 'ok', windows: [{ kind: 'session', usedPercent: 40, resetsAt: 3_600_000 }, { kind: 'week', usedPercent: 91.4 }] }] }) });
  const { out, deps } = io();
  assert.equal(await runCli(parseCli(['quotas']), { ...deps, fetch }), 0);
  assert.match(out[0], /Claude \(Max\)\s+sessão de 5 h\s+60%\s+em 1 h/);
  assert.match(out[0], /semana\s+9%/);
});

test('linha de comando: escolhe o agente pelo código, pelo nome ou pelo começo do nome', () => {
  const live = agents.slice(0, 2);
  assert.equal(pickAgent(live, 'cc_1').agent.id, 'cc_1');
  assert.equal(pickAgent(live, 'codex').agent.id, 'cx_2');
  assert.equal(pickAgent(live, 'SITE').agent.id, 'cx_2');
  assert.equal(pickAgent(live, 'c').agent, undefined);
  assert.equal(pickAgent(live, 'c').matches.length, 2);
  assert.equal(pickAgent(live, 'ninguém').matches.length, 0);
});

test('linha de comando: send manda uma instrução de conversa, acompanha o recibo e mostra a resposta', async () => {
  let reads = 0;
  const { fetch, calls } = fakeHub({
    'POST /api/commands': () => json(200, { commandId: 'cli-teste-1', state: 'accepted', at: 1, history: [] }),
    'GET /api/commands/cli-teste-1': () => json(200, ++reads < 2 ? { commandId: 'cli-teste-1', state: 'delivered', at: 2, history: [] } : { commandId: 'cli-teste-1', state: 'applied', at: 3, continuedAs: 'cc_9', history: [] }),
    'GET /api/agents/cc_9/timeline': () => json(200, { events: [{ seq: 1, kind: 'message.agent', text: 'antiga', at: 10 }, { seq: 2, kind: 'message.agent', text: 'Tudo certo com o carrinho.', at: 9_500 }], next: 2, more: false }),
  });
  const { out, err, deps } = io();
  const code = await runCli(parseCli(['send', 'claude', 'como', 'está', 'o', 'carrinho?']), { ...deps, fetch });
  assert.equal(code, 0, err.join('\n'));
  const post = calls.find((c) => c.method === 'POST');
  assert.deepEqual(post.body, { id: 'cli-teste-1', type: 'instruction.send', agentId: 'cc_1', text: 'como está o carrinho?', access: 'talk' });
  assert.equal(post.headers['Content-Type'], 'application/json');
  assert.equal(post.headers.Origin, undefined);
  assert.deepEqual(out.slice(0, 3), ['Para Claude · loja: Recebida pela central.', 'Entregue ao agente.', 'Concluída.']);
  assert.match(out.at(-1), /respondeu:\nTudo certo com o carrinho\./);
});

test('linha de comando: send recusa pedido incompleto, agente ambíguo e mostra o motivo da central', async () => {
  const { fetch, calls } = fakeHub({ 'POST /api/commands': () => json(200, { commandId: 'cli-teste-1', state: 'rejected', at: 1, reason: 'Este agente só pode ser visto.', history: [] }) });
  const a = io();
  assert.equal(await runCli(parseCli(['send', 'claude']), { ...a.deps, fetch }), 2);
  const b = io();
  assert.equal(await runCli(parseCli(['send', 'c', 'oi']), { ...b.deps, fetch }), 2);
  assert.match(b.err[0], /Mais de um agente/);
  // Agente desligado não entra na escolha.
  const c = io();
  assert.equal(await runCli(parseCli(['send', 'blog', 'oi']), { ...c.deps, fetch }), 2);
  assert.equal(calls.some((call) => call.method === 'POST'), false);
  const d = io();
  assert.equal(await runCli(parseCli(['send', 'codex', 'oi']), { ...d.deps, fetch }), 1);
  assert.ok(d.out.includes('Este agente só pode ser visto.'));
});

test('linha de comando: maestro mostra a situação e não instala sem --yes', async () => {
  const state = { state: 'missing', installed: false, available: false, canUpdate: true, latestVersion: '1.3.1' };
  const { fetch, calls } = fakeHub({ 'GET /api/maestro': async () => json(200, state) });
  const a = io();
  assert.equal(await runCli(parseCli(['maestro']), { ...a.deps, fetch }), 0);
  assert.match(a.out.join('\n'), /não instalado/);
  assert.match(a.out.join('\n'), /1\.3\.1/);
  const b = io();
  assert.equal(await runCli(parseCli(['maestro', 'install']), { ...b.deps, fetch }), 2);
  assert.match(b.err.join('\n'), /Nada foi alterado/);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
});

test('linha de comando: maestro install --yes confere no NPM antes e instala pela central, com o endereço dela', async () => {
  let state = { state: 'missing', installed: false, available: false, canUpdate: false };
  const { fetch, calls } = fakeHub({
    'GET /api/maestro': async () => json(200, state),
    'POST /api/maestro/check': async () => { state = { state: 'missing', installed: false, available: false, canUpdate: true, latestVersion: '1.3.1' }; return json(202, { ...state, state: 'checking' }); },
    'POST /api/maestro/install': async () => { state = { state: 'ok', installed: true, installedVersion: '1.3.1', latestVersion: '1.3.1', available: false, canUpdate: true }; return json(202, { ...state, state: 'updating' }); },
  });
  const { out, deps } = io();
  assert.equal(await runCli(parseCli(['maestro', 'install', '--yes']), { ...deps, fetch }), 0);
  const posts = calls.filter((c) => c.method === 'POST');
  assert.deepEqual(posts.map((c) => c.path), ['/api/maestro/check', '/api/maestro/install']);
  assert.ok(posts.every((c) => c.headers.Origin === 'http://127.0.0.1:4852'));
  assert.match(out.join('\n'), /instalado, versão 1\.3\.1/);
});

test('linha de comando: maestro update manda a versão conferida e para quando a central bloqueia', async () => {
  let state = { state: 'ok', installed: true, installedVersion: '1.3.0', available: true, latestVersion: '1.3.1', canUpdate: true };
  const routes = {
    'GET /api/maestro': async () => json(200, state),
    'POST /api/maestro/check': async () => json(202, state),
    'POST /api/maestro/update': async (init) => { assert.deepEqual(JSON.parse(init.body), { target: '1.3.1' }); state = { ...state, installedVersion: '1.3.1', available: false }; return json(202, state); },
  };
  const a = io();
  const hub = fakeHub(routes);
  assert.equal(await runCli(parseCli(['maestro', 'update', '--yes', '--json']), { ...a.deps, fetch: hub.fetch }), 0);
  assert.equal(JSON.parse(a.out.at(-1)).installedVersion, '1.3.1');
  const b = io();
  const blocked = fakeHub({ ...routes, 'POST /api/maestro/check': async () => json(409, { state: 'blocked', message: 'Aguarde a operação em andamento.' }) });
  assert.equal(await runCli(parseCli(['maestro', 'update', '--yes']), { ...b.deps, fetch: blocked.fetch }), 1);
  assert.match(b.err.join('\n'), /Aguarde/);
  assert.equal(blocked.calls.filter((c) => c.path === '/api/maestro/update').length, 0);
});

test('linha de comando: integrations lista, pede --yes e acompanha até o fim', async () => {
  const items = [
    { id: 'claude-plugins', name: 'Plugins do Claude Code', provider: 'claude', state: 'missing', version: '3.0.0', canInstall: true, canRemove: false },
    { id: 'omp-bridge', name: 'Ponte do OMP', provider: 'omp', state: 'unavailable', message: 'OMP não encontrado', canInstall: false, canRemove: false },
  ];
  const { fetch, calls } = fakeHub({
    'GET /api/integrations': async () => json(200, { items }),
    'POST /api/integrations/claude-plugins/install': async () => { items[0] = { ...items[0], state: 'installed', installedVersion: '3.0.0', canInstall: false, canRemove: true }; return json(202, { ...items[0], state: 'working' }); },
    'POST /api/integrations/claude-plugins/remove': async () => { items[0] = { ...items[0], state: 'missing', canInstall: true, canRemove: false }; return json(202, { ...items[0], state: 'working' }); },
  });
  const a = io();
  assert.equal(await runCli(parseCli(['integrations']), { ...a.deps, fetch }), 0);
  assert.match(a.out.join('\n'), /Plugins do Claude Code\s+desligada/);
  assert.match(a.out.join('\n'), /a ferramenta não está instalada · OMP não encontrado/);
  const b = io();
  assert.equal(await runCli(parseCli(['integrations', 'install', 'claude']), { ...b.deps, fetch }), 2);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
  const c = io();
  assert.equal(await runCli(parseCli(['integrations', 'install', 'claude-plugins', '--yes']), { ...c.deps, fetch }), 0);
  assert.match(c.out.join('\n'), /ligada/);
  const d = io();
  assert.equal(await runCli(parseCli(['integrations', 'install', 'omp-bridge', '--yes']), { ...d.deps, fetch }), 1);
  assert.match(d.err.join('\n'), /OMP não encontrado/);
  const e = io();
  assert.equal(await runCli(parseCli(['integrations', 'remove', 'claude-plugins', '--yes']), { ...e.deps, fetch }), 0);
  const f = io();
  assert.equal(await runCli(parseCli(['integrations', 'install', 'nada', '--yes']), { ...f.deps, fetch }), 2);
  assert.deepEqual(calls.filter((x) => x.method === 'POST').map((x) => x.path), ['/api/integrations/claude-plugins/install', '/api/integrations/claude-plugins/remove']);
});

test('linha de comando: central sem o controle de integrações diz isso e sai com 1', async () => {
  const { fetch } = fakeHub();
  const { err, deps } = io();
  assert.equal(await runCli(parseCli(['integrations']), { ...deps, fetch }), 1);
  assert.match(err.join('\n'), /não tem o controle das integrações/);
});
