import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIVITY_KINDS } from '../activity-kinds.js';
import {
  buildSnapshot,
  canReceiveInstruction,
  feedActivity,
  feedItemId,
  instructionMode,
  kindFromTool,
  mapAccount,
  mapAgent,
  mapFeedItem,
  mapStatus,
  providerLabel,
  receiptOutcome,
  terminalEntry,
} from '../hub-map.js';
import { agent } from './fake-hub.mjs';

test('agente: estado, provedor, projeto e subagente no formato do painel', () => {
  const main = mapAgent(agent('cc_1', { status: 'waiting_user', waitingFor: 'Posso apagar?', activity: 'Pensando' }), { talk: true });
  assert.deepEqual(main, {
    id: 'cc_1', name: 'Claude · cc_1', roomName: 'loja', status: 'waiting', provider: 'Claude Code', kind: 'main', seed: 7,
    canMessage: true, copy: true, demo: false, activity: 'Posso apagar?',
  });
  const sub = mapAgent(agent('cc_2', { key: { provider: 'codex', account: 'a', agent: 'sub-1', session: 's' }, provider: 'codex', projectName: undefined }));
  assert.equal(sub.kind, 'sub');
  assert.equal(sub.provider, 'Codex');
  assert.equal(sub.roomName, '');
  assert.equal(mapAgent(agent('demo_ana', { demo: true })).provider, 'Demonstração');
  assert.equal(mapStatus('qualquer'), 'offline');
  assert.equal(providerLabel('novo-provedor'), 'novo-provedor');
  assert.equal(providerLabel(undefined), 'AIOffice');
});

test('instrução: só para agente real com entrega, e no momento certo', () => {
  assert.equal(canReceiveInstruction(agent('a'), true), true);
  assert.equal(canReceiveInstruction(agent('a'), false), false, 'central sem conversa');
  assert.equal(canReceiveInstruction(agent('a', { demo: true }), true), false, 'elenco de demonstração');
  assert.equal(canReceiveInstruction(agent('a', { delivery: undefined }), true), false, 'sem caminho de entrega');
  assert.equal(canReceiveInstruction(agent('a', { capabilities: ['observe'] }), true), false, 'só observação');
  assert.equal(instructionMode(agent('a', { status: 'idle' })), 'now');
  assert.equal(instructionMode(agent('a', { status: 'working' })), 'next_turn');
  assert.equal(instructionMode(agent('a', { status: 'shell' })), 'next_turn');
  assert.equal(instructionMode(agent('a', { status: 'idle', capabilities: ['observe', 'queue_next_turn'] })), 'next_turn');
  assert.equal(instructionMode(agent('a', { status: 'working', capabilities: ['observe', 'send_when_idle'] })), 'now');
});

test('cotas: janelas do protocolo, leitura antiga e conta sem número', () => {
  const account = mapAccount({
    id: 'q1', provider: 'claude-code', label: 'Pessoal', plan: 'Max', activity: { sessions: 2 }, state: 'ok', readAt: 1000, exhausted: true,
    windows: [{ kind: 'session', usedPercent: 40, resetsAt: 5000 }, { kind: 'week_fable', usedPercent: 12 }, { kind: 'inventada', usedPercent: 1 }, { kind: 'week', usedPercent: Number.NaN }],
  });
  assert.deepEqual(account, {
    id: 'q1', name: 'Pessoal', provider: 'claude-code', providerName: 'Claude Code', plan: 'Max', sessions: 2, usageStatus: 'ok',
    usage: { fetchedAt: 1000, noQuota: true, windows: [{ kind: 'session', utilization: 40, resetsAt: 5000 }, { kind: 'week_fable', utilization: 12 }] },
  });
  assert.equal(mapAccount({ id: 'q2', provider: 'codex', label: 'Time', state: 'stale', readAt: 1, windows: [] }).usageStatus, 'stale');
  const empty = mapAccount({ id: 'q3', provider: 'codex', label: 'Nova', state: 'unknown', readAt: 0, windows: [] });
  assert.equal(empty.usageStatus, 'disabled');
  assert.equal('usage' in empty, false);
});

