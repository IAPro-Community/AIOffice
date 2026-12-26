import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AgentSnapshot, TimelineEvent } from '@aioffice3/protocol';
import { demoAdapter } from '../src/agents/demo.ts';
import type { Adapter, SourceAgent } from '../src/agents/types.ts';
import { createCommands } from '../src/commands.ts';
import { TIMELINE_KEEP, createRegistry } from '../src/registry.ts';
import { startHub, type TestHub } from './helpers.ts';

/** Agente real de mentira: só observação, como os adaptadores de verdade hoje. */
const watched: SourceAgent = {
  id: 'cc_teste', key: { provider: 'claude-code', account: 'default', agent: 'main', session: 's1' }, name: 'Claude · loja', provider: 'claude-code',
  projectId: 'p_abc', projectName: 'loja', status: 'working', activity: 'Pensando', capabilities: ['observe'], activeAt: 1,
};
const fake = (state: { agents: SourceAgent[]; events?: [string, Omit<TimelineEvent, 'seq' | 'agentId'>][] }): Adapter => ({
  name: 'claude-code',
  available: () => true,
  poll(_now, emit) {
    for (const [id, event] of state.events ?? []) emit(id, event);
    state.events = [];
    return state.agents;
  },
});

let hub: TestHub;
const source = { agents: [watched], events: [] as [string, Omit<TimelineEvent, 'seq' | 'agentId'>][] };
before(async () => {
  hub = await startHub({ adapters: [fake(source)], demoMode: 'always' });
});
after(() => hub.close());

test('lista: reais primeiro, demonstração marcada, versão só muda quando algo muda', async () => {
  const first = (await hub.call('GET', '/api/agents')).body;
  const agents: AgentSnapshot[] = first.agents;
  assert.equal(agents[0]?.id, 'cc_teste');
  assert.equal(agents[0]?.demo, undefined);
  assert.deepEqual(agents[0]?.capabilities, ['observe']);
  const cast = agents.filter((a) => a.demo);
  assert.equal(cast.length, 5);
  assert.ok(new Set(cast.map((a) => a.projectId).filter(Boolean)).size >= 2);
  assert.ok(cast.some((a) => !a.projectId && !a.projectName));
  for (const a of cast) assert.match(a.name, /\(demo\)/);
  for (const a of agents) {
    assert.ok(Number.isInteger(a.appearanceSeed));
    assert.ok(Number.isInteger(a.lastSeq));
  }
  const second = (await hub.call('GET', '/api/agents')).body;
  assert.equal(second.version, first.version);
  source.agents = [{ ...watched, status: 'waiting_user', waitingFor: 'Posso apagar a pasta?' }];
  hub.clock.now += 2000;
  const third = (await hub.call('GET', '/api/agents')).body;
  assert.ok(third.version > first.version);
  assert.equal(third.agents[0].status, 'waiting_user');
  assert.equal(third.agents[0].statusSince, hub.clock.now);
  assert.equal(third.agents[0].waitingFor, 'Posso apagar a pasta?');
});

