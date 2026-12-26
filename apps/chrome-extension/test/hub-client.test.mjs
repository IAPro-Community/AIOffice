import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PORT, HubError, candidatePorts, chosenPort, createHubClient, findHub, hubUrl, normalizePort } from '../hub-client.js';
import { agent, fakeHub } from './fake-hub.mjs';

const codeOf = (promise) => promise.then(() => 'ok', (error) => (error instanceof HubError ? error.code : `outro: ${error}`));

test('porta: padrão, escolha do usuário e faixa de procura', () => {
  assert.equal(normalizePort(undefined), DEFAULT_PORT);
  assert.equal(normalizePort(' 5000 '), 5000);
  assert.equal(normalizePort(80), DEFAULT_PORT);
  assert.equal(normalizePort('abc'), DEFAULT_PORT);
  assert.equal(chosenPort('4855'), 4855);
  for (const bad of ['', null, undefined, 0, 80, 70000, '12a', 4850.5]) assert.equal(chosenPort(bad), undefined, String(bad));
  assert.deepEqual(candidatePorts(), [4850, 4851, 4852, 4853, 4854, 4855, 4856, 4857, 4858, 4859]);
  assert.deepEqual(candidatePorts(4853).slice(0, 3), [4853, 4850, 4851]);
  assert.equal(candidatePorts(4853).length, 10);
  assert.equal(candidatePorts(6000).length, 11);
  assert.equal(hubUrl(4851), 'http://127.0.0.1:4851');
});

test('pedidos: só para 127.0.0.1, sem cookies, sem cache e sem seguir redirecionamento', async () => {
  const hub = fakeHub({ agents: [agent('cc_1'), agent('cc/1')] });
  const seen = [];
  const client = createHubClient({ fetch: (url, init) => { seen.push({ url, init }); return hub.fetch(url, init); }, port: 4850 });
  await client.health();
  await client.agents();
  await client.quotas();
  await client.timeline('cc/1', 3, 50);
  await client.command({ id: 'abc123', type: 'instruction.send', agentId: 'cc_1', mode: 'now', text: 'oi' });
  assert.deepEqual(seen.map((call) => call.url), [
    'http://127.0.0.1:4850/api/health',
    'http://127.0.0.1:4850/api/agents',
    'http://127.0.0.1:4850/api/quotas',
    'http://127.0.0.1:4850/api/agents/cc%2F1/timeline?after=3&limit=50',
    'http://127.0.0.1:4850/api/commands',
  ]);
  for (const { init } of seen) {
    assert.equal(init.cache, 'no-store');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
  }
  const post = seen.at(-1).init;
  assert.equal(post.method, 'POST');
  assert.deepEqual(post.headers, { 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(post.body), { id: 'abc123', type: 'instruction.send', agentId: 'cc_1', mode: 'now', text: 'oi' });
});

test('falhas: aplicativo fechado, outro programa, versão antiga e recusa', async () => {
  const hub = fakeHub();
  const client = createHubClient({ fetch: hub.fetch, port: 4850 });
  hub.mode = 'down';
  assert.equal(await codeOf(client.health()), 'offline');
  hub.mode = 'foreign';
  assert.equal(await codeOf(client.health()), 'foreign');
  hub.mode = 'refuse';
  assert.equal(await codeOf(client.agents()), 'refused');
  hub.mode = 'up';
  hub.version = '2.4.7';
  assert.equal(await codeOf(client.health()), 'old');
  hub.version = 'teste';
  assert.equal(await codeOf(client.health()), 'old');
  hub.version = '3.1.0';
  assert.equal((await client.health()).version, '3.1.0');
  const fetch404 = async () => new Response(JSON.stringify({ error: 'A central não conhece este agente.' }), { status: 404 });
  const error = await createHubClient({ fetch: fetch404, port: 4850 }).agents().catch((e) => e);
  assert.equal(error.code, 'http');
  assert.equal(error.status, 404);
  assert.equal(error.message, 'A central não conhece este agente.');
  const otherJson = async () => new Response(JSON.stringify({ ok: true, name: 'outro' }), { status: 200 });
  assert.equal(await codeOf(createHubClient({ fetch: otherJson, port: 4850 }).health()), 'foreign');
});

test('demora: um pedido que não volta vira "aplicativo fechado"', async () => {
  const never = (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('abortado')));
  });
  assert.equal(await codeOf(createHubClient({ fetch: never, port: 4850, timeoutMs: 20 }).health()), 'offline');
});

test('procura: acha o AIOffice na faixa de portas e ignora quem não é ele', async () => {
  const hub = fakeHub({ port: 4853 });
  assert.equal(await findHub({ fetch: hub.fetch, ports: candidatePorts() }), 4853);
  assert.equal(await findHub({ fetch: hub.fetch, ports: [4850, 4851] }), undefined);
  hub.mode = 'foreign';
  assert.equal(await findHub({ fetch: hub.fetch, ports: candidatePorts() }), undefined);
  const two = (url, init) => (String(url).includes(':4852/') || String(url).includes(':4856/')
    ? fakeHub({ port: Number(new URL(url).port) }).fetch(url, init)
    : Promise.reject(new TypeError('Failed to fetch')));
  assert.equal(await findHub({ fetch: two, ports: [4856, 4850, 4852] }), 4856, 'a ordem da lista manda');
});
