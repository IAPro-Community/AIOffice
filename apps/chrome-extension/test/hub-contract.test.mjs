// A extensão contra a central de verdade (o código de apps/hub), com os cabeçalhos que o Chrome manda.
// Se a central mudar um endereço, um formato ou a regra de quem pode chamar, é aqui que aparece.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { extensionOrigins } from '../../hub/src/app.ts';
import { startHub } from '../../hub/test/helpers.ts';
import { createHubClient, findHub } from '../hub-client.js';
import { receiptOutcome } from '../hub-map.js';
import { openTerminal, pollTerminal, syncOnce } from '../hub-sync.js';
import { normalizeFeed, normalizeOfficeSnapshot } from '../office-state.js';
import { OFFICIAL_EXTENSION_ID } from '../validate.mjs';

const ORIGIN = `chrome-extension://${OFFICIAL_EXTENSION_ID}`;
const watched = {
  id: 'cc_teste', key: { provider: 'claude-code', account: 'default', agent: 'main', session: 's1' }, name: 'Claude · loja', provider: 'claude-code',
  projectId: 'p_abc', projectName: 'loja', status: 'working', activity: 'Pensando', capabilities: ['observe'], activeAt: 1,
};
const source = { agents: [watched], events: [] };
const adapter = {
  name: 'claude-code',
  available: () => true,
  poll(_now, emit) {
    for (const [id, event] of source.events) emit(id, event);
    source.events = [];
    return source.agents;
  },
};

/** `fetch` como o da extensão no Chrome: manda a origem dela. A central de teste diz versão "teste"; aqui vira 3.0.0. */
const chromeFetch = (origin, site) => async (url, init = {}) => {
  const response = await fetch(url, { ...init, headers: { ...init.headers, ...(origin ? { Origin: origin } : {}), ...(site ? { 'Sec-Fetch-Site': site } : {}) } });
  if (!String(url).endsWith('/api/health') || !response.ok) return response;
  const body = await response.json();
  return new Response(JSON.stringify({ ...body, version: body.version === 'teste' ? '3.0.0' : body.version }), { status: response.status });
};

let hub;
let client;
before(async () => {
  hub = await startHub({ adapters: [adapter], demoMode: 'always', trustedOrigins: extensionOrigins(), quotas: { demo: 'always' } });
  client = createHubClient({ fetch: chromeFetch(ORIGIN, 'cross-site'), port: hub.port });
});
after(() => hub.close());

test('a central reconhece a extensão oficial e recusa qualquer outra', async () => {
  assert.deepEqual(extensionOrigins(), [ORIGIN]);
  assert.equal((await client.health()).name, 'aioffice-hub');
  assert.equal(await findHub({ fetch: chromeFetch(ORIGIN, 'none'), ports: [hub.port] }), hub.port);
  assert.equal(await findHub({ fetch: chromeFetch(undefined, 'none'), ports: [hub.port] }), hub.port, 'sem Origin, como o Chrome faz em leituras');

  const stranger = createHubClient({ fetch: chromeFetch(`chrome-extension://${'a'.repeat(32)}`, 'cross-site'), port: hub.port });
  const refused = await syncOnce({ client: stranger });
  assert.deepEqual([refused.ok, refused.status.errorCode], [false, 'refused']);
  const website = createHubClient({ fetch: chromeFetch('https://example.org', 'cross-site'), port: hub.port });
  assert.equal((await syncOnce({ client: website })).status.errorCode, 'refused');
});