test('linha do tempo: leitura incremental, limite e validação', async () => {
  source.events = Array.from({ length: 7 }, (_, i) => ['cc_teste', { kind: 'message.agent', at: hub.clock.now + i, text: `passo ${i + 1}` }]);
  hub.clock.now += 2000;
  const all = (await hub.call('GET', '/api/agents/cc_teste/timeline')).body;
  // 1 mudança de estado do teste anterior + 7 mensagens.
  assert.deepEqual(all.events.map((e: TimelineEvent) => e.seq), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(all.events[0].kind, 'status');
  assert.equal(all.next, 8);
  assert.equal(all.more, false);
  assert.equal(all.reset, undefined);

  const page = (await hub.call('GET', '/api/agents/cc_teste/timeline?after=2&limit=3')).body;
  assert.deepEqual(page.events.map((e: TimelineEvent) => e.seq), [3, 4, 5]);
  assert.equal(page.next, 5);
  assert.equal(page.more, true);
  const rest = (await hub.call('GET', `/api/agents/cc_teste/timeline?after=${page.next}`)).body;
  assert.deepEqual(rest.events.map((e: TimelineEvent) => e.seq), [6, 7, 8]);
  const none = (await hub.call('GET', '/api/agents/cc_teste/timeline?after=8')).body;
  assert.deepEqual(none, { events: [], next: 8, more: false });

  // A tela guardou uma posição que a central não tem (central reiniciada): manda recomeçar.
  const reset = (await hub.call('GET', '/api/agents/cc_teste/timeline?after=500')).body;
  assert.equal(reset.reset, true);
  assert.equal(reset.events[0].seq, 1);
  assert.equal(reset.next, 8);

  for (const query of ['after=-1', 'after=x', 'limit=0', 'limit=501', 'after=1.5']) {
    assert.equal((await hub.call('GET', `/api/agents/cc_teste/timeline?${query}`)).status, 400, query);
  }
  assert.equal((await hub.call('GET', '/api/agents/ninguem/timeline')).status, 404);
});

test('segredos são ocultados antes de entrar na linha do tempo', async () => {
  const secret = 'sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV';
  source.events = [
    ['cc_teste', { kind: 'terminal', at: hub.clock.now, text: `$ curl -H "Authorization: Bearer abcdef1234567890" https://x.test\nANTHROPIC_API_KEY=${secret}` }],
    ['cc_teste', { kind: 'tool.call', at: hub.clock.now, tool: { name: 'Abrir página', summary: 'https://joao:hunter2@banco.test/painel' } }],
    ['cc_teste', { kind: 'message.agent', at: hub.clock.now, text: 'Tudo certo, 42 testes passaram.' }],
  ];
  source.agents = [{ ...watched, activity: `Usando a chave ${secret}`, projectName: secret, key: { ...watched.key, session: secret } }];
  hub.clock.now += 2000;
  const agents = (await hub.call('GET', '/api/agents')).body.agents;
  const events: TimelineEvent[] = (await hub.call('GET', '/api/agents/cc_teste/timeline?after=8')).body.events;
  const wire = JSON.stringify([agents, events]);
  for (const leak of [secret, 'abcdef1234567890', 'hunter2']) assert.ok(!wire.includes(leak), leak);
  const [terminal, tool, plain] = events.filter((e) => e.kind !== 'status');
  assert.equal(terminal?.redacted, true);
  assert.equal(tool?.redacted, true);
  assert.equal(plain?.redacted, undefined);
  assert.equal(plain?.text, 'Tudo certo, 42 testes passaram.');
  assert.match(agents[0].activity, /\[oculto\]/);
});

test('linha do tempo guarda só os eventos mais recentes e avisa quem ficou para trás', () => {
  const state = { agents: [watched], events: [] as [string, Omit<TimelineEvent, 'seq' | 'agentId'>][] };
  const registry = createRegistry({ adapters: [fake(state)], demoMode: 'never', maxAgents: 5, minPollMs: 0 });
  state.events = Array.from({ length: TIMELINE_KEEP + 40 }, (_, i) => ['cc_teste', { kind: 'message.agent', at: i, text: `m${i + 1}` }]);
  registry.refresh(10);
  const head = registry.timeline('cc_teste', 0, 2);
  assert.deepEqual(head?.events.map((e) => e.seq), [41, 42]);
  assert.equal(head?.reset, undefined);
  const behind = registry.timeline('cc_teste', 10, 2);
  assert.equal(behind?.reset, true);
  assert.deepEqual(behind?.events.map((e) => e.seq), [41, 42]);
  const edge = registry.timeline('cc_teste', 40, 500);
  assert.equal(edge?.reset, undefined);
  assert.equal(edge?.events.length, 500);
  assert.equal(edge?.more, true);
  assert.equal(registry.list().agents[0]?.lastSeq, TIMELINE_KEEP + 40);
});

test('demonstração automática: só aparece quando não há agente real; teto de agentes reais', () => {
  const state = { agents: [] as SourceAgent[] };
  const registry = createRegistry({ adapters: [fake(state)], demo: demoAdapter(), demoMode: 'auto', maxAgents: 2, minPollMs: 0 });
  registry.refresh(1000);
  assert.equal(registry.list().agents.length, 5);
  assert.ok(registry.list().agents.every((a) => a.demo));
  assert.deepEqual(registry.adapters(), ['claude-code', 'demo']);
  state.agents = [1, 2, 3].map((n) => ({ ...watched, id: `cc_${n}`, name: 'OpenBot', projectName: `agente ${n}`, activeAt: n }));
  registry.refresh(2000);
  assert.deepEqual(registry.list().agents.map((a) => a.id), ['cc_3', 'cc_2']);
  // Nomes iguais ganham o projeto para dar para distinguir.
  assert.deepEqual(registry.list().agents.map((a) => a.name), ['OpenBot · agente 3', 'OpenBot · agente 2']);
  // Mesmo nome e mesmo projeto: o segundo ganha um número, sempre o mesmo agente.
  state.agents = [1, 2].map((n) => ({ ...watched, id: `cc_${n}`, name: 'OpenBot', projectName: 'loja', activeAt: n }));
  registry.refresh(4000);
  assert.deepEqual(registry.list().agents.map((a) => [a.id, a.name]), [['cc_2', 'OpenBot · loja (2)'], ['cc_1', 'OpenBot · loja']]);
  assert.deepEqual(registry.adapters(), ['claude-code']);
  const off = createRegistry({ adapters: [], demo: demoAdapter(), demoMode: 'never', maxAgents: 2 });
  off.refresh(1);
  assert.deepEqual(off.list().agents, []);
  assert.deepEqual(off.adapters(), []);
});

test('comando para agente real: recusado com motivo, e repetir devolve o mesmo recibo', async () => {
  source.agents = [watched];
  hub.clock.now += 2000;
  const command = { id: 'cmd-real-0001', type: 'instruction.send', agentId: 'cc_teste', mode: 'now', text: 'Pare e rode os testes.' };
  const first = await hub.call('POST', '/api/commands', command);
  assert.equal(first.status, 200);
  assert.equal(first.body.state, 'rejected');
  assert.match(first.body.reason, /só pode ser observado/);
  hub.clock.now += 5000;
  const again = await hub.call('POST', '/api/commands', { ...command, text: 'outro texto' });
  assert.deepEqual(again.body, first.body);
  assert.deepEqual((await hub.call('GET', '/api/commands/cmd-real-0001')).body, first.body);
  // A recusa fica registrada na linha do tempo; a instrução não vira fala do usuário.
  const events: TimelineEvent[] = (await hub.call('GET', '/api/agents/cc_teste/timeline?limit=500')).body.events;
  assert.equal(events.filter((e) => e.kind === 'command.receipt' && e.receipt?.commandId === 'cmd-real-0001').length, 1);
  assert.ok(!events.some((e) => e.kind === 'message.user' && e.text?.includes('rode os testes')));

  for (const type of ['session.interrupt', 'task.redirect', 'approval.decide']) {
    const res = await hub.call('POST', '/api/commands', {
      id: `cmd-real-${type.replace(".", "-")}`, type, agentId: 'cc_teste', text: 'x', bind: { requestId: 'r', actionHash: 'h', decision: 'approve' },
    });
    assert.equal(res.body.state, 'rejected', type);
  }
  const ghost = await hub.call('POST', '/api/commands', { ...command, id: 'cmd-fantasma', agentId: 'sumiu' });
  assert.equal(ghost.body.state, 'rejected');
  assert.equal((await hub.call('GET', '/api/commands/nunca-existiu')).status, 404);
});

test('comando para agente de demonstração: ciclo de recibos, marcado como simulação', async () => {
  const agents: AgentSnapshot[] = (await hub.call('GET', '/api/agents')).body.agents;
  const idle = agents.find((a) => a.demo && a.status !== 'working' && a.status !== 'shell');
  assert.ok(idle);
  const command = { id: 'cmd-demo-0001', type: 'instruction.send', agentId: idle.id, mode: 'next_turn', text: 'Revise o texto. token=abc123segredo' };
  const accepted = (await hub.call('POST', '/api/commands', command)).body;
  assert.equal(accepted.state, 'accepted');
  hub.clock.now += 700;
  assert.equal((await hub.call('GET', '/api/commands/cmd-demo-0001')).body.state, 'queued');
  hub.clock.now += 5000;
  const done = (await hub.call('GET', '/api/commands/cmd-demo-0001')).body;
  assert.equal(done.state, 'applied');
  assert.deepEqual(done.history.map((h: { state: string }) => h.state), ['accepted', 'queued', 'delivered', 'applied']);
  assert.match(done.reason, /Simulação/);
  assert.deepEqual((await hub.call('POST', '/api/commands', command)).body, done);

  const events: TimelineEvent[] = (await hub.call('GET', `/api/agents/${idle.id}/timeline?limit=500`)).body.events;
  const mine = events.filter((e) => e.receipt?.commandId === 'cmd-demo-0001').map((e) => e.receipt?.state);
  assert.deepEqual(mine, ['accepted', 'queued', 'delivered', 'applied']);
  const said = events.find((e) => e.kind === 'message.user' && e.text?.startsWith('Revise o texto'));
  assert.ok(said);
  assert.equal(said.redacted, true);
  assert.ok(!said.text?.includes('abc123segredo'));
  assert.deepEqual(events.map((e) => e.seq), events.map((_, i) => (events[0]?.seq ?? 1) + i));
});

test('comando mal formado é recusado sem virar recibo', async () => {
  const good = { id: 'cmd-formato-01', type: 'instruction.send', agentId: 'cc_teste', text: 'oi' };
  const bad: unknown[] = [
    { ...good, id: 'x' }, { ...good, id: 'com espaço!!' }, { ...good, type: 'apagar.tudo' }, { ...good, agentId: '' }, { ...good, mode: 'ontem' },
    { ...good, text: '   ' }, { ...good, text: 7 }, { ...good, refSeq: -2 }, { ...good, type: 'approval.decide' }, 'texto', null,
  ];
  for (const body of bad) assert.equal((await hub.call('POST', '/api/commands', body)).status, 400, JSON.stringify(body));
  assert.equal((await hub.call('GET', '/api/commands/cmd-formato-01')).status, 404);
  const big = await hub.call('POST', '/api/commands', { ...good, text: 'x'.repeat(70_000) });
  assert.equal(big.status, 413);
  assert.equal((await hub.call('POST', '/api/commands', good, { 'Content-Type': 'text/plain' })).status, 415);
});

test('recibos: quem tem capacidade parcial recebe o motivo certo', () => {
  const state = { agents: [{ ...watched, id: 'cc_fila', capabilities: ['observe', 'queue_next_turn'] as SourceAgent['capabilities'] }] };
  const registry = createRegistry({ adapters: [fake(state)], demoMode: 'never', maxAgents: 5, minPollMs: 0 });
  registry.refresh(1);
  const commands = createCommands(registry);
  const now = commands.submit({ id: 'cmd-parcial-1', type: 'instruction.send', agentId: 'cc_fila', mode: 'now', text: 'agora' }, 5);
  assert.equal(now.state, 'rejected');
  assert.match(now.reason ?? '', /próximo turno/);
  // Mesmo com a capacidade declarada, agente real não tem caminho de entrega: recusa, nunca finge.
  const later = commands.submit({ id: 'cmd-parcial-2', type: 'instruction.send', agentId: 'cc_fila', mode: 'next_turn', text: 'depois' }, 6);
  assert.equal(later.state, 'rejected');
  assert.deepEqual(later.history.map((h) => h.state), ['accepted', 'rejected']);
});

test('o recibo continua válido após mil comandos e a lista acompanha a sequência sem esperar nova leitura', () => {
  const registry = createRegistry({ adapters: [], demo: demoAdapter(), demoMode: 'always', maxAgents: 12 });
  registry.refresh(1);
  const { agents, version } = registry.list();
  const agent = agents.find((a) => a.status === 'idle')!;
  const commands = createCommands(registry);
  const command = { id: 'cmd-inicial', type: 'instruction.send', agentId: agent.id, mode: 'next_turn', text: 'oi' };
  assert.equal(commands.submit(command, 1).state, 'accepted');
  const receipt = commands.get(command.id, 4000);
  assert.equal(receipt?.state, 'applied');
  assert.ok(registry.list().version > version);
  const cursor = registry.timeline(agent.id, 0, 200)?.next;
  assert.equal(registry.get(agent.id)?.lastSeq, cursor);
  for (let i = 0; i < 1001; i++) {
    commands.submit({ ...command, agentId: 'ausente', id: 'outro-' + i }, 5000);
  }
  assert.deepEqual(commands.submit(command, 6000), receipt);
  assert.equal(registry.timeline(agent.id, 0, 200)?.next, cursor);
});
