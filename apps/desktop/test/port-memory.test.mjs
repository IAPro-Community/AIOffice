import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { canListen, HUB_HOST } from '../paths.mjs';
import {
  clearRun, dumpResult, dumpScript, placeResult, placeScript, readRun, readWindowPort, releasePreviousHub, runFile, stopAsked, stopFile,
  windowMove, windowPortFile, writeRun, writeWindowPort,
} from '../port-memory.mjs';

const NONCE = 'a'.repeat(32);
const temp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'aioffice-port-memory-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const listen = (port) => new Promise((resolve, reject) => {
  const server = createServer();
  server.once('error', reject).listen(port, HUB_HOST, () => resolve(server));
});
const close = (server) => new Promise((resolve) => server.close(resolve));
/** Uma janela de mentira: guarda como a de verdade e roda o texto que o aplicativo mandaria para a página. */
function fakePage(initial = {}, { full = [] } = {}) {
  const data = new Map(Object.entries(initial));
  const localStorage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { if (full.includes(k)) throw new Error('QuotaExceededError'); data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
  };
  return { data, run: (script) => new Function('localStorage', `return ${script};`)(localStorage) };
}

test('the hub started by the app leaves a notice that only it can clear', (t) => {
  const dir = temp(t);
  assert.equal(readRun(dir), undefined);
  writeRun(dir, { pid: 4321, port: 4850, nonce: NONCE });
  assert.deepEqual(readRun(dir), { pid: 4321, port: 4850, nonce: NONCE });
  assert.equal(stopAsked(dir, NONCE), false);
  writeFileSync(stopFile(dir), `${'b'.repeat(32)}\n`);
  assert.equal(stopAsked(dir, NONCE), false, 'a request with another password is not for this hub');
  clearRun(dir, 'b'.repeat(32));
  assert.ok(existsSync(runFile(dir)), 'another hub does not clear this notice');
  writeFileSync(stopFile(dir), `${NONCE}\n`);
  assert.equal(stopAsked(dir, NONCE), true);
  clearRun(dir, NONCE);
  assert.equal(existsSync(runFile(dir)), false);
  assert.equal(existsSync(stopFile(dir)), false);
  for (const bad of ['', 'x', '[]', '{"pid":1,"port":4850,"nonce":"' + NONCE + '"}', '{"pid":50,"port":0,"nonce":"' + NONCE + '"}', '{"pid":50,"port":4850,"nonce":"curta"}']) {
    writeFileSync(runFile(dir), bad);
    assert.equal(readRun(dir), undefined, bad);
  }
});

test('nothing left behind, an old notice and a port held by another program are told apart without touching anyone', async (t) => {
  const dir = temp(t);
  const never = () => { throw new Error('não devia perguntar'); };
  assert.deepEqual(await releasePreviousHub({ dataDir: dir, canListen: never, alive: never, answers: never }), { state: 'none' });

  writeRun(dir, { pid: 4321, port: 4850, nonce: NONCE });
  assert.equal((await releasePreviousHub({ dataDir: dir, canListen: never, alive: () => false, answers: never })).state, 'stale');
  assert.equal(existsSync(runFile(dir)), false, 'the notice of a hub that is gone is removed');

  writeRun(dir, { pid: 4321, port: 4850, nonce: NONCE });
  assert.equal((await releasePreviousHub({ dataDir: dir, canListen: async () => true, alive: () => true, answers: never })).state, 'stale');
  assert.equal(existsSync(runFile(dir)), false, 'a free port means nobody is holding it');

  writeRun(dir, { pid: 4321, port: 4850, nonce: NONCE });
  assert.deepEqual(await releasePreviousHub({ dataDir: dir, canListen: async () => false, alive: () => true, answers: async () => false }), { state: 'other', port: 4850 });
  assert.equal(existsSync(stopFile(dir)), false, 'no request is written when the port is not held by a hub');
});

