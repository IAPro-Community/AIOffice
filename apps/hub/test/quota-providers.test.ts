import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, rmSync, writeFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { antigravitySource, parseUsage } from '../src/quota-antigravity.ts';
import { goSource } from '../src/quota-go.ts';
import { openCode, ompAccounts } from '../src/quota-local.ts';
import { createQuotas } from '../src/quotas.ts';
import { startHub, tempDir } from './helpers.ts';

const now = 1800000000000, hour = 3600000;
function temp(t: TestContext) {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const secret = 'privado@example.test';
const usage = JSON.stringify({ status: 'SUCCESS', num_turns: 0, response: secret, command: { name: 'usage', data: { groups: [
  { name: 'Gemini Models', buckets: [
    { window: 'weekly', remaining_fraction: 0.792, reset_time: new Date(now + hour).toISOString() },
    { window: '5h', remaining_fraction: 1, id: secret },
  ] },
  { name: 'Claude and GPT models', buckets: [
    { window: '5h', remaining_fraction: 0, reset_time: new Date(now + hour).toISOString() },
    { window: 'weekly', remaining_fraction: 1.1 },
  ] },
] } } });

test('Antigravity distingue os grupos, converte frações e não repassa texto da CLI', () => {
  const accounts = parseUsage(usage, now);
  assert.deepEqual(accounts.map(a => a.label), ['Antigravity · Gemini', 'Antigravity · Claude + GPT']);
  assert.deepEqual(accounts.map(a => a.windows.map(w => w.usedPercent)), [[20.8, 0], [100]]);
  assert.ok(!JSON.stringify(accounts).includes(secret));
  assert.deepEqual(parseUsage(usage.replace('SUCCESS', 'FAILED'), now), []);
  assert.deepEqual(parseUsage(usage.replace('"num_turns":0', '"num_turns":1'), now), []);
});

test('Antigravity compartilha a consulta, avisa falha e descarta números vencidos', async () => {
  let calls = 0;
  const read = antigravitySource(async () => { if (calls++) throw Error('offline'); return usage; }, () => now);
  assert.equal(read(now)[0]?.state, 'unknown');
  read(now);
  await setImmediate();
  assert.equal(read(now + 1000)[0]?.state, 'ok');
  assert.equal(calls, 1);
  read(now + hour / 5);
  await setImmediate();
  assert.equal(read(now + hour / 5)[0]?.state, 'stale');
  assert.equal(read(now + hour)[0]?.state, 'unknown');
  assert.equal(read(now + hour)[1]?.windows.length, 0);
});

test('OpenCode não duplica sessões migradas e separa consumo do saldo', async t => {
  const dir = temp(t), file = join(dir, 'open.db');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE session (id TEXT, tokens_input INTEGER, tokens_output INTEGER, time_updated INTEGER);
    CREATE TABLE session_v2 AS SELECT * FROM session;
    INSERT INTO session VALUES ('a',1,1,1),('b',12,7,2);
    INSERT INTO session_v2 VALUES ('a',15,5,3);`);
  db.close();
  const code = openCode(file);
  assert.deepEqual(code?.activity, { sessions: 2, input: 27, output: 12, lastAt: 3 });
  assert.deepEqual(code?.windows, []);
  assert.equal(code?.state, 'unknown');
  writeFileSync(join(dir,'one.json'), JSON.stringify({ provider: 'opencode', email: secret, readAt: now, windows: [
    { kind:'week', usedPercent: 20, resetsAt: now + hour, email: secret },
    { kind:'session', usedPercent: 44, resetsAt: now - 1 },
  ] }));
  writeFileSync(join(dir,'two.json'), '{');
  const hub = await startHub({ quotas: { demo: 'auto', opencodeDb: file, reportsDir: dir } });
  t.after(() => hub.close());
  const reply = await hub.call('GET', '/api/quotas');
  assert.equal(reply.body.accounts.length, 1);
  assert.deepEqual(reply.body.accounts[0].windows, [{ kind: 'week', usedPercent: 20, resetsAt: now + hour }]);
  assert.equal(reply.body.accounts[0].activity.sessions, 2);
  assert.ok(!JSON.stringify(reply.body).includes(secret));
});

test('OMP usa o último registro por período, descarta os vencidos e não revela contas', t => {
  const dir = temp(t), file = join(dir,'omp.db');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE usage_history(id INTEGER PRIMARY KEY, provider TEXT, account_key TEXT, label TEXT, window_label TEXT, used_fraction REAL, recorded_at INTEGER, resets_at INTEGER)');
  const insert = db.prepare("INSERT INTO usage_history VALUES (NULL, 'anthropic', ?, ?, '7 Day', ?, ?, ?)");
  insert.run(secret, 'Claude 7 Day', .8, now - 2000, now + hour);
  insert.run(secret, 'Claude 7 Day', .3, now - 1000, now + hour);
  insert.run(secret, 'Claude 7 Day (Fable)', 1, now, now + hour);
  insert.run('b', 'Claude 7 Day', .4, now - hour, now - 1);
  db.close();
  const rows = ompAccounts(file, now);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0]?.windows.map(w => [w.kind,w.usedPercent]), [['week_fable',100],['week',30]]);
  assert.ok(!JSON.stringify(rows).includes(secret));
});

test('OpenBot carrega apenas os perfis registrados, reconhece 30 dias e une o mesmo Claude', t => {
  const dir = temp(t);
  const sessions = join(dir,'provider-accounts','second','sessions','2027','01','15');
  const claude = join(dir,'provider-accounts','first');
  mkdirSync(sessions,{recursive:true}); mkdirSync(claude,{recursive:true});
  const base = join(dir,'.claude.json');
  const config = JSON.stringify({cachedUsageUtilization:{accountUuid:secret,fetchedAtMs:now,utilization:{seven_day:{utilization:22}}}});
  writeFileSync(base,config);
  writeFileSync(join(claude,'.claude.json'),config);
  writeFileSync(join(dir,'openbot-provider-accounts-v1.json'),JSON.stringify({accounts:[
    { id:'first',provider:'claude' }, { id:'second',provider:'codex' }, { id:'../unsafe',provider:'codex' }]}));
  const file = join(sessions,'session.jsonl');
  writeFileSync(file,JSON.stringify({timestamp:now,payload:{rate_limits:{primary:{window_minutes:43200,used_percent:10,resets_at:(now+hour)/1000}}}}));
  utimesSync(file,now/1000,now/1000);
  const result = createQuotas({demo:'auto',claudeJson:base,openbotDir:dir}).read(now);
  assert.equal(result.accounts.length,2);
  assert.equal(result.accounts[1]?.windows[0]?.kind,'month');
  assert.ok(!JSON.stringify(result).includes(secret));
});

test('OpenCode Go lê as três janelas sem repassar a chave, restringe o destino e descarta o período renovado', async t => {
  const file = join(temp(t), 'key');
  writeFileSync(file, secret);
  const window = (percent: number, ttl: number) => ({
    status: percent === 100 ? 'rate-limited' : 'ok', percent, resetsAt: new Date(now + ttl).toISOString(),
  });
  let valid = false;
  const go = goSource(file, async (url, init) => {
    valid = url === 'https://opencode.ai/inference/go/v1/usage' && init?.redirect === 'error' &&
      new Headers(init.headers).get('Authorization') === 'Bearer ' + secret;
    return Response.json({ email: secret, usage: {
      rolling: window(20, 1000), weekly: window(100, hour), monthly: window(75, hour * 24),
    } });
  }, () => now);
  const quotas = createQuotas({ go, demo: 'auto' });
  assert.equal(quotas.read(now).accounts[0]?.state, 'unknown');
  await t.waitFor(() => assert.equal(quotas.read(now).accounts[0]?.state, 'ok'));
  const result = quotas.read(now);
  assert.equal(valid, true);
  assert.equal(result.accounts.length, 1);
  assert.deepEqual(result.accounts[0]?.windows.map(w => [w.kind, w.usedPercent]), [['session',20],['week',100],['billing',75]]);
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(quotas.read(now + 1000).accounts[0]?.windows.length, 2);
});
