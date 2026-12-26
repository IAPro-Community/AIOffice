import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHubClient } from '../hub-client.js';
import { FEED_PAGE, FIRST_TAIL, MAX_NOTIFY_PER_SYNC, openTerminal, pickNotifications, pollTerminal, sendInstruction, statusFromError, syncOnce } from '../hub-sync.js';
import { agent, fakeHub } from './fake-hub.mjs';

const T0 = 1_800_000_000_000;
const setup = (options) => {
  const hub = fakeHub(options);
  return { hub, client: createHubClient({ fetch: hub.fetch, port: hub.port }) };
};
const say = (hub, id, count, at, text = 'passo') => {
  for (let i = 0; i < count; i += 1) hub.add(id, { kind: 'message.agent', at: at + i, text: `${text} ${i + 1}` });
};
/** Lê de novo com o que a rodada anterior deixou, como o fundo da extensão faz. */
const again = (client, previous, now) => syncOnce({ client, cursors: previous.cursors, lastSyncAt: previous.syncedAt, now });

test('primeira leitura: mostra o fim da conversa de cada agente e não avisa nada', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1'), agent('cc_2', { projectName: 'site' })] });
  say(hub, 'cc_1', 30, T0 - 100_000);
  const result = await syncOnce({ client, now: T0 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.status, { state: 'ready', version: '3.0.0', port: 4850, features: ['building', 'quotas', 'talk'] });
  assert.equal(result.items.length, FIRST_TAIL);
  assert.equal(result.items[0].activity.text, 'passo 30', 'do mais novo para o mais antigo');
  assert.deepEqual(result.fresh, []);
  assert.deepEqual(result.cursors, { cc_1: { seq: 30, at: T0 - 100_000 + 29 }, cc_2: { seq: 0, at: 0 } });
  assert.equal(result.gap, false);
  assert.equal(result.syncedAt, T0);
  assert.equal(result.snapshot.agents.length, 2);
  assert.deepEqual(result.snapshot.rooms, [{ name: 'loja' }, { name: 'site' }]);
});

test('leituras seguintes: só o que entrou depois é novo, e nada repete', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1'), agent('cc_2')] });
  say(hub, 'cc_1', 3, T0 - 5000);
  const first = await syncOnce({ client, now: T0 });
  const quiet = await again(client, first, T0 + 4000);
  assert.deepEqual([quiet.items.length, quiet.fresh.length, quiet.gap], [0, 0, false]);
  assert.equal(hub.requests.filter((r) => r.path.includes('/timeline')).length, 1, 'agente parado não gera pedido');

  say(hub, 'cc_1', 2, T0 + 5000, 'novo');
  hub.add('cc_2', { kind: 'status', at: T0 + 6000, status: 'waiting_user', text: 'Qual pasta?' });
  const second = await again(client, quiet, T0 + 8000);
  assert.deepEqual(second.items.map((item) => item.activity.text), ['Esperando você', 'novo 2', 'novo 1']);
  assert.deepEqual([...second.fresh].sort(), second.items.map((item) => item.id).sort());
  assert.equal(second.gap, false);
  assert.deepEqual(second.cursors.cc_1, { seq: 5, at: T0 + 5001 });
  assert.deepEqual(second.cursors.cc_2, { seq: 1, at: T0 + 6000 });
});

test('agente que aparece depois: só o que é recente vira novidade', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1')] });
  const first = await syncOnce({ client, now: T0 });
  hub.agents.push(agent('cc_novo'));
  hub.add('cc_novo', { kind: 'message.user', at: T0 - 3_600_000, text: 'pedido de uma hora atrás' });
  hub.add('cc_novo', { kind: 'message.agent', at: T0 + 2000, text: 'resposta de agora' });
  const second = await again(client, first, T0 + 4000);
  assert.equal(second.items.length, 2);
  assert.deepEqual(second.fresh, [second.items[0].id]);
  assert.equal(second.items[0].activity.text, 'resposta de agora');
  assert.equal(second.gap, false, 'agente novo não é buraco no histórico');
});

