import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { startHub, tempDir, type TestHub } from './helpers.ts';
import { remotePort } from '../src/remote.ts';
import { findCloudflared } from '../src/tunnel.ts';

const hostname = 'teste-aioffice.trycloudflare.com';
const address = 'https://' + hostname;
const extension = 'chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc';
const local = (hub: TestHub, action: string, data = {}) =>
  hub.call('POST', '/api/remote/' + action, data, { Origin: 'http://127.0.0.1:' + hub.port });
const status = async (hub: TestHub) => (await hub.call('GET', '/api/remote/status')).body;
async function until(hub: TestHub, state: string) {
  for (let i = 0; i < 150; i++) {
    const current = await status(hub);
    if (current.state === state) return current;
    await wait(20);
  }
  assert.fail('O túnel não chegou a ' + state);
}

function mobile(hub: TestHub, path: string, body?: unknown, bearer?: string, host = hostname, origin = address) {
  return new Promise<{ status: number; text: string; policy?: string }>((ok, fail) => {
    const req = request({ hostname: '127.0.0.1', port: hub.remotePort, path, method: body ? 'POST' : 'GET',
      headers: { Host: host, Origin: origin, 'Content-Type': 'application/json', ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) } },
    res => {
      let text = '';
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => ok({ status: res.statusCode!, text, policy: String(res.headers['content-security-policy']) }));
    });
    req.on('error', fail);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}

test('remoto desligado por padrão, auto pede porta livre, ausência do programa não quebra a central', async () => {
  assert.equal(remotePort(), undefined);
  assert.equal(remotePort('auto'), 0);
  assert.equal(remotePort('65536'), undefined);
  const hub = await startHub();
  try {
    assert.equal((await status(hub)).available, false);
    assert.equal((await local(hub, 'start')).status, 404);
  } finally { await hub.close(); }
  const separate = await startHub({ remote: true });
  try {
    assert.equal((await status(separate)).state, 'off');
    assert.equal((await local(separate, 'start')).status, 503);
  } finally { await separate.close(); }
});

// Só o processo simulado abaixo. Jamais procurar cloudflared no ambiente do teste.
function fixture(script: string) {
  const dir = tempDir();
  const mobileDir = join(dir, 'mobile');
  const bin = join(dir, 'cloudflared');
  mkdirSync(mobileDir);
  writeFileSync(join(mobileDir, 'index.html'), '<script src="app.js"></script>');
  writeFileSync(join(mobileDir, 'app.js'), 'void 0');
  writeFileSync(bin, '#!' + process.execPath + '\n' + script, { mode: 0o700 });
  return { dir, mobileDir, bin };
}

test('túnel simulado: só a porta dos aparelhos, página isolada, parear, revogar e fechar', { skip: process.platform === 'win32' }, async () => {
  const f = fixture(`
    const fs = require('node:fs');
    fs.appendFileSync(__filename+'.args', JSON.stringify(process.argv.slice(2))+'\\n');
    console.error('https://errado.trycloudflare.com.example');
    process.stderr.write('| https://teste-aioffice.');
    setTimeout(()=>console.error('trycloudflare.com |'), 25);
    process.on('SIGTERM',()=>{ fs.writeFileSync(__filename+'.stopped','ok'); process.exit(0) });
    setInterval(()=>{},500);
  `);
  assert.equal(findCloudflared({ AIOFFICE_V3_CLOUDFLARED_BIN: f.bin }), f.bin);
  symlinkSync(f.bin, join(f.mobileDir, 'atalho.js'));
  const hub = await startHub({ remote: true, trustedOrigins: [extension], tunnel: f });
  try {
    assert.deepEqual(await status(hub), { available: true, state: 'off' });
    assert.equal((await mobile(hub, '/')).status, 403);
    assert.equal((await hub.call('POST', '/api/remote/start', {}, { Origin: extension })).status, 403);
    assert.equal((await hub.call('POST', '/api/remote/start', {})).status, 403);
    assert.equal((await hub.call('GET', '/api/remote/devices', undefined, { 'Sec-Fetch-Site': 'none' })).status, 403);
    assert.equal(existsSync(f.bin + '.args'), false);
    assert.equal((await local(hub, 'start', { port: hub.port })).body.state, 'starting');
    await local(hub, 'start');
    assert.equal((await until(hub, 'on')).url, address);
    const args = JSON.parse(readFileSync(f.bin + '.args', 'utf8'));
    assert.equal(args[args.indexOf('--url') + 1], 'http://127.0.0.1:' + hub.remotePort);
    assert.notEqual(hub.remotePort, hub.port);
    const page = await mobile(hub, '/');
    assert.equal(page.status, 200);
    assert.match(page.policy!, /frame-ancestors 'none'/);
    assert.equal((await mobile(hub, '/app.js')).text, 'void 0');
    assert.equal((await mobile(hub, '/atalho.js')).status, 404);
    assert.equal((await mobile(hub, '/app.js', undefined, undefined, 'outro.trycloudflare.com')).status, 403);
    assert.equal((await mobile(hub, '/api/agents')).status, 403);
    const invite = (await local(hub, 'invite', { level: 'view' })).body;
    const code = { code: invite.code };
    assert.equal((await mobile(hub, '/api/pair', code, undefined, hostname, extension)).status, 403);
    const pair = await mobile(hub, '/api/pair', code);
    assert.equal(pair.status, 201);
    const { token, id } = JSON.parse(pair.text);
    assert.equal((await mobile(hub, '/api/agents', undefined, token)).status, 200);
    for (const path of ['pty', 'remote/status', 'building', 'openbot/agents']) {
      assert.equal((await mobile(hub, '/api/' + path, undefined, token)).status, 403);
    }
    for (const path of ['remote/start', 'remote/stop', 'pty', 'agents/demo_ana/takeover']) {
      assert.equal((await mobile(hub, '/api/' + path, {}, token)).status, 403);
    }
    await local(hub, 'revoke', { id });
    assert.equal((await mobile(hub, '/api/agents', undefined, token)).status, 403);
    assert.equal((await local(hub, 'stop')).body.state, 'off');
    assert.equal((await mobile(hub, '/')).status, 403);
    for (let i = 0; i < 60 && !existsSync(f.bin + '.stopped'); i++) await wait(20);
    assert.ok(existsSync(f.bin + '.stopped'));
  } finally { await hub.close(); rmSync(f.dir, { recursive: true, force: true }); }
});

