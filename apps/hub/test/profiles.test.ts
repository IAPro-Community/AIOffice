import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { claudeCodeAdapter } from '../src/agents/claude-code.ts';
import { codexAdapter, codexAgentId } from '../src/agents/codex.ts';
import { discoverProfiles, scoped } from '../src/profiles.ts';
import { readingFromClaudeJson } from '../src/quotas.ts';
import { catalog } from '../src/history/sessions.ts';
import { startHub, tempDir } from './helpers.ts';

const root = '12345678-1234-4000-8000-123456789012';
const child = '23456789-1234-4000-8000-123456789012';
const now = Date.now();
const timestamp = new Date(now).toISOString();
const row = (payload: object, type = 'event_msg') => JSON.stringify({ timestamp, type, payload }) + '\n';
const start = row({ type: 'exec_command_begin', command: ['/bin/bash', '-lc', 'npm test'], call_id: 'one' });
function folder(t: TestContext) {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function write(file: string, value: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, value);
  return file;
}
const fileOf = (dir: string, id: string) => join(dir, '2026', '12', '27', 'rollout-' + id + '.jsonl');

test('Codex informa o comando ativo e liga só o filho visível ao pai, mesmo com cabeçalho grande', async t => {
  const dir = folder(t);
  const parent = write(fileOf(dir, root), row({ id: root, cwd: '/loja' }, 'session_meta') + start);
  write(fileOf(dir, child), row({ id: child, long: 'a'.repeat(22000), source: { subagent: { thread_spawn: { parent_thread_id: root } } } }, 'session_meta')
    + ' '.repeat(1_100_000) + '\n' + row({ type: 'function_call', name: 'exec_command', call_id: 'two',
      arguments: JSON.stringify({ cmd: 'pytest Bearer aaaaaaaaaaaaaaaaaaaaaaaa' }) }, 'response_item'));
  write(fileOf(dir, '34567890-1234-4000-8000-123456789012'), row({ source: { subagent: 'review' } }, 'session_meta') + start);
  const adapter = codexAdapter({ dir, recentMs: 3600000, max: 10 });
  const h = await startHub({ adapters: [adapter], demoMode: 'never' });
  t.after(() => h.close());
  h.clock.now = now + 100;
  const list = async () => (await h.call('GET', '/api/agents')).body.agents;
  const agents = await list();
  assert.equal(agents.length, 2);
  assert.equal(agents[0].activityKind, 'shell');
  assert.equal(agents[0].activity, 'No terminal: npm test');
  assert.equal(agents[1].parentId, codexAgentId(root));
  assert.match(agents[1].activity, /pytest .*oculto/);
  assert.equal(adapter.locate?.(agents[1].id), undefined);
  assert.deepEqual(agents[1].capabilities, ['observe']);
  appendFileSync(parent, row({ type: 'exec_command_end', call_id: 'one', command: ['npm', 'test'], exit_code: 0 }));
  assert.notEqual((await list())[0].status, 'shell');
});

test('Perfis com a mesma sessão ficam separados também no histórico e na cota compartilhada', async t => {
  const home = folder(t);
  const claudeJson = join(home, '.claude.json');
  for (const [i, suffix] of ['', '-outro'].entries()) {
    const claude = join(home, '.claude' + suffix);
    write(join(claude, 'projects', 'loja', root + '.jsonl'), JSON.stringify({ type: 'user', timestamp, cwd: '/loja', message: { content: 'Pedido' } }) + '\n');
    write(i ? join(claude, '.claude.json') : claudeJson, JSON.stringify({ cachedUsageUtilization: {
      accountUuid: 'mesma-assinatura', fetchedAtMs: now, utilization: { five_hour: { utilization: 43 } } } }));
    write(fileOf(join(home, '.codex' + suffix, 'sessions'), root), start + row({ type: 'token_count',
      rate_limits: { primary: { window_minutes: 300, used_percent: 10 + i } } }));
  }
  const profiles = discoverProfiles({}, home, 'off');
  assert.equal(profiles.length, 4);
  const adapters = profiles.map(p => scoped((p.provider === 'codex' ? codexAdapter : claudeCodeAdapter)({ dir: p.dir, recentMs: 3600000, max: 10 }), p));
  const h = await startHub({ adapters, demoMode: 'never', quotas: { profiles, demo: 'never', claudeJson, claudeConfigDir: join(home, '.claude'), codexDir: join(home, '.codex', 'sessions') } });
  t.after(() => h.close());
  h.clock.now = now + 2000;
  const agents = (await h.call('GET', '/api/agents')).body.agents;
  const accounts = (await h.call('GET', '/api/quotas')).body.accounts;
  assert.equal(new Set(agents.map((a: any) => a.id)).size, 4);
  assert.equal(new Set(agents.map((a: any) => a.key.account)).size, 4);
  assert.equal(accounts.length, 3);
  assert.doesNotMatch(JSON.stringify(accounts), /mesma-assinatura|\.claude|\.codex/);
  for (const a of agents) {
    const linked = accounts.filter((q: any) => q.provider === a.provider && q.profiles?.includes(a.key.account));
    assert.equal(linked.length, 1);
    assert.equal(linked[0].windows[0].usedPercent, a.provider === 'codex' ? (a.key.account === 'Codex' ? 10 : 11) : 43);
    const browse = catalog({ profiles }, h.registry, 'UTC');
    const page = await browse(undefined, new URLSearchParams({ account: a.key.account }), h.clock.now);
    assert.ok(page.sessions);
    assert.equal(page.sessions.length, 1);
    assert.ok(page.sessions[0] && 'liveId' in page.sessions[0]);
    assert.equal(page.sessions[0].liveId, a.id);
    const closed = await browse(undefined, new URLSearchParams(), h.clock.now, true);
    assert.deepEqual(closed.sessions, []);
    await assert.rejects(browse(page.sessions[0].id, new URLSearchParams(), h.clock.now, true), { status: 404 });
  }
});

test('Desligar fontes prevalece sobre a descoberta, e caminhos repetidos entram uma vez', t => {
  const home = folder(t);
  const list = discoverProfiles({ AIOFFICE_V3_CLAUDE_DIR: 'off', HABBLAUD_CODEX_DIRS: home + ',' + home }, home, 'off');
  assert.equal(list.length, 1);
  assert.equal(list[0]?.provider, 'codex');
});

test('Uma troca de assinatura não atribui o cache do login anterior à conta nova', () => {
  assert.equal(readingFromClaudeJson({ oauthAccount: { accountUuid: 'nova' }, cachedUsageUtilization: {
    accountUuid: 'antiga', fetchedAtMs: now, utilization: { five_hour: { utilization: 88 } },
  } }, now), undefined);
});
