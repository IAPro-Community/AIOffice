import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backgroundIsCurrent, normalizeCursors, normalizeFeed, normalizeOfficeSnapshot, normalizeOfficeState } from '../office-state.js';

test('estado: só os quatro que o painel desenha', () => {
  for (const state of ['starting', 'ready', 'stopped', 'error']) assert.equal(normalizeOfficeState(state), state);
  assert.equal(normalizeOfficeState('connecting'), 'error');
});

test('retrato: guarda só o necessário e descarta o que veio torto', () => {
  const snapshot = normalizeOfficeSnapshot({
    rooms: [{ name: ' loja \n' }, { name: '' }, null],
    agents: [
      { id: 'cc_1', name: 'Claude', roomName: 'loja', status: 'waiting', provider: 'Claude Code', kind: 'sub', canMessage: true, seed: 42, copy: true, activity: 'Lendo\u0007 arquivo', segredo: 'não entra' },
      { id: '../etc', name: 'Caminho' },
      { id: 'cc_2', name: '' },
      { id: 'cc_3', name: 'Sem estado', status: 'voando', seed: -1, canMessage: 'sim' },
    ],
    accounts: [
      { id: 'q1', name: 'Pessoal', provider: 'claude-code', providerName: 'Claude Code', plan: 'Max', sessions: 2, usageStatus: 'ok', token: 'não entra',
        usage: { fetchedAt: 10, noQuota: true, windows: [{ kind: 'session', utilization: 140 }, { kind: 'session', utilization: 1 }, { kind: 'x', utilization: 1 }, { kind: 'week', utilization: 'muito' }, { kind: 'month', utilization: 5, resetsAt: 99 }] } },
      { name: 'sem id' },
      { id: 'q2' },
    ],
    meta: { terminal: true, messages: 'sim' },
  });
  assert.deepEqual(snapshot.rooms, [{ name: 'loja' }]);
  assert.deepEqual(snapshot.agents, [
    { id: 'cc_1', name: 'Claude', roomName: 'loja', status: 'waiting', provider: 'Claude Code', kind: 'sub', canMessage: true, seed: 42, copy: true, activity: 'Lendo arquivo' },
    { id: 'cc_3', name: 'Sem estado', roomName: '', status: 'offline', provider: '', kind: 'main', canMessage: false },
  ]);
  assert.deepEqual(snapshot.accounts, [
    { id: 'q1', name: 'Pessoal', sessions: 2, usageStatus: 'ok', provider: 'claude-code', providerName: 'Claude Code', plan: 'Max',
      usage: { fetchedAt: 10, windows: [{ kind: 'session', utilization: 100 }, { kind: 'month', utilization: 5, resetsAt: 99 }], noQuota: true } },
    { id: 'q2', name: 'Conta', sessions: 0, usageStatus: 'disabled' },
  ]);
  assert.deepEqual(snapshot.meta, { terminal: true, messages: false });
  assert.deepEqual(normalizeOfficeSnapshot(), { rooms: [], agents: [], accounts: [], meta: { terminal: false, messages: false } });
  assert.equal(normalizeOfficeSnapshot({ agents: Array.from({ length: 400 }, (_, i) => ({ id: `a${i}`, name: 'A' })) }).agents.length, 300);
});

test('feed: tipos conhecidos, sem repetição, do mais novo para o mais antigo', () => {
  const item = (id, at, kind = 'respond') => ({ id, agentId: 'cc_1', agentName: 'Claude', roomName: 'loja', activity: { kind, text: `t${at}`, at } });
  const feed = normalizeFeed([
    item('a', 10), item('b', 30), item('a', 99), item('c', 20, 'tipo-inventado'),
    { id: 'd', agentId: 'cc/1', activity: { kind: 'respond', at: 1 } },
    { ...item('e', 5), activity: { kind: 'error', text: 'x\ny', detail: ' d ', error: true, at: 5, extra: 1 } },
    { id: 'f', agentId: 'cc_1', activity: { kind: 'done', at: 1 } },
    null,
  ]);
  assert.deepEqual(feed.map((entry) => entry.id), ['b', 'a', 'e', 'f']);
  assert.deepEqual(feed[2].activity, { kind: 'error', text: 'x y', at: 5, detail: 'd', error: true });
  assert.equal(feed[3].agentName, 'Agente');
  assert.equal(normalizeFeed(Array.from({ length: 200 }, (_, i) => item(`i${i}`, i))).length, 80);
  assert.equal(normalizeFeed(Array.from({ length: 200 }, (_, i) => item(`i${i}`, i)), 5)[0].id, 'i199');
  assert.deepEqual(normalizeFeed('nada'), []);
});

test('cursores: só números inteiros de agentes com id válido', () => {
  assert.deepEqual(normalizeCursors({ cc_1: { seq: 4, at: 10 }, cc_2: { seq: 0 }, 'a/b': { seq: 1, at: 1 }, cc_3: { seq: -1 }, cc_4: { seq: 1.5 }, cc_5: null }), {
    cc_1: { seq: 4, at: 10 },
    cc_2: { seq: 0, at: 0 },
  });
  assert.deepEqual(normalizeCursors([{ seq: 1 }]), {});
  assert.deepEqual(normalizeCursors(null), {});
});

test('fundo antigo: só vale a resposta com a versão do manifesto', () => {
  assert.equal(backgroundIsCurrent({ build: '3.0.0', state: { state: 'ready' } }, '3.0.0'), true);
  // O fundo da 2.x responde sem a marca; o de outra versão responde com outro número.
  assert.equal(backgroundIsCurrent({ state: { state: 'ready' }, feed: [] }, '3.0.0'), false);
  assert.equal(backgroundIsCurrent({ ok: false, error: 'Ação desconhecida.' }, '3.0.0'), false);
  assert.equal(backgroundIsCurrent({ build: '3.0.0' }, '3.1.0'), false);
  assert.equal(backgroundIsCurrent({ build: 3 }, '3'), false);
  assert.equal(backgroundIsCurrent(undefined, '3.0.0'), false);
  assert.equal(backgroundIsCurrent(null, '3.0.0'), false);
});