test('central reiniciada: relê a mesma conversa com outra contagem e só o que veio depois é novo', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1')] });
  say(hub, 'cc_1', 10, T0 - 600_000);
  const first = await syncOnce({ client, now: T0 });
  const firstIds = first.items.map((item) => item.id);

  // A central reabre e relê só o fim da conversa: os mesmos eventos, com números menores.
  hub.restart();
  for (let i = 6; i < 10; i += 1) hub.add('cc_1', { kind: 'message.agent', at: T0 - 600_000 + i, text: `passo ${i + 1}` });
  const lower = await again(client, first, T0 + 4000);
  assert.equal(lower.gap, true);
  assert.deepEqual(lower.fresh, []);
  assert.equal(lower.items.length, 4);
  assert.ok(lower.items.every((item) => firstIds.includes(item.id)), 'evento relido mantém o id e não repete no feed');
  assert.deepEqual(lower.cursors.cc_1, { seq: 4, at: T0 - 600_000 + 9 });

  // Pior caso: depois do reinício a contagem já passou do ponto em que o painel tinha parado.
  hub.restart();
  say(hub, 'cc_1', 10, T0 - 600_000);
  hub.add('cc_1', { kind: 'message.user', at: T0 + 5000, text: 'pedido novo' });
  const higher = await again(client, lower, T0 + 8000);
  assert.equal(higher.gap, true, 'o evento de âncora não é mais o mesmo');
  assert.equal(higher.items.length, 8, 'relê a partir do ponto em que tinha parado');
  assert.deepEqual(higher.fresh, [higher.items[0].id]);
  assert.equal(higher.items[0].activity.text, 'pedido novo');

  say(hub, 'cc_1', 1, T0 + 9000, 'de verdade');
  const settled = await again(client, higher, T0 + 12_000);
  assert.equal(settled.gap, false);
  assert.deepEqual(settled.items.map((item) => item.activity.text), ['de verdade 1']);
  assert.equal(settled.fresh.length, 1);
});

test('muito tempo fechado: lê só a página mais recente e avisa o buraco', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1')] });
  say(hub, 'cc_1', 2, T0 - 1000);
  const first = await syncOnce({ client, now: T0 });
  say(hub, 'cc_1', 200, T0 + 1000);
  const second = await again(client, first, T0 + 900_000);
  assert.equal(second.gap, true);
  assert.equal(second.items.length, FEED_PAGE);
  assert.equal(second.cursors.cc_1.seq, 202);
  // O que entrou depois da última leitura é novo de verdade; quem segura a enxurrada é o filtro de notificações.
  assert.equal(second.fresh.length, FEED_PAGE);
  hub.add('cc_1', { kind: 'error', at: T0 + 2000, text: 'Quebrou' });
  const third = await again(client, { ...second, syncedAt: T0 }, T0 + 900_000);
  const shown = pickNotifications([...second.items, ...third.items], [...second.fresh, ...third.fresh], { lastSyncAt: T0, now: T0 + 900_000 });
  assert.deepEqual(shown.map((item) => item.activity.kind), ['error'], 'depois de um intervalo longo, só o que pede atenção');
});

test('demonstração: aparece no escritório e nunca no feed', async () => {
  const { hub, client } = setup({ agents: [agent('demo_ana', { demo: true })] });
  hub.add('demo_ana', { kind: 'message.agent', at: T0, text: 'encenação' });
  const result = await syncOnce({ client, now: T0 });
  assert.equal(result.snapshot.agents[0].demo, true);
  assert.equal(result.snapshot.agents[0].canMessage, false);
  assert.deepEqual([result.items, result.fresh, result.cursors], [[], [], {}]);
});