test('falha, prazo e cancelamento durante abertura deixam o endereço público inválido', { skip: process.platform === 'win32' }, async () => {
  for (const script of ["process.exit(1)", "console.log('https://fake.trycloudflare.com.bad'); setInterval(()=>{},100)"]) {
    const f = fixture(script);
    const hub = await startHub({ remote: true, tunnel: { ...f, timeoutMs: 180 } });
    try {
      await local(hub, 'start');
      assert.equal((await until(hub, 'error')).url, undefined);
      await local(hub, 'start');
      await local(hub, 'stop');
      await wait(220);
      assert.equal((await status(hub)).state, 'off');
    } finally { await hub.close(); rmSync(f.dir, { recursive: true, force: true }); }
  }
});

for (const end of ['fechamento', 'queda', 'reinício']) {
  test('pareamento temporário exige novo código após ' + end, { skip: process.platform === 'win32' }, async () => {
    // Repetir até o mesmo endereço: a autorização deve valer só durante a abertura atual.
    const f = fixture(`
      const fs = require('node:fs');
      if (!fs.existsSync(__filename+'.again')) {
        fs.writeFileSync(__filename+'.again','1');
        setInterval(() => { if (fs.existsSync(__filename+'.drop')) process.exit(1) }, 10);
      }
      console.error('${address}');
      setInterval(()=>{},500);
    `);
    const boot = () => startHub({ dataDir: f.dir, remote: true, tunnel: f });
    let hub = await boot();
    const open = async () => {
      await local(hub, 'start');
      assert.equal((await until(hub, 'on')).url, address);
    };
    const invite = async () => (await local(hub, 'invite', { level: 'view' })).body;
    const pair = async () => {
      const paired = await mobile(hub, '/api/pair', await invite());
      assert.equal(paired.status, 201);
      return JSON.parse(paired.text).token as string;
    };
    try {
      await open();
      const token = await pair();
      assert.equal((await mobile(hub, '/api/agents', undefined, token)).status, 200);
      const pending = await invite();
      if (end === 'queda') {
        writeFileSync(f.bin + '.drop', '1');
        await until(hub, 'error');
      } else if (end === 'reinício') {
        await hub.close();
        hub = await boot();
      } else {
        await local(hub, 'stop');
      }
      assert.equal((await mobile(hub, '/')).status, 403);
      await open();
      assert.equal((await mobile(hub, '/api/pair', pending)).status, 403);
      assert.equal((await mobile(hub, '/api/agents', undefined, token)).status, 403);
      assert.equal((await hub.call('GET', '/api/remote/devices')).body.devices.length, 0);
      assert.equal((await mobile(hub, '/api/agents', undefined, await pair())).status, 200);
    } finally { await hub.close(); rmSync(f.dir, { recursive: true, force: true }); }
  });
}

test('códigos e autorizações locais ficam separados do túnel', { skip: process.platform === 'win32' }, async () => {
  const f = fixture(`console.error('${address}'); setInterval(() => {}, 500)`);
  const hub = await startHub({ remote: true, tunnel: f });
  const host = '127.0.0.1:' + hub.remotePort;
  const direct = (path: string, body?: unknown, token?: string) => mobile(hub, path, body, token, host, 'http://' + host);
  const invite = async () => (await local(hub, 'invite', { level: 'view' })).body;
  try {
    const first = await invite();
    await local(hub, 'start');
    await until(hub, 'on');
    assert.equal((await mobile(hub, '/api/pair', first)).status, 403);
    const personal = await direct('/api/pair', first);
    assert.equal(personal.status, 201);
    const { token } = JSON.parse(personal.text);
    assert.equal((await mobile(hub, '/api/agents', undefined, token)).status, 403);
    const second = await invite();
    assert.equal((await direct('/api/pair', second)).status, 403);
    const paired = await mobile(hub, '/api/pair', second);
    assert.equal(paired.status, 201);
    assert.equal((await direct('/api/agents', undefined, JSON.parse(paired.text).token)).status, 403);
    await local(hub, 'stop');
    assert.equal((await direct('/api/agents', undefined, token)).status, 200);
    const list = (await hub.call('GET', '/api/remote/devices')).body.devices;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, JSON.parse(personal.text).id);
  } finally { await hub.close(); rmSync(f.dir, { recursive: true, force: true }); }
});
