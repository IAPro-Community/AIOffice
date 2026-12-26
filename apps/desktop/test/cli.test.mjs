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
  assert.deepEqual(parseCli(['status']), { command: 'status', args: [], json: false, wait: true });
  assert.deepEqual(parseCli(['--no-sandbox', 'agents', '--json']), { command: 'agents', args: [], json: true, wait: true });
  assert.deepEqual(parseCli(['send', 'claude', 'rode', 'os', 'testes', '--no-wait']), { command: 'send', args: ['claude', 'rode', 'os', 'testes'], json: false, wait: false });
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
