import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTerminals, type Spawn } from '../src/pty/manager.ts';
import { parsePs, parseWindows, sameProcess } from '../src/pty/procinfo.ts';
import { claudeAgentId } from '../src/agents/claude-code.ts';
import { startHub, tempDir } from './helpers.ts';

const sessionId = '01234567-89ab-cdef-aaaa-012345678901';
const agentId = claudeAgentId(sessionId);
function fake() {
  const calls: Parameters<Spawn>[] = [];
  const writes: string[] = [];
  const sizes: number[][] = [];
  let output = (_: string) => {};
  let exit = (_: { exitCode: number }) => {};
  const spawn: Spawn = (...args) => {
    calls.push(args);
    return { pid: 912345, onData(cb) { output = cb; }, onExit(cb) { exit = cb; },
      write(data) { writes.push(data); }, resize(c, r) { sizes.push([c, r]); }, kill() { exit({ exitCode: 0 }); } };
  };
  return { spawn, calls, writes, sizes, emit: (s: string) => output(s) };
}

test('terminal desligado ou sem módulo nativo: central funciona e não anuncia pty', async () => {
  let imports = 0;
  for (const enabled of [false, true]) {
    const terminals = await createTerminals({ enabled, account: '.', bin: process.execPath, locate: () => undefined,
      load() { imports++; throw new Error(); } });
    const hub = await startHub({ terminals });
    try {
      assert.equal(imports, enabled ? 1 : 0);
      assert.equal((await hub.call('GET', '/api/pty')).body.status.enabled, false);
      assert.ok(!(await hub.call('GET', '/api/health')).body.features.includes('pty'));
      assert.equal((await hub.call('POST', '/api/pty', {}, { Origin: 'http://127.0.0.1:' + hub.port })).status, 503);
    } finally { await hub.close(); }
  }
});

test('terminal: só local, entrada, tamanho e reconexão com a tela reconstruída até a saída', { timeout: 8000 }, async () => {
  const child = fake();
  const terminals = await createTerminals({ enabled: true, account: '.', bin: process.execPath, locate: () => undefined, load: () => child.spawn });
  const extension = 'chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc';
  const hub = await startHub({ terminals, trustedOrigins: [extension], trustedPorts: [4851] });
  const Origin = 'http://127.0.0.1:' + hub.port;
  const post = (path: string, body = {}) => hub.call('POST', '/api/pty' + path, body, { Origin });
  try {
    assert.ok((await hub.call('GET', '/api/health')).body.features.includes('pty'));
    assert.equal((await hub.call('GET', '/api/pty', undefined, { 'Sec-Fetch-Site': 'none' })).status, 403);
    for (const origin of [extension, 'http://127.0.0.1:4851']) {
      assert.equal((await hub.call('GET', '/api/pty', undefined, { Origin: origin })).status, 403);
      assert.equal((await hub.call('POST', '/api/pty', { cwd: hub.dir }, { Origin: origin })).status, 403);
    }
    assert.equal((await hub.call('POST', '/api/pty', { cwd: hub.dir })).status, 403);
    assert.equal((await post('', { cwd: '.' })).status, 400);
    assert.equal((await post('', { cwd: hub.dir, cols: 1000 })).status, 400);
    const start = await post('', { cwd: hub.dir, args: ['ignored'] });
    assert.equal(start.status, 201);
    assert.equal(child.calls.length, 1);
    assert.deepEqual(child.calls[0]?.[1], []);
    const path = '/' + start.body.id;
    assert.equal((await post(path + '/input', { data: 'olá\r' })).status, 204);
    assert.deepEqual(child.writes, ['olá\r']);
    assert.equal((await post(path + '/resize', { cols: 80, rows: 25 })).status, 204);
    assert.deepEqual(child.sizes, [[80, 25]]);
    child.emit('antes');
    const url = Origin + '/api/pty' + path + '/stream';
    const first = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const reader = first.body!.getReader();
    let text = '';
    while (!text.includes('antes')) {
      const chunk = await reader.read();
      assert.ok(!chunk.done);
      text += Buffer.from(chunk.value).toString();
    }
    assert.match(text, /event: reset/);
    child.emit('depois');
    const { value } = await reader.read();
    assert.match(Buffer.from(value!).toString(), /event: data\ndata: "depois"/);
    await reader.cancel();
    assert.equal((await post(path + '/close')).status, 204);
    const last = await (await fetch(url, { signal: AbortSignal.timeout(3000) })).text();
    assert.match(last, /antesdepois/);
    assert.match(last, /event: exit\ndata: {"code":0}/);
    assert.equal((await post(path + '/input', { data: 'a' })).status, 409);
    assert.equal((await post(path + '/close')).status, 204);
    assert.deepEqual((await hub.call('GET', '/api/pty')).body.ptys, []);
  } finally { terminals.close(); await hub.close(); }
});

test('assumir e encerrar conferem sessão, pasta, processo e início de novo antes do sinal', async () => {
  const child = fake();
  const account = tempDir();
  const pid = 912346;
  const startedAt = Date.now();
  mkdirSync(join(account, 'sessions'));
  const file = join(account, 'sessions', pid + '.json');
  const save = (cwd: string) => writeFileSync(file, JSON.stringify({ sessionId, startedAt, cwd, pid }));
  let changed = true;
  let checks = 0;
  let running = true;
  const stopped: number[] = [];
  const terminals = await createTerminals({ enabled: true, account, bin: process.execPath, load: () => child.spawn,
    locate: () => ({ sessionId, cwd: account }), alive: () => running,
    inspect: async () => ({ name: 'claude', startMs: changed && ++checks === 2 ? startedAt + 1 : startedAt }),
    terminate: async id => { stopped.push(id); running = false; } });
  const hub = await startHub({ terminals });
  const post = (action: string, body = {}) => hub.call('POST', '/api/agents/' + agentId + '/' + action, body, { Origin: 'http://127.0.0.1:' + hub.port });
  try {
    assert.equal((await post('stop')).status, 409);
    save(join(account, 'outra'));
    assert.equal((await post('takeover')).status, 409);
    save(account);
    assert.equal((await post('takeover')).status, 409);
    assert.equal((await post('takeover', { rows: 1 })).status, 400);
    assert.deepEqual(stopped, []);
    changed = false;
    assert.equal((await post('takeover')).status, 201);
    assert.equal((await post('takeover')).status, 201);
    assert.equal(child.calls.length, 1);
    assert.deepEqual(child.calls[0]?.[1], ['--resume', sessionId]);
    assert.equal((await post('stop')).status, 204);
    running = true;
    assert.equal((await post('stop')).status, 204);
    assert.deepEqual(stopped, [pid, pid]);
    assert.equal(child.calls.length, 1);
  } finally { terminals.close(); await hub.close(); rmSync(account, { force: true, recursive: true }); }
});

test('identidade do processo em Windows e Unix', () => {
  const w = parseWindows('134360309381229341\r\nclaude\r\n')!;
  assert.ok(sameProcess({ procStart: w.fileTime }, w));
  assert.ok(!sameProcess({ procStart: '123' }, w));
  const unix = parsePs('Mon Oct 12 22:46:14 2026  /usr/bin/claude')!;
  assert.ok(!sameProcess({ startedAt: unix.startMs - 60000 }, unix));
  for (const name of ['bash', 'node', 'bun', '2.0.0-outro.exe.bin!']) {
    assert.ok(!sameProcess({ startedAt: unix.startMs }, { ...unix, name }));
  }
  assert.ok(sameProcess({ startedAt: unix.startMs }, { ...unix, name: 'node', claudeScript: true }));
});