test('leitura completa: agentes, cotas e eventos chegam no formato que o painel desenha', async () => {
  source.events = [
    ['cc_teste', { kind: 'message.user', at: hub.clock.now + 1, text: 'Arruma o botão' }],
    ['cc_teste', { kind: 'tool.call', at: hub.clock.now + 2, tool: { name: 'Ler arquivo', summary: 'app.ts' } }],
    ['cc_teste', { kind: 'message.agent', at: hub.clock.now + 3, text: 'Pronto' }],
  ];
  hub.clock.now += 2000;
  const first = await syncOnce({ client, now: hub.clock.now });
  assert.equal(first.ok, true);
  assert.deepEqual(first.status.features.includes('quotas'), true);
  assert.deepEqual(first.fresh, []);
  assert.deepEqual(first.items.map((item) => [item.agentId, item.activity.kind, item.activity.text]), [
    ['cc_teste', 'respond', 'Pronto'],
    ['cc_teste', 'read', 'Ler arquivo'],
    ['cc_teste', 'prompt', 'Arruma o botão'],
  ]);
  assert.equal(normalizeFeed(first.items).length, 3, 'tudo o que veio passa pela conferência do painel');

  const snapshot = normalizeOfficeSnapshot(first.snapshot);
  const real = snapshot.agents.find((a) => a.id === 'cc_teste');
  assert.deepEqual([real.name, real.roomName, real.status, real.provider, real.kind, real.canMessage], ['Claude · loja', 'loja', 'working', 'Claude Code', 'main', false]);
  assert.ok(Number.isInteger(real.seed));
  assert.ok(snapshot.agents.filter((a) => a.demo).length >= 1);
  assert.equal(snapshot.agents.length, first.snapshot.agents.length, 'nenhum agente da central é descartado');
  assert.ok(snapshot.accounts.length >= 1);
  assert.equal(snapshot.accounts.length, first.snapshot.accounts.length);
  assert.ok(snapshot.accounts.some((account) => account.usage?.windows.length), 'as janelas de cota da central são as que o painel conhece');

  source.events = [['cc_teste', { kind: 'status', at: hub.clock.now + 1, status: 'waiting_user', text: 'Posso apagar a pasta?' }]];
  hub.clock.now += 2000;
  const second = await syncOnce({ client, cursors: first.cursors, lastSyncAt: first.syncedAt, now: hub.clock.now });
  assert.deepEqual(second.items.map((item) => item.activity.kind), ['ask']);
  assert.deepEqual(second.fresh, [second.items[0].id]);
  assert.equal(second.gap, false);
  assert.deepEqual(Object.keys(second.cursors), ['cc_teste'], 'o elenco de demonstração não entra no feed');
});

test('conversa do agente: abre e continua pela linha do tempo da central', async () => {
  const opened = await openTerminal(client, 'cc_teste');
  assert.deepEqual(opened.entries.map((entry) => entry.kind), ['user', 'tool', 'assistant', 'system']);
  assert.equal(opened.truncated, false);
  source.events = [['cc_teste', { kind: 'terminal', at: hub.clock.now + 1, text: 'npm test' }]];
  hub.clock.now += 2000;
  assert.deepEqual(await pollTerminal(client, 'cc_teste', opened.next), { entries: [{ kind: 'tool', title: 'Terminal', input: 'npm test' }], next: opened.next + 1 });
  const beyond = await pollTerminal(client, 'cc_teste', opened.next + 500);
  assert.equal(beyond.reset, true, 'pedir além do que a central tem é o sinal de que ela reiniciou');
  await assert.rejects(openTerminal(client, 'sumiu'), /não está mais no AIOffice/);
});

test('instrução: a central aceita só conversa vinda da extensão, e devolve um recibo que o painel entende', async () => {
  const demo = (await client.agents()).agents.find((a) => a.demo);
  const receipt = await client.command({ id: 'b7c1f0c2-0f6e-4e55-9d3e-2f1f5f0f8a11', type: 'instruction.send', agentId: demo.id, mode: 'next_turn', text: 'Teste' });
  assert.equal(receipt.commandId, 'b7c1f0c2-0f6e-4e55-9d3e-2f1f5f0f8a11');
  assert.equal(receiptOutcome(receipt, demo).ok, true);

  for (const change of [{ access: 'edit' }, { access: 'run' }, { type: 'approval.decide' }, { type: 'session.interrupt' }]) {
    const error = await client.command({ id: 'pedido-000002', type: 'instruction.send', agentId: demo.id, mode: 'next_turn', text: 'Teste', ...change }).catch((e) => e);
    assert.deepEqual([error.code, error.status], ['refused', 403], JSON.stringify(change));
  }
  const offices = await fetch(`http://127.0.0.1:${hub.port}/api/offices`, { headers: { Origin: ORIGIN } });
  assert.equal(offices.status, 403, 'a extensão não lê nem altera escritórios');
});
