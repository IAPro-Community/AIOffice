import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import ompBridge from '../bridges/omp.ts';
import { deliverBatch } from '../bridges/codex.ts';
import { createOriginal } from '../src/original.ts';
import type { SourceAgent } from '../src/agents/types.ts';
import { antigravityAdapter, ompAdapter } from '../src/agents/observed.ts';
import { startHub, tempDir } from './helpers.ts';

const thread = '12345678-1234-4000-8000-123456789012';
const profiles = ['Claude','Claude-2','Codex'].map((account, i) => ({
  account, root: join(process.cwd(), 'teste' + i), dir: 'teste', provider: account === 'Codex' ? 'codex' as const : 'claude-code' as const,
  primary: i !== 1, bot: false,
}));
const agents = profiles.map(({ provider, account }, i): SourceAgent => ({
  id: 'agent-' + i, name: account, key: { provider, account, session: i === 2 ? thread : 'session', agent: 'main' },
  provider, status: 'idle', capabilities: ['observe'], activeAt: Date.now(),
}));
async function setup(t: TestContext, source = agents) {
  let now = Date.now();
  const original = createOriginal(profiles, ':memory:', () => now);
  const hub = await startHub({ original, adapters: [{ name: 'fake', available: () => true, poll: () => source }], demoMode: 'never' });
  t.after(async () => { await hub.close(); original.close(); });
  hub.clock.now = now;
  const post = (path: string, body: object, screen = false) => hub.call('POST', '/api/' + path, body, screen ? { origin: 'http://127.0.0.1:' + hub.port } : {});
  const get = async (path: string) => (await hub.call('GET', '/api/' + path)).body;
  return { hub, post, get, advance(ms: number) { now += ms; hub.clock.now = now; } };
}
const msg = { agentId: 'agent-1', id: 'pedido-123', text: 'Olá' };
const session = { session: 'session', account: 'teste1' };

test('Claude só retira na conta escolhida, reenvio e confirmação repetida mantêm um recibo', async t => {
  const { post, get } = await setup(t);
  assert.equal((await post('messages', msg, true)).status, 409);
  await post('mod/inbox', { session: 'session' });
  assert.deepEqual((await get('original')).agents, []);
  await post('mod/inbox', session);
  assert.equal((await post('messages', msg, true)).body.state, 'queued');
  assert.equal((await post('messages', msg, true)).body.state, 'queued');
  assert.equal((await post('messages', { ...msg, text: 'Outro' }, true)).status, 409);
  assert.deepEqual((await post('mod/inbox', { ...session, account: 'teste0' })).body.messages, []);
  const jobs = await Promise.all([post('mod/inbox', session), post('mod/inbox', session)]);
  const batch = jobs.flatMap(r => r.body.messages);
  assert.equal(batch.length, 1);
  assert.equal(batch[0].text, msg.text);
  const ack = { session: 'session', results: [{ id: batch[0].id, ok: true }] };
  await post('mod/inbox/ack', { ...ack, session: 'outra' });
  assert.equal((await get('messages/' + msg.id)).state, 'sent');
  await post('mod/inbox/ack', ack);
  await post('mod/inbox/ack', { ...ack, results: [{ id: batch[0].id, ok: false }] });
  assert.equal((await get('messages/' + msg.id)).state, 'delivered');
});

test('Uma retirada sem confirmação não vira outra entrega depois de reiniciar', t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'recibos.sqlite');
  for (const first of [true, false]) {
    const bridge = createOriginal(profiles, file);
    try {
      bridge.observe(agents, Date.now());
      bridge.poll(session, false);
      assert.equal(bridge.send(msg).state, first ? 'queued' : 'unknown');
      assert.equal(bridge.poll(session, false).messages.length, first ? 1 : 0);
    } finally { bridge.close(); }
  }
});