test('cotas e conversa seguem o que a central diz que tem', async () => {
  const accounts = [{ id: 'q1', provider: 'claude-code', label: 'Pessoal', state: 'ok', readAt: T0, windows: [{ kind: 'session', usedPercent: 30 }] }];
  const full = setup({ agents: [agent('cc_1')], accounts });
  const withQuotas = await syncOnce({ client: full.client, now: T0 });
  assert.equal(withQuotas.snapshot.accounts[0].usage.windows[0].utilization, 30);
  assert.equal(withQuotas.snapshot.meta.messages, true);

  const basic = setup({ agents: [agent('cc_1')], accounts, features: ['building'] });
  const without = await syncOnce({ client: basic.client, now: T0 });
  assert.deepEqual(without.snapshot.accounts, []);
  assert.equal(without.snapshot.meta.messages, false);
  assert.equal(basic.hub.requests.some((r) => r.path === '/api/quotas'), false);
});

test('falhas de leitura viram um estado que o painel sabe explicar', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1')] });
  hub.mode = 'down';
  assert.deepEqual((await syncOnce({ client })).status.errorCode, 'app-closed');
  assert.equal((await syncOnce({ client })).status.state, 'stopped');
  hub.mode = 'foreign';
  assert.equal((await syncOnce({ client })).status.errorCode, 'not-aioffice');
  hub.mode = 'refuse';
  assert.equal((await syncOnce({ client })).status.errorCode, 'refused');
  hub.mode = 'up';
  hub.version = '2.4.7';
  const old = await syncOnce({ client });
  assert.deepEqual([old.ok, old.status.state, old.status.errorCode, old.status.port], [false, 'error', 'app-old', 4850]);
  assert.equal(statusFromError(new Error('x'), 4850).errorCode, 'app-closed');
});

test('um agente que falha na leitura não derruba os outros', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1'), agent('cc_2')] });
  say(hub, 'cc_1', 2, T0);
  say(hub, 'cc_2', 2, T0);
  const broken = { ...client, timeline: (id, after, limit) => (id === 'cc_1' ? Promise.reject(new Error('quebrou')) : client.timeline(id, after, limit)) };
  const result = await syncOnce({ client: broken, now: T0 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.items.map((item) => item.agentId), ['cc_2', 'cc_2']);
  assert.deepEqual(Object.keys(result.cursors), ['cc_2']);
});

test('notificações: preferências, teto por rodada e só o que pede atenção depois de um intervalo', () => {
  const item = (id, kind, at) => ({ id, agentId: 'a', activity: { kind, text: id, at } });
  const items = [
    item('r1', 'respond', 10), item('r2', 'respond', 11), item('r3', 'respond', 12), item('r4', 'respond', 13),
    item('r5', 'respond', 14), item('r6', 'respond', 15), item('e1', 'error', 5), item('a1', 'ask', 1), item('d1', 'done', 2), item('velho', 'ask', 20),
  ];
  const fresh = items.map((entry) => entry.id).filter((id) => id !== 'velho');
  const normal = pickNotifications(items, fresh, { lastSyncAt: T0, now: T0 + 4000 });
  assert.equal(normal.length, MAX_NOTIFY_PER_SYNC);
  assert.deepEqual(normal.map((entry) => entry.id), ['a1', 'e1', 'd1', 'r6', 'r5', 'r4'], 'o que pede atenção vem primeiro');
  const recovering = pickNotifications(items, fresh, { lastSyncAt: T0, now: T0 + 10 * 60_000 });
  assert.deepEqual(recovering.map((entry) => entry.id), ['a1', 'e1', 'd1']);
  const muted = pickNotifications(items, fresh, { lastSyncAt: T0, now: T0 + 4000, allow: (entry) => entry.activity.kind !== 'ask' });
  assert.equal(muted.some((entry) => entry.id === 'a1'), false);
  assert.deepEqual(pickNotifications(items, []), []);
});