test('a hub that does not leave in time is reported and the request is withdrawn', async (t) => {
  const dir = temp(t);
  writeRun(dir, { pid: 4321, port: 4850, nonce: NONCE });
  let asked = false;
  const result = await releasePreviousHub({
    dataDir: dir, alive: () => true, answers: async () => true, timeoutMs: 40, stepMs: 10, sleep: async () => undefined,
    canListen: async () => { asked ||= existsSync(stopFile(dir)); return false; },
  });
  assert.deepEqual(result, { state: 'stuck', port: 4850, pid: 4321 });
  assert.equal(asked, true, 'the request was written while waiting');
  assert.equal(existsSync(stopFile(dir)), false);
  assert.ok(existsSync(runFile(dir)));
});

test('a hub left behind by the app leaves when asked and gives the port back', async (t) => {
  const dir = temp(t);
  const probe = await listen(0);
  const { port } = probe.address();
  await close(probe);
  const entry = join(dir, 'central-de-mentira.mjs');
  writeFileSync(entry, `import { createServer } from 'node:http';\ncreateServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, name: 'aioffice-hub' })); }).listen(${port}, '127.0.0.1');\n`);
  const data = join(dir, 'office3');
  mkdirSync(data);
  const child = spawn(process.execPath, [fileURLToPath(new URL('../hub-service.mjs', import.meta.url)), entry], {
    env: { ...process.env, AIOFFICE_DESKTOP: '1', AIOFFICE_V3_DATA: data, AIOFFICE_V3_PORT: String(port) }, stdio: 'ignore',
  });
  const exited = new Promise((resolve) => child.once('exit', (code) => resolve(code)));
  t.after(() => { child.kill('SIGKILL'); });
  for (let i = 0; i < 100 && (!readRun(data) || await canListen(port)); i += 1) await new Promise((r) => setTimeout(r, 50));
  assert.equal(readRun(data)?.pid, child.pid);
  assert.equal(readRun(data)?.port, port);

  // Pedido com a senha errada: a central continua.
  writeFileSync(stopFile(data), `${'f'.repeat(32)}\n`);
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(child.exitCode, null);
  rmSync(stopFile(data));

  const result = await releasePreviousHub({ dataDir: data, canListen });
  assert.deepEqual(result, { state: 'released', port, pid: child.pid });
  assert.equal(await exited, 0, 'it leaves by itself, with a clean exit');
  assert.equal(existsSync(runFile(data)), false);
  assert.equal(existsSync(stopFile(data)), false);
  assert.equal(await canListen(port), true);
});

test('outside the app the hub service leaves no notice', async (t) => {
  const dir = temp(t);
  const entry = join(dir, 'nada.mjs');
  writeFileSync(entry, 'setTimeout(() => process.exit(0), 300);\n');
  const env = { ...process.env, AIOFFICE_V3_DATA: dir, AIOFFICE_V3_PORT: '4999' };
  delete env.AIOFFICE_DESKTOP;
  const child = spawn(process.execPath, [fileURLToPath(new URL('../hub-service.mjs', import.meta.url)), entry], { env, stdio: 'ignore' });
  assert.equal(await new Promise((resolve) => child.once('exit', resolve)), 0);
  assert.equal(existsSync(runFile(dir)), false);
});