test('Codex entrega só à ponte, com o perfil e thread conhecidos, e registra falha ou vencimento', async t => {
  const { post, get, advance } = await setup(t);
  const poll = () => post('codex/bridge/poll', {});
  await poll();
  const command = { ...msg, agentId: 'agent-2' };
  await post('messages', command, true);
  assert.equal((await post('mod/inbox', { session: thread })).body.messages.length, 0);
  const [item] = (await poll()).body.messages;
  assert.equal(item.thread, thread);
  assert.equal(item.codexHome, profiles[2]?.root);
  await post('codex/bridge/ack', { results: [{ id: item.id, ok: false, error: 'privado' }] });
  assert.equal((await get('messages/' + msg.id)).state, 'failed');
  await post('messages', { ...command, id: 'pedido-456' }, true);
  advance(120001);
  assert.equal((await get('messages/pedido-456')).state, 'expired');
  assert.equal((await poll()).body.messages.length, 0);
});

const permission = { session_id: 'session', timeout_ms: 60000, tool_name: 'Bash', tool_input: { command: 'npm test' } };
test('Sem origem local, por proxy, por navegador no lugar do plugin e por extensão não se decide nem se retira', async t => {
  const { hub, post } = await setup(t);
  assert.equal((await post('permissions', permission, true)).status, 403);
  assert.equal((await post('messages', msg)).status, 403);
  assert.equal((await post('mod/inbox', session, true)).status, 403);
  assert.equal((await hub.call('GET', '/api/original', undefined, { forwarded: 'for=10.0.0.1' })).status, 403);
  assert.equal((await hub.call('GET', '/api/original', undefined, { origin: 'chrome-extension://' + 'a'.repeat(32) })).status, 403);
  assert.equal((await post('permissions/x/decision', { behavior: 'allow' })).status, 403);
});

test('Decisão de uso único vinculada à ação, sem aprovação automática ou decisão atrasada', async t => {
  const { post, get, advance } = await setup(t, agents.slice(0, 1));
  const { id } = (await post('permissions', permission)).body;
  const wait = 'permissions/' + id + '/wait';
  const decide = 'permissions/' + id + '/decision';
  assert.equal((await get(wait + '?timeout=0')).status, 'pending');
  const [request] = (await get('original')).requests;
  const body = { actionHash: request.actionHash, agentId: request.agentId, behavior: 'allow' };
  assert.equal((await post(decide, { ...body, agentId: 'outro' }, true)).status, 409);
  assert.equal((await post(decide, { ...body, actionHash: 'outra' }, true)).status, 409);
  const reply = get(wait);
  assert.equal((await post(decide, body, true)).status, 200);
  assert.deepEqual(await reply, { status: 'decided', behavior: 'allow' });
  assert.equal((await post(decide, body, true)).status, 409);
  assert.equal((await get(wait)).status, 'released');
  await post('permissions', permission);
  const [late] = (await get('original')).requests;
  advance(60001);
  assert.equal((await post('permissions/' + late.id + '/decision', { ...body, actionHash: late.actionHash }, true)).status, 409);
  assert.equal((await get('permissions/' + late.id + '/wait')).status, 'released');
});

test('Dados truncados, segredos, subagente ou identidade ambígua deixam o pedido no terminal', async t => {
  const { post, get } = await setup(t);
  for (const body of [permission, { ...permission, account: 'teste0', agent_id: 'sub' },
    ...['x'.repeat(200), 'Bearer abcdefghijklmnopqrstuvwxyz123'].map(command => ({ ...permission, account: 'teste0', tool_input: { command } }))]) {
    assert.deepEqual((await post('permissions', body)).body, { skip: true });
  }
  assert.deepEqual((await get('original')).requests, []);
});

