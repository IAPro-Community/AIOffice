/** Testes de compatibilidade com os formatos da 2.4.7, sem contas nem programas externos. */
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { claudeCodeAdapter } from '../src/agents/claude-code.ts';
import { codexAdapter } from '../src/agents/codex.ts';
import { antigravityAdapter, ompAdapter } from '../src/agents/observed.ts';
import { projectOf } from '../src/agents/project.ts';
import { createRegistry } from '../src/registry.ts';
import { startHub, tempDir } from './helpers.ts';

const uuid = '12345678-0123-4abc-9876-123456789abc';
const now = Date.now();
const iso = new Date(now).toISOString();
const home = (t: TestContext) => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, recentMs: 6 * 3600000, max: 12 };
};
const lines = (...rows: object[]) => rows.map(r => JSON.stringify(r) + '\n').join('');
function write(file: string, ...rows: object[]) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, lines(...rows));
}
const agFile = (dir: string, suffix = '', id = uuid) =>
  join(dir, 'antigravity' + suffix, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
const input = { type: 'USER_INPUT', created_at: now, content: 'Olá' };
const msg = (role: string, content: unknown, extra = {}) =>
  ({ type: 'message', timestamp: iso, message: { role, content, ...extra } });

test('OMP na API, com projeto, eventos sem duplicação, segredo oculto e envio recusado', async t => {
  const opt = home(t);
  const file = join(opt.dir, 'projeto', 'sessao.jsonl');
  const cwd = join(opt.dir, 'loja');
  write(file, { type: 'session', cwd }, { type: 'title_change', title: 'Conferência' },
    msg('user', '<system-reminder>privado</system-reminder>Teste Bearer abcdefghijklmnopqrstuvwxyz012345'),
    msg('assistant', [{ type: 'thinking', thinking: 'privado' }, { type: 'toolCall', name: 'bash', id: 'x', arguments: { command: 'privado' } }]),
    { type: 'custom', customType: 'tool_execution_start', data: { toolName: 'bash', toolCallId: 'x' } });
  const raw = readFileSync(file);
  const hub = await startHub({ adapters: [ompAdapter(opt)], demoMode: 'auto' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const list = async () => (await hub.call('GET', '/api/agents')).body.agents;
  const agents = await list();
  assert.equal(agents.length, 1);
  const a = agents[0];
  assert.equal(a.projectId, projectOf(cwd)?.projectId);
  assert.equal(a.name, 'OMP · Conferência');
  assert.equal(a.status, 'shell');
  assert.equal(a.activityKind, 'shell');
  assert.deepEqual(a.capabilities, ['observe']);
  assert.equal(a.lastCommand, undefined);
  const history = (await hub.call('GET', '/api/agents/' + a.id + '/timeline')).body;
  assert.deepEqual(history.events.map((e: { kind: string }) => e.kind), ['message.user', 'tool.call']);
  assert.doesNotMatch(JSON.stringify([history, a]), /privado|abcdefghi|sessao\.jsonl/);
  assert.deepEqual(await list(), agents);
  const reply = await hub.call('POST', '/api/commands', { id: 'cmd-omp-001', type: 'instruction.send', mode: 'now', text: 'Teste', agentId: a.id });
  assert.equal(reply.body.state, 'rejected');
  assert.match(reply.body.reason, /OMP/);
  assert.deepEqual(readFileSync(file), raw);
  appendFileSync(file, lines(msg('toolResult', 'privado', { toolCallId: 'x', isError: true }), msg('assistant', [{ type: 'text', text: 'Fim' }])));
  const [next] = await list();
  assert.equal(next.id, a.id);
  assert.equal(next.status, 'done');
  assert.equal(next.lastCommand.ok, false);
  assert.equal(next.lastCommand.at, now);
  assert.deepEqual((await list())[0].lastCommand, next.lastCommand);
});

test('OMP mantém o projeto com cabeçalho distante e só publica linhas completas', t => {
  const opt = home(t);
  const file = join(opt.dir, 'p', 's.jsonl');
  write(file, { type: 'session', cwd: '/docs/loja' }, { type: 'blob', data: 'a'.repeat(1100000) });
  appendFileSync(file, 'inválido\n' + JSON.stringify(msg('user', 'olá')));
  const reader = ompAdapter(opt);
  const texts: unknown[] = [];
  const poll = () => reader.poll(now, (_, e) => texts.push(e.text));
  assert.deepEqual(poll(), []);
  appendFileSync(file, '\n');
  assert.equal(poll()[0]?.projectName, 'loja');
  assert.equal(poll()[0]?.status, 'working');
  assert.deepEqual(texts, ['olá']);
  write(file, msg('assistant', 'Terminou'));
  assert.equal(poll()[0]?.projectName, undefined);
  assert.deepEqual(texts, ['olá', 'Terminou']);
});

test('Antigravity App, IDE e CLI com a mesma identificação ficam separados e não expõem argumentos', async t => {
  const opt = home(t);
  const cwd = join(opt.dir, 'loja');
  for (const suffix of ['', '-ide', '-cli']) {
    const args = { Cwd: cwd, command: 'privado', thinking: 'privado' };
    write(agFile(opt.dir, suffix), input, { type: 'PLANNER_RESPONSE', created_at: iso, status: 'RUNNING',
      content: 'Lendo', tool_calls: [{ name: 'run_command', args: suffix ? args : JSON.stringify(args) }] });
  }
  write(agFile(opt.dir, '', 'fora'), input);
  write(join(dirname(agFile(opt.dir)), 'outro.jsonl'), input);
  const hub = await startHub({ adapters: [antigravityAdapter(opt)], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const list = async () => (await hub.call('GET', '/api/agents')).body.agents;
  const agents = await list();
  assert.equal(new Set(agents.map((a: { id: string }) => a.id)).size, 3);
  assert.deepEqual(agents.map((a: { key: { account: string } }) => a.key.account).sort(), ['app', 'cli', 'ide']);
  for (const a of agents) {
    assert.equal(a.provider, 'antigravity');
    assert.equal(a.status, 'shell');
    assert.equal(a.projectName, 'loja');
    assert.deepEqual(a.capabilities, ['observe']);
    const history = (await hub.call('GET', '/api/agents/' + a.id + '/timeline')).body;
    assert.equal(history.events.length, 3);
    assert.doesNotMatch(JSON.stringify([a, history]), /privado|12345678-0123|transcript\.jsonl/);
  }
  appendFileSync(agFile(opt.dir), lines({ type: 'GENERIC', source: 'MODEL', status: 'DONE', created_at: iso, content: 'Fim' }));
  const [completed] = (await list()).filter((a: { status: string }) => a.status === 'done');
  assert.equal(completed.key.account, 'app');
  assert.equal(completed.lastCommand, undefined);
  hub.clock.now += 20 * 60_000;
  for (const a of await list()) assert.equal(a.status, 'idle');
});

test('Antigravity ignora conversas antigas e link trocado durante o intervalo entre varreduras', t => {
  const opt = home(t);
  const file = agFile(opt.dir);
  const old = agFile(opt.dir, '-cli');
  write(file, input);
  write(old, input);
  utimesSync(old, new Date(0), new Date(0));
  const reader = antigravityAdapter(opt);
  const poll = () => reader.poll(now, () => {});
  assert.equal(poll().length, 1);
  const dir = dirname(file);
  const moved = join(opt.dir, 'outro');
  renameSync(dir, moved);
  symlinkSync(moved, dir, 'junction');
  assert.equal(poll().length, 0);
});

test('Claude separa filhos comuns e de fluxo, conserva pai, projeto e resultado, sem terminal ou envio para o filho', async t => {
  const opt = home(t);
  const root = join(opt.dir, 'loja');
  const base = join(root, uuid, 'subagents');
  const tool = (name: string) => ({ type: 'tool_use', name, id: '1', input: {} });
  const child = (block: object, reason = 'tool_use') => ({
    sessionId: uuid, type: 'assistant', isSidechain: true, timestamp: iso, message: { content: [block], stop_reason: reason },
  });
  write(join(root, uuid + '.jsonl'), { type: 'user', cwd: '/docs/loja', timestamp: iso, message: { content: 'Pedido' } }, child(tool('Bash')));
  const file = join(base, 'agent-a.jsonl');
  write(file, child(tool('Bash')));
  write(join(base, 'workflows', 'run', 'agent-a.jsonl'), child(tool('Read')));
  write(join(base, 'workflows', 'run', 'journal.jsonl'), child(tool('Read')));
  const reader = claudeCodeAdapter({ ...opt, talk: { ready: () => true, access: () => ['talk'], running: () => false, originOf: () => undefined, asking: () => undefined } });
  const hub = await startHub({ adapters: [reader], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const list = async () => (await hub.call('GET', '/api/agents')).body.agents;
  const agents = await list();
  assert.equal(agents.length, 3);
  const [parent, ...children] = agents;
  assert.equal(parent.lastSeq, 1);
  assert.equal(parent.delivery.via, 'copy');
  assert.notEqual(children[0].id, children[1].id);
  for (const a of children) {
    assert.equal(a.parentId, parent.id);
    assert.equal(a.projectId, parent.projectId);
    assert.equal(a.continues, undefined);
    assert.equal(reader.locate?.(a.id), undefined);
    assert.deepEqual(a.capabilities, ['observe']);
  }
  assert.deepEqual(children.map((a: { activityKind: string }) => a.activityKind).sort(), ['read', 'shell']);
  appendFileSync(file, lines({ type: 'user', isSidechain: true, timestamp: iso, message: { content: [{ type: 'tool_result', tool_use_id: '1', is_error: false }] } },
    child({ type: 'text', text: 'Fim' }, 'end_turn')));
  const done = (await list()).find((a: { status: string }) => a.status === 'done');
  assert.equal(done.lastCommand.ok, true);
  assert.equal(done.lastCommand.seq, 2);
  hub.clock.now = Date.now() + 6100;
  assert.equal((await list()).length, 2);
  const small = createRegistry({ adapters: [reader], demoMode: 'never', maxAgents: 1 });
  small.refresh(now);
  assert.equal(small.list().agents[0]?.id, parent.id);
});

test('Codex sem código de saída não inventa falha e só publica resultado quando confirmado', async t => {
  const opt = home(t);
  const file = join(opt.dir, '2026', '12', '26', 'rollout-' + uuid + '.jsonl');
  const command = (exit_code?: number) => ({ type: 'event_msg', timestamp: iso, payload: { type: 'item_completed', item: { type: 'CommandExecution', exit_code } } });
  write(file, { type: 'event_msg', timestamp: iso, payload: { type: 'task_started' } }, command());
  const hub = await startHub({ adapters: [codexAdapter(opt)], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const list = async () => (await hub.call('GET', '/api/agents')).body.agents;
  assert.equal((await list())[0].lastCommand, undefined);
  appendFileSync(file, lines(command(1)));
  assert.equal((await list())[0].lastCommand.ok, false);
  appendFileSync(file, lines(command(0)));
  assert.equal((await list())[0].lastCommand.ok, true);
});

test('OMP recebe a chamada e o texto fora de ordem, sem perder o terminal nem inventar sucesso', async t => {
  const opt = home(t);
  const file = join(opt.dir, 'p', 'a.jsonl');
  write(file, { type: 'custom', customType: 'tool_execution_start', data: { toolName: 'bash', toolCallId: 'x' } },
    msg('assistant', [{ type: 'text', text: 'Vou testar' }, { type: 'toolCall', name: 'bash', id: 'x' }]));
  const hub = await startHub({ adapters: [ompAdapter(opt)], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const read = async () => (await hub.call('GET', '/api/agents')).body.agents[0];
  const first = await read();
  assert.equal(first.status, 'shell');
  assert.equal(first.lastSeq, 2);
  appendFileSync(file, lines(msg('toolResult', '', { toolCallId: 'x' })));
  assert.equal((await read()).lastCommand, undefined);
});