test('retrato: salas pelos projetos e conversa só quando a central entrega', () => {
  const agents = [agent('a'), agent('b', { projectName: 'site' }), agent('c', { projectName: undefined })];
  const on = buildSnapshot(agents, [], ['talk']);
  assert.deepEqual(on.rooms, [{ name: 'loja' }, { name: 'site' }]);
  assert.deepEqual(on.meta, { terminal: true, messages: true });
  assert.ok(on.agents.every((a) => a.canMessage));
  const off = buildSnapshot(agents, undefined, ['building']);
  assert.equal(off.meta.messages, false);
  assert.ok(off.agents.every((a) => !a.canMessage));
  assert.deepEqual(buildSnapshot(undefined, undefined).agents, []);
});

test('feed: cada evento vira um tipo que o painel conhece, ou fica fora', () => {
  const cases = [
    [{ kind: 'message.user', text: 'Arruma o botão' }, 'prompt'],
    [{ kind: 'message.agent', text: 'Pronto' }, 'respond'],
    [{ kind: 'tool.call', tool: { name: 'Ler arquivo', summary: 'app.ts' } }, 'read'],
    [{ kind: 'tool.call', tool: { name: 'mcp__github__list' } }, 'mcp'],
    [{ kind: 'tool.call', tool: { name: 'Coisa nova' } }, 'other'],
    [{ kind: 'tool.result', tool: { name: 'Terminal', ok: false }, text: 'exit 1' }, 'error'],
    [{ kind: 'file.change', file: { path: '/x/app.ts', added: 3, removed: 1 } }, 'edit'],
    [{ kind: 'terminal', text: 'npm test' }, 'run'],
    [{ kind: 'approval.requested', text: 'rm -rf dist' }, 'ask'],
    [{ kind: 'approval.resolved' }, 'communicate'],
    [{ kind: 'command.receipt', receipt: { state: 'delivered' } }, 'communicate'],
    [{ kind: 'command.receipt', receipt: { state: 'failed', reason: 'sem programa' } }, 'error'],
    [{ kind: 'status', status: 'waiting_user', text: 'Qual pasta?' }, 'ask'],
    [{ kind: 'status', status: 'done' }, 'done'],
    [{ kind: 'error', text: 'Quebrou' }, 'error'],
  ];
  for (const [event, kind] of cases) {
    const activity = feedActivity(event);
    assert.equal(activity?.kind, kind, JSON.stringify(event));
    assert.ok(ACTIVITY_KINDS.includes(activity.kind));
    assert.ok(activity.text);
  }
  assert.equal(feedActivity({ kind: 'tool.result', tool: { name: 'Ler arquivo', ok: true } }), null);
  assert.equal(feedActivity({ kind: 'status', status: 'working' }), null);
  assert.equal(feedActivity({ kind: 'novidade' }), null);
  assert.equal(feedActivity({ kind: 'file.change', file: { path: '/x/app.ts', added: 3, removed: 1 } }).detail, 'app.ts +3 −1');
  assert.equal(feedActivity({ kind: 'command.receipt', receipt: { state: 'failed', reason: 'sem programa' } }).text, 'A instrução falhou: sem programa');
  assert.equal(kindFromTool('Bash'), 'run');
  assert.equal(kindFromTool(undefined), 'other');
});