test('AskUserQuestion exige escolha válida para cada pergunta e devolve texto livre também', async t => {
  const { post, get } = await setup(t, agents.slice(0, 1));
  const questions = [{ question: 'Qual?', options: [{ label: 'A' }, { label: 'B' }] }, { question: 'Quais?', options: [{ label: 'C' }], multiSelect: true }];
  const { id } = (await post('permissions', { ...permission, tool_name: 'AskUserQuestion', tool_input: { questions } })).body;
  const [{ agentId, actionHash }] = (await get('original')).requests;
  const answers = [{ question: 0, options: [1] }, { question: 1, options: [0], other: 'D' }];
  const decide = (behavior: string, value: unknown) => post('permissions/' + id + '/decision', { agentId, actionHash, behavior, answers: value }, true);
  assert.equal((await decide('allow', answers)).status, 400);
  assert.equal((await decide('answer', answers.slice(1))).status, 400);
  assert.equal((await decide('answer', [{ question: 0, options: [2] }, answers[1]])).status, 400);
  assert.equal((await decide('answer', answers)).status, 200);
  assert.deepEqual(await get('permissions/' + id + '/wait'), { status: 'decided', behavior: 'answer', answers });
});

test('O hook Codex pode receber recusa explícita ou liberação para o terminal', async t => {
  const { post, get } = await setup(t);
  for (const behavior of ['deny', 'terminal']) {
    const body = { ...permission, provider: 'codex', codexHome: profiles[2]?.root, account: 'teste2', session_id: thread };
    const { id } = (await post('permissions', body)).body;
    const [{ agentId, actionHash }] = (await get('original')).requests;
    assert.equal((await post('permissions/' + id + '/decision', { agentId, actionHash, behavior }, true)).status, 200);
    assert.deepEqual(await get('permissions/' + id + '/wait'), behavior === 'deny' ? { status: 'decided', behavior } : { status: 'released' });
  }
});

test('Plugin OMP retira uma vez e confirma na sessão ativa simulada', async t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'projeto'));
  writeFileSync(join(dir, 'projeto', 'omp.jsonl'), '{"type":"session","id":"omp-1"}\n{"type":"message","message":{"role":"user","content":"Oi"}}\n');
  const original = createOriginal([]);
  const h = await startHub({ original, adapters: [ompAdapter({ dir, max: 5, recentMs: 3600000 })], demoMode: 'never' });
  t.after(async () => { await h.close(); original.close(); });
  h.clock.now = Date.now();
  const handlers = new Map<string, Function>();
  const delivered: string[] = [];
  const before = process.env.AIOFFICE_V3_PORT;
  process.env.AIOFFICE_V3_PORT = String(h.port);
  try {
    ompBridge({ on: (name, fn) => handlers.set(name, fn), sendUserMessage: text => delivered.push(text) });
  } finally {
    if (before === undefined) delete process.env.AIOFFICE_V3_PORT;
    else process.env.AIOFFICE_V3_PORT = before;
  }
  let poll!: () => Promise<void>;
  handlers.get('session_start')!({ sessionId: 'omp-1' }, { setInterval: (fn: typeof poll) => { poll = fn; } });
  await poll();
  const [agentId] = (await h.call('GET', '/api/original')).body.agents;
  assert.equal((await h.call('POST', '/api/messages', { ...msg, agentId }, { origin: 'http://127.0.0.1:' + h.port })).status, 201);
  await poll();
  await poll();
  assert.deepEqual(delivered, [msg.text]);
  assert.equal((await h.call('GET', '/api/messages/' + msg.id)).body.state, 'delivered');
  handlers.get('session_shutdown')!();
});

test('Hook Antigravity sinaliza comando sem conceder permissão e injeta só na próxima invocação', async t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'antigravity', 'brain', thread, '.system_generated', 'logs', 'transcript.jsonl');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ type: 'USER_INPUT', created_at: Date.now(), content: 'Oi' }) + '\n');
  const original = createOriginal([]);
  const h = await startHub({ original, adapters: [antigravityAdapter({ dir, max: 5, recentMs: 3600000 })], demoMode: 'never' });
  t.after(async () => { await h.close(); original.close(); });
  h.clock.now = Date.now();
  async function invoke(name: string) {
    const proc = spawn(process.execPath, [fileURLToPath(new URL('../bridges/antigravity.mjs', import.meta.url)), '--event', name, '--port', String(h.port)]);
    let out = '';
    proc.stdout.on('data', c => { out += c; });
    proc.stdin.end(JSON.stringify({ conversationId: thread, toolCall: { name: 'run_command' } }));
    assert.equal((await once(proc, 'close'))[0], 0);
    return JSON.parse(out);
  }
  assert.deepEqual(await invoke('PreToolUse'), {});
  const [agent] = (await h.call('GET', '/api/agents')).body.agents;
  assert.equal(agent.status, 'shell');
  assert.equal((await h.call('POST', '/api/messages', { ...msg, agentId: agent.id }, { origin: 'http://127.0.0.1:' + h.port })).status, 201);
  assert.deepEqual(await invoke('PreInvocation'), { injectSteps: [{ userMessage: msg.text }] });
  assert.deepEqual(await invoke('PreInvocation'), { injectSteps: [] });
  assert.equal((await h.call('GET', '/api/messages/' + msg.id)).body.state, 'delivered');
});