test('the note of where the window kept its things survives only when it makes sense', (t) => {
  const dir = temp(t);
  assert.equal(readWindowPort(dir), undefined);
  writeWindowPort(dir, { port: 4850 });
  assert.equal(windowPortFile(dir), join(dir, 'office3', 'window-port.json'));
  assert.deepEqual(readWindowPort(dir), { port: 4850 });
  writeWindowPort(dir, { port: 4850, failedTo: 4852 });
  assert.deepEqual(readWindowPort(dir), { port: 4850, failedTo: 4852 });
  writeWindowPort(dir, { port: 4850, failedTo: 4850 });
  assert.deepEqual(readWindowPort(dir), { port: 4850 });
  for (const bad of ['', '{"port":"4850"}', '{"port":70000}', '[4850]', 'null']) {
    writeFileSync(windowPortFile(dir), bad);
    assert.equal(readWindowPort(dir), undefined, bad);
  }

  assert.deepEqual(windowMove(undefined, 4850), { mode: 'first' });
  assert.deepEqual(windowMove({ port: 4850 }, 4850), { mode: 'keep' });
  assert.deepEqual(windowMove({ port: 4850 }, 4852), { mode: 'mirror', from: 4850 });
  assert.deepEqual(windowMove({ port: 4850, failedTo: 4852 }, 4852), { mode: 'fill', from: 4850 });
  assert.deepEqual(windowMove({ port: 4850, failedTo: 4852 }, 4853), { mode: 'mirror', from: 4850 });
  assert.deepEqual(windowMove({ port: 4850, failedTo: 4852 }, 4850), { mode: 'keep' });
});

test('when the port changes the new address ends up equal to the last one, and only AIOffice keys are touched', () => {
  const old = fakePage({ 'aioffice3.wallets.v1': '{"v":1}', 'habblaud.rooms.order': '["p_1"]', 'aioffice-editor3d/cena': '{"sound":true}', 'aioffice.notify.enabled.v1': '1', 'de-outro-programa': 'x' });
  const values = dumpResult(old.run(dumpScript()));
  assert.deepEqual(Object.keys(values).sort(), ['aioffice-editor3d/cena', 'aioffice.notify.enabled.v1', 'aioffice3.wallets.v1', 'habblaud.rooms.order']);

  const fresh = fakePage({ 'aioffice3.wallets.v1': '{"v":0}', 'aioffice3.unsaved.v1': 'rascunho velho', 'habblaud.rooms.order': '["p_1"]', 'coisa-alheia': 'fica' });
  assert.deepEqual(placeResult(fresh.run(placeScript(values, 'mirror'))), { written: 3, removed: 1, failed: [] });
  assert.deepEqual(Object.fromEntries(fresh.data), { ...values, 'coisa-alheia': 'fica' });
  assert.equal(old.data.size, 5, 'the old address is only read');
});

test('after a failed move only what is missing comes in, and what does not fit is reported', () => {
  const values = { 'aioffice3.wallets.v1': '{"v":1}', 'habblaud.rooms.order': '["p_1"]', 'aioffice-building': 'grande' };
  const used = fakePage({ 'aioffice3.wallets.v1': '{"v":2}', 'aioffice3.unsaved.v1': 'rascunho de agora' }, { full: ['aioffice-building'] });
  assert.deepEqual(placeResult(used.run(placeScript(values, 'fill'))), { written: 1, removed: 0, failed: ['aioffice-building'] });
  assert.equal(used.data.get('aioffice3.wallets.v1'), '{"v":2}');
  assert.equal(used.data.get('aioffice3.unsaved.v1'), 'rascunho de agora');
  assert.equal(used.data.get('habblaud.rooms.order'), '["p_1"]');

  assert.deepEqual(dumpResult('não é json'), {});
  assert.deepEqual(dumpResult('[1]'), {});
  assert.deepEqual(dumpResult(JSON.stringify({ 'aioffice3.x': 1, outra: 'a', 'aioffice3.y': 'b' })), { 'aioffice3.y': 'b' });
  assert.deepEqual(placeResult('quebrado'), { written: 0, removed: 0, failed: ['?'] });
  // Um valor com aspas, barras e fim de linha chega inteiro.
  const odd = { 'aioffice3.claims.v1': 'a"b\\c\n</script>\u2028d' };
  const page = fakePage();
  page.run(placeScript(odd, 'mirror'));
  assert.equal(page.data.get('aioffice3.claims.v1'), odd['aioffice3.claims.v1']);
});