test('conversa do agente: abre no fim, continua de onde parou e percebe o reinício', async () => {
  const { hub, client } = setup({ agents: [agent('cc_1')] });
  say(hub, 'cc_1', 3, T0);
  hub.add('cc_1', { kind: 'status', at: T0 + 5, status: 'working' });
  const opened = await openTerminal(client, 'cc_1');
  assert.deepEqual(opened.entries.map((entry) => entry.text), ['passo 1', 'passo 2', 'passo 3']);
  assert.equal(opened.next, 4);
  assert.equal(opened.truncated, false);

  assert.deepEqual(await pollTerminal(client, 'cc_1', opened.next), { entries: [], next: 4 });
  hub.add('cc_1', { kind: 'message.user', at: T0 + 10, text: 'mais uma coisa' });
  assert.deepEqual(await pollTerminal(client, 'cc_1', opened.next), { entries: [{ kind: 'user', text: 'mais uma coisa' }], next: 5 });

  hub.restart();
  say(hub, 'cc_1', 1, T0 + 20);
  assert.deepEqual(await pollTerminal(client, 'cc_1', 5), { reset: true, entries: [], next: 5 });

  say(hub, 'cc_1', 400, T0 + 30);
  const long = await openTerminal(client, 'cc_1');
  assert.equal(long.entries.length, 200);
  assert.equal(long.truncated, true);
  await assert.rejects(openTerminal(client, 'sumiu'), /não está mais no AIOffice/);
});

test('instrução: conversa apenas, na hora certa, e a central é quem decide', async () => {
  const { hub, client } = setup({ agents: [agent('cc_livre'), agent('cc_ocupado', { status: 'working' }), agent('cc_mudo', { capabilities: ['observe'] }), agent('demo_ana', { demo: true })] });
  const sent = await sendInstruction(client, { requestId: 'pedido-000001', agentId: 'cc_livre', text: '  Arruma o botão  ' });
  assert.deepEqual(sent, { ok: true, message: 'Instrução recebida pelo AIOffice.' });
  assert.deepEqual(hub.commands[0], { id: 'pedido-000001', type: 'instruction.send', agentId: 'cc_livre', mode: 'now', text: 'Arruma o botão' });
  assert.equal('access' in hub.commands[0], false, 'a extensão nunca pede edição nem execução');

  await sendInstruction(client, { requestId: 'pedido-000002', agentId: 'cc_ocupado', text: 'depois disso, teste' });
  assert.equal(hub.commands[1].mode, 'next_turn');

  hub.receipt = (command) => ({ commandId: command.id, state: 'delivered', at: 2, continuedAs: 'cc_copia', history: [] });
  const copy = await sendInstruction(client, { requestId: 'pedido-000003', agentId: 'cc_livre', text: 'oi' });
  assert.equal(copy.continuedAs, 'cc_copia');
  hub.receipt = (command) => ({ commandId: command.id, state: 'rejected', at: 2, reason: 'Fila cheia.', history: [] });
  assert.deepEqual(await sendInstruction(client, { requestId: 'pedido-000004', agentId: 'cc_livre', text: 'oi' }), { ok: false, error: 'Fila cheia.' });

  const before = hub.commands.length;
  for (const [agentId, text, pattern] of [
    ['cc_livre', '   ', /Escreva a instrução/],
    ['cc_livre', 'x'.repeat(20_001), /longa demais/],
    ['sumiu', 'oi', /não está mais/],
    ['cc_mudo', 'oi', /não recebe instruções/],
    ['demo_ana', 'oi', /não recebe instruções/],
  ]) {
    const refused = await sendInstruction(client, { requestId: 'pedido-000005', agentId, text });
    assert.equal(refused.ok, false);
    assert.match(refused.error, pattern);
  }
  hub.features = ['building'];
  assert.match((await sendInstruction(client, { requestId: 'pedido-000006', agentId: 'cc_livre', text: 'oi' })).error, /não recebe instruções/);
  hub.mode = 'down';
  assert.match((await sendInstruction(client, { requestId: 'pedido-000007', agentId: 'cc_livre', text: 'oi' })).error, /não está aberto/);
  assert.equal(hub.commands.length, before, 'nada disso chega à central');
});