test('Histórico remoto exige convite local explícito, é só leitura e cessa ao revogar, até durante a leitura', async t => {
  let release!: () => void;
  let begin!: () => void;
  const started = new Promise<void>(resolve => { begin = resolve; });
  const paused = new Promise<void>(resolve => { release = resolve; });
  const h = await startHub({ remote: true, history: { async request(parts, params) {
    if (params.get('q')) { begin(); await paused; }
    return { id: parts[1], sessions: [], total: 0, next: 0, more: false, tz: 'UTC' };
  } } });
  t.after(() => h.close());
  const local = (history: boolean) => h.call('POST', '/api/remote/invite', { level: 'view', history }, { origin: 'http://127.0.0.1:' + h.port });
  const request = (path: string, token?: string, body?: object) => fetch('http://127.0.0.1:' + h.remotePort + '/api/' + path, {
    method: body ? 'POST' : 'GET', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  });
  const pair = async (history: boolean) => (await request('pair', undefined, { ...(await local(history)).body, history: true })).json() as Promise<{ id: string; token: string }>;
  assert.equal((await h.call('POST', '/api/remote/invite', { level: 'view', history: true })).status, 403);
  assert.equal((await request('history', (await pair(false)).token)).status, 403);
  const { id, token } = await pair(true);
  assert.equal((await request('history', token)).status, 200);
  assert.equal((await request('history/' + 'a'.repeat(32), token)).status, 200);
  assert.equal((await request('history', token, {})).status, 403);
  assert.equal((await request('original', token)).status, 403);
  const waiting = request('history?q=teste', token);
  await started;
  await h.call('POST', '/api/remote/revoke', { id });
  release();
  assert.equal((await waiting).status, 403);
  assert.equal((await request('history', token)).status, 403);
});

test('Ponte Codex passa texto como um só argumento à fila da conta certa, sem shell', async t => {
  const { hub, get, post } = await setup(t);
  const profile = profiles[2]!;
  const trace = join(hub.dir, 'recebido.json');
  const fake = join(hub.dir, 'falso.cjs');
  writeFileSync(fake, "require('node:fs').writeFileSync(" + JSON.stringify(trace) + ", JSON.stringify([process.env.CODEX_HOME, ...process.argv.slice(2)]))");
  // O processo substituto é o próprio Node com o arquivo 'queue' como entrada.
  const cwd = process.cwd();
  process.chdir(hub.dir);
  try {
    writeFileSync('queue', readFileSync(fake));
    const poll = () => deliverBatch(hub.port, process.execPath, new Set([profile.root]));
    await poll();
    const text = '--opcao exemplo && espaço';
    assert.equal((await post('messages', { ...msg, text, agentId: 'agent-2' }, true)).status, 201);
    await poll();
    assert.equal((await get('messages/' + msg.id)).state, 'delivered');
    assert.deepEqual(JSON.parse(readFileSync(trace, 'utf8')), [profile.root, '--thread=' + thread, '--message=' + text]);
    await post('messages', { ...msg, id: 'outra-msg', agentId: 'agent-2' }, true);
    await deliverBatch(hub.port, process.execPath, new Set());
    assert.equal((await get('messages/outra-msg')).state, 'failed');
  } finally { process.chdir(cwd); }
});