test('feed: o mesmo evento relido tem o mesmo id, mesmo que a central recomece a contagem', () => {
  const who = agent('cc_1');
  const before = mapFeedItem(who, { seq: 40, at: 1000, kind: 'message.agent', text: 'pronto' });
  const reread = mapFeedItem(who, { seq: 3, at: 1000, kind: 'message.agent', text: 'pronto' });
  assert.equal(before.id, reread.id);
  assert.match(before.id, /^cc_1#1000#respond#[0-9a-z]+$/);
  const ids = new Set([
    before.id,
    mapFeedItem(who, { seq: 40, at: 1001, kind: 'message.agent', text: 'pronto' }).id,
    mapFeedItem(who, { seq: 40, at: 1000, kind: 'message.agent', text: 'pronto!' }).id,
    mapFeedItem(who, { seq: 40, at: 1000, kind: 'message.user', text: 'pronto' }).id,
    mapFeedItem(agent('cc_2'), { seq: 40, at: 1000, kind: 'message.agent', text: 'pronto' }).id,
    mapFeedItem(who, { seq: 40, at: 1000, kind: 'tool.call', tool: { name: 'Terminal', summary: 'ls' } }).id,
    mapFeedItem(who, { seq: 41, at: 1000, kind: 'tool.call', tool: { name: 'Terminal', summary: 'pwd' } }).id,
  ]);
  assert.equal(ids.size, 7, 'hora, texto, tipo, agente e detalhe distinguem os eventos');
  assert.equal(feedItemId('a', undefined, { kind: 'run', text: 'x' }).startsWith('a#0#run#'), true);
  assert.deepEqual(before, { id: before.id, agentId: 'cc_1', agentName: 'Claude · cc_1', roomName: 'loja', activity: { kind: 'respond', text: 'pronto', detail: undefined, at: 1000 } });
  assert.equal(mapFeedItem(who, { seq: 1.5, at: 1, kind: 'message.agent' }), null);
  assert.equal(mapFeedItem({}, { seq: 1, at: 1, kind: 'message.agent' }), null);
  assert.equal(mapFeedItem(who, { seq: 1, at: 1, kind: 'status', status: 'working' }), null);
});

test('conversa: o que aparece na janela do agente', () => {
  assert.deepEqual(terminalEntry({ kind: 'message.user', text: 'oi' }), { kind: 'user', text: 'oi' });
  assert.deepEqual(terminalEntry({ kind: 'message.agent', text: 'olá' }), { kind: 'assistant', text: 'olá' });
  assert.deepEqual(terminalEntry({ kind: 'tool.call', tool: { name: 'Terminal', summary: 'ls' } }), { kind: 'tool', title: 'Terminal', input: 'ls' });
  assert.deepEqual(terminalEntry({ kind: 'tool.result', tool: { ok: false } }), { kind: 'result', text: 'Falhou.', error: true });
  assert.deepEqual(terminalEntry({ kind: 'tool.result', tool: { ok: true }, text: 'ok' }), { kind: 'result', text: 'ok', error: false });
  assert.match(terminalEntry({ kind: 'approval.requested', text: 'apagar dist' }).text, /Responda na tela do AIOffice/);
  assert.equal(terminalEntry({ kind: 'command.receipt', receipt: { state: 'rejected' } }).error, true);
  assert.equal(terminalEntry({ kind: 'command.receipt', receipt: { state: 'failed', reason: 'O Claude Code encerrou sem responder (código 0).' } }).text, 'A instrução falhou: O Claude Code encerrou sem responder (código 0).');
  assert.equal(terminalEntry({ kind: 'status', status: 'idle' }), null);
  assert.equal(terminalEntry({ kind: 'message.agent', text: 'x'.repeat(9000) }).text.length, 8000);
});

test('recibo: frase para quem mandou a instrução', () => {
  const who = agent('cc_1');
  assert.deepEqual(receiptOutcome({ state: 'queued' }, who), { ok: true, message: 'Instrução na fila do agente.' });
  const copy = receiptOutcome({ state: 'delivered', continuedAs: 'cc_2' }, who);
  assert.equal(copy.ok, true);
  assert.equal(copy.continuedAs, 'cc_2');
  assert.match(copy.message, /conversa nova/);
  assert.deepEqual(receiptOutcome({ state: 'rejected', reason: 'Agente ocupado.' }, who), { ok: false, error: 'Agente ocupado.' });
  assert.equal(receiptOutcome({ state: 'failed' }, who).error, 'A instrução falhou');
  assert.equal(receiptOutcome(undefined, who).ok, false);
});
