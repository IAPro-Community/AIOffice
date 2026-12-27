/** Saídas fictícias no formato da 2.4.7. Nenhum comando é executado. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { claudeCodeAdapter } from '../src/agents/claude-code.ts';
import { codexAdapter } from '../src/agents/codex.ts';
import { detectGitHubResult, githubCallOf } from '../src/agents/github.ts';
import { startHub, tempDir } from './helpers.ts';

function result(command: string, content: string, isError = false) {
  const call = githubCallOf('Bash', { command });
  return call && detectGitHubResult(call, { content, isError, tur: {} })?.kind;
}
const url = 'https://github.com/exemplo/loja/pull/15';
const push = 'To github.com:exemplo/loja.git\n   1a2b3c4..5d6e7f8  main -> main\n';
test('GitHub da 2.x reconhece sinais confirmados, inclusive operações por conector', () => {
  assert.equal(result('git push', push), 'push');
  assert.equal(result('git push && gh pr create', push + url), 'pr_opened');
  assert.equal(result('gh pr merge 15', ''), 'pr_merged');
  assert.equal(result('gh release create v1', 'https://github.com/exemplo/loja/releases/tag/v1'), 'release');
  assert.equal(result('gh run watch 123', '✓ main CI · 123'), 'ci_passed');
  assert.equal(result('gh pr checks', 'build\tfail\t1s\tlink\n', true), 'ci_failed');
  const call = githubCallOf('mcp__github__merge_pull_request', { pullNumber: 15 });
  assert.ok(call);
  assert.equal(detectGitHubResult(call, { content: '{"merged":true}', tur: {}, isError: false })?.kind, 'pr_merged');
});

test('GitHub ignora simulação, texto citado, recusa e resultado pendente', () => {
  assert.equal(result('git push --dry-run', push), undefined);
  assert.equal(result('echo "gh pr create"', url), undefined);
  assert.equal(result('cat <<EOF\ngh pr create\nEOF', url), undefined);
  assert.equal(result('gh pr create', url, true), undefined);
  assert.equal(result('gh pr merge --auto 15', ''), undefined);
  assert.equal(result('gh pr checks', 'build\tpending\t1s\tlink\n', true), undefined);
  assert.equal(result('gh run watch 123 --exit-status', 'Recusado', true), undefined);
});

const lines = (...rows: object[]) => rows.map(row => JSON.stringify(row) + '\n').join('');
const now = Date.now();
const timestamp = new Date(now).toISOString();
const opts = { max: 12, recentMs: 6 * 3600_000 };

test('Claude com duas sessões do mesmo projeto, sem festa ao abrir e um único sinal ao vivo por projeto', async t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const files = ['a', 'b', 'c'].map((id, n) => {
    const cwd = n === 2 ? '/demo/Outro' : '/demo/Loja';
    mkdirSync(join(dir, 'demo'), { recursive: true });
    const file = join(dir, 'demo', id.repeat(12) + '.jsonl');
    writeFileSync(file, lines({ type: 'user', cwd, timestamp, message: { content: 'Teste' } }));
    return file;
  });
  function event(id: string, number: number) {
    return lines(
      { timestamp, type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'gh pr create' } }] } },
      { timestamp, type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: url.replace('15', String(number)) }] } });
  }
  for (const f of files) appendFileSync(f, event('1', 13));
  const hub = await startHub({ adapters: [claudeCodeAdapter({ dir, ...opts })], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now + 100;
  type Agent = { id: string; projectId: string; githubEvent?: { seq: number; at: number; kind: string } };
  const list = async (): Promise<Agent[]> => (await hub.call('GET', '/api/agents')).body.agents;
  const first = await list();
  assert.equal(first.length, 3);
  assert.ok(first.every(a => !a.githubEvent));
  for (const f of files) appendFileSync(f, event('2', 15));
  const live = (await list()).filter(a => a.githubEvent);
  assert.equal(live.length, 2);
  assert.equal(new Set(live.map(a => a.projectId)).size, 2);
  for (const a of live) {
    assert.deepEqual(a.githubEvent, { kind: 'pr_opened', seq: 5, at: now });
    const timeline = await hub.call('GET', '/api/agents/' + a.id + '/timeline');
    assert.doesNotMatch(JSON.stringify([a, timeline.body]), /github\.com|exemplo\/loja/);
  }
  hub.clock.now += 65_000;
  assert.ok((await list()).every(a => !a.githubEvent));
});

test('Codex distingue alarme, recuperação e nova falha no mesmo minuto', async t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const folder = join(dir, '2026', '12', '26');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'rollout-12345678-0123-4abc-9876-123456789abc.jsonl');
  writeFileSync(file, lines({ type: 'session_meta', payload: { cwd: '/demo/loja' } }, { type: 'event_msg', timestamp, payload: { type: 'task_started' } }));
  const hub = await startHub({ adapters: [codexAdapter({ dir, ...opts })], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const read = async () => (await hub.call('GET', '/api/agents')).body.agents[0].githubEvent;
  assert.equal(await read(), undefined);
  for (const exit of [1, 0, 1]) {
    const item = { type: 'CommandExecution', command: ['bash', '-lc', 'gh run watch 123 --exit-status'], exit_code: exit,
      aggregated_output: (exit ? 'X' : '✓') + ' main CI · 123' };
    appendFileSync(file, lines({ type: 'event_msg', timestamp, payload: { type: 'item_completed', item } }));
    assert.equal((await read()).kind, exit ? 'ci_failed' : 'ci_passed');
  }
});

test('Claude só conclui o comando em segundo plano ao receber o aviso certo, uma vez', async t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  mkdirSync(join(dir, 'demo'));
  const file = join(dir, 'demo', 'job-sample-1111.jsonl');
  writeFileSync(file, lines({ type: 'user', cwd: '/demo/Loja', timestamp, message: { content: 'Teste' } }));
  const hub = await startHub({ adapters: [claudeCodeAdapter({ dir, ...opts })], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now + 100;
  const read = async () => (await hub.call('GET', '/api/agents')).body.agents[0];
  await read();
  const notice = '<task-notification><tool-use-id>gh1</tool-use-id><task-id>job-1</task-id><status>failed</status><summary>exit code 1</summary></task-notification>';
  appendFileSync(file, lines(
    { type: 'assistant', timestamp, message: { content: [{ type: 'tool_use', name: 'Bash', id: 'gh1', input: { command: 'gh run watch 123 --exit-status' } }] } },
    { type: 'user', timestamp, toolUseResult: { backgroundTaskId: 'job-1' }, message: { content: [{ type: 'tool_result', tool_use_id: 'gh1', content: '' }] } },
    { type: 'assistant', timestamp, message: { content: [], stop_reason: 'end_turn' } },
    { type: 'queue-operation', operation: 'enqueue', timestamp, content: notice.replace('job-1', 'job-2') }));
  const pending = await read();
  assert.equal(pending.status, 'shell');
  assert.equal(pending.lastCommand, undefined);
  assert.equal(pending.githubEvent, undefined);
  hub.clock.now = now + 15_000;
  appendFileSync(file, lines({ type: 'queue-operation', operation: 'enqueue', timestamp: new Date(hub.clock.now).toISOString(), content: notice }));
  const finished = await read();
  assert.equal(finished.status, 'done');
  assert.equal(finished.lastCommand.ok, false);
  assert.equal(finished.lastCommand.durationMs, 15_000);
  assert.equal(finished.githubEvent.kind, 'ci_failed');
  appendFileSync(file, lines(
    { type: 'attachment', timestamp, attachment: { type: 'queued_command', prompt: notice } },
    { type: 'user', timestamp, message: { content: notice } }));
  assert.deepEqual(await read(), finished);
});

test('Codex aceita o formato antigo e ignora a duplicata da mesma execução no formato atual', async t => {
  const dir = tempDir();
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const folder = join(dir, '2026', '12', '26');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'rollout-sample.jsonl');
  writeFileSync(file, lines({ type: 'session_meta', payload: { cwd: '/demo/loja' } },
    { type: 'event_msg', timestamp, payload: { type: 'task_started' } }));
  const hub = await startHub({ adapters: [codexAdapter({ dir, ...opts })], demoMode: 'never' });
  t.after(() => hub.close());
  hub.clock.now = now;
  const read = async () => (await hub.call('GET', '/api/agents')).body.agents[0];
  await read();
  const command = { command: 'gh pr create', exit_code: 0 };
  appendFileSync(file, lines({ type: 'event_msg', timestamp, payload: {
    ...command, type: 'exec_command_end', call_id: 'op1', formatted_output: url,
  } }));
  const old = await read();
  assert.equal(old.githubEvent.kind, 'pr_opened');
  assert.equal(old.lastCommand.ok, true);
  appendFileSync(file, lines({ type: 'event_msg', timestamp, payload: { type: 'item_completed',
    item: { ...command, type: 'CommandExecution', id: 'op1', aggregated_output: url } } }));
  assert.deepEqual(await read(), old);
});
