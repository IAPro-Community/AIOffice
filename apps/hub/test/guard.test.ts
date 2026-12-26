import { extensionOrigins } from '../src/app.ts';
import { createLive } from '../src/live.ts';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { startHub, tempDir, type TestHub } from './helpers.ts';

let hub: TestHub;
const site = tempDir();
before(async () => {
  mkdirSync(join(site, 'assets'));
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>tela</title>');
  writeFileSync(join(site, 'assets', 'app.js'), 'console.log(1)');
  hub = await startHub({ staticDir: site, trustedPorts: [4851] });
});
after(async () => {
  await hub.close();
  rmSync(site, { recursive: true, force: true });
});

test('Host: só nomes locais na porta da central', async () => {
  for (const host of [`127.0.0.1:${hub.port}`, `localhost:${hub.port}`]) {
    assert.equal((await hub.call('GET', '/api/health', undefined, { Host: host })).status, 200, host);
  }
  for (const host of ['evil.example', `evil.example:${hub.port}`, '127.0.0.1:9999', '127.0.0.1', `192.168.0.10:${hub.port}`, `127.0.0.1.evil.example:${hub.port}`]) {
    const res = await hub.call('GET', '/api/health', undefined, { Host: host });
    assert.equal(res.status, 403, host);
    assert.equal(typeof res.body.error, 'string');
  }
});

test('Origin: só a própria tela; outro site é recusado antes de qualquer gravação', async () => {
  const ok = [`http://127.0.0.1:${hub.port}`, `http://localhost:${hub.port}`, 'http://127.0.0.1:4851', 'http://localhost:4851'];
  for (const origin of ok) assert.equal((await hub.call('GET', '/api/offices', undefined, { Origin: origin })).status, 200, origin);
  for (const origin of ['https://evil.example', 'null', `https://127.0.0.1:${hub.port}`, 'http://127.0.0.1:9999', `http://127.0.0.1:${hub.port}.evil.example`]) {
    const res = await hub.call('PUT', '/api/offices/invadido', { name: 'X', baseRevision: 0, doc: {} }, { Origin: origin });
    assert.equal(res.status, 403, origin);
  }
  const cross = await hub.call('PUT', '/api/offices/invadido', { name: 'X', baseRevision: 0, doc: {} }, { 'Sec-Fetch-Site': 'cross-site' });
  assert.equal(cross.status, 403);
  assert.deepEqual((await hub.call('GET', '/api/offices')).body.offices, []);
});

test('a porta da tela vale para Origin, nunca para Host', async () => {
  for (const host of ['localhost:4851', '127.0.0.1:4851']) {
    const path = '/api/offices/origem';
    const body = { name: 'Teste', baseRevision: 0, doc: {} };
    assert.equal((await hub.call('PUT', path, body, { Host: host })).status, 403);
    const headers = { Origin: 'http://' + host, 'Content-Type': 'application/json; charset=utf-8' };
    assert.equal((await hub.call('PUT', path, body, headers)).status, 200);
    assert.equal((await hub.call('DELETE', path, undefined, headers)).status, 200);
  }
});

test('escritas exigem tipo JSON exato, inclusive ao apagar sem corpo', async () => {
  const path = '/api/offices/tipo';
  const body = { name: 'Teste', baseRevision: 0, doc: {} };
  const wrong = { 'Content-Type': 'application/jsonp' };
  assert.equal((await hub.call('PUT', path, body, wrong)).status, 415);
  assert.equal((await hub.call('POST', '/api/commands', {}, wrong)).status, 415);
  assert.equal((await hub.call('PUT', path, body)).status, 200);
  assert.equal((await hub.call('DELETE', path)).status, 415);
  assert.equal((await hub.call('DELETE', path, {}, wrong)).status, 415);
  assert.equal((await hub.call('DELETE', path, {}, { Origin: 'null' })).status, 403);
  assert.equal((await hub.call('GET', path)).status, 200);
  assert.equal((await hub.call('DELETE', path, {})).status, 200);
});

test('respostas não liberam outros sites e não ficam em cache', async () => {
  const res = await hub.call('GET', '/api/agents', undefined, { Origin: `http://127.0.0.1:${hub.port}` });
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
});

test('endereços desconhecidos e métodos errados', async () => {
  assert.equal((await hub.call('GET', '/api/nada')).status, 404);
  assert.equal((await hub.call('GET', '/api')).status, 404);
  assert.equal((await hub.call('POST', '/api/health', {})).status, 405);
  assert.equal((await hub.call('GET', '/api/agents/%E0%A4%A/timeline')).status, 400);
});

test('tela montada: serve arquivos, cai na tela para rotas e não sai da pasta', async () => {
  const home = await hub.call('GET', '/');
  assert.equal(home.status, 200);
  assert.match(String(home.headers['content-type']), /text\/html/);
  assert.match(home.body, /tela/);
  const js = await hub.call('GET', '/assets/app.js');
  assert.match(String(js.headers['content-type']), /javascript/);
  assert.equal(js.headers['cache-control'], 'no-store');
  assert.equal((await hub.call('HEAD', '/')).status, 405);
  assert.equal((await hub.call('GET', '/qualquer/rota')).status, 200);
  assert.equal((await hub.call('GET', '/assets/falta.js')).status, 404);
  assert.equal((await hub.call('POST', '/', {})).status, 405);
  for (const path of ['/../package.json', '/%2e%2e/%2e%2e/etc/passwd', '/..%2F..%2Fetc%2Fpasswd', '/assets/../../etc/passwd']) {
    const res = await hub.call('GET', path);
    // Ou é recusado, ou cai na própria tela; nunca devolve um arquivo de fora da pasta.
    const shown = typeof res.body === 'string' ? res.body : JSON.stringify(res.body);
    assert.ok(res.status === 404 || res.status === 400 || /<title>tela<\/title>/.test(shown), `${path} -> ${res.status}`);
    assert.doesNotMatch(shown, /root:|"name"/);
  }
});
test('arquivos da tela não seguem atalhos para fora da pasta', async () => {
  writeFileSync(join(hub.dir, 'fora.txt'), 'arquivo fictício');
  symlinkSync(hub.dir, join(site, 'atalho'), 'junction');
  assert.equal((await hub.call('GET', '/atalho/fora.txt')).status, 404);
});

const official = 'chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc';
const other = 'chrome-extension://' + 'a'.repeat(32);
const instruction = { id: 'ext-demo', type: 'instruction.send', agentId: 'demo_ana', mode: 'next_turn', text: 'Teste' };

test('extensão oficial: leituras e conversa com e sem access, mesmo com cross-site', async () => {
  const ext = await startHub({ trustedOrigins: extensionOrigins(), live: createLive(), quotas: { demo: 'always' } });
  try {
    const headers = { Origin: official, 'Sec-Fetch-Site': 'cross-site' };
    for (const body of [instruction, { ...instruction, id: 'ext-talk', access: 'talk' }]) {
      const reply = await ext.call('POST', '/api/commands', body, headers);
      assert.equal(reply.status, 200);
      assert.equal(reply.body.state, 'accepted');
    }
    for (const route of ['health', 'agents', 'agents/demo_ana/timeline?after=0', 'agents/demo_ana/live', 'quotas', 'queue', 'commands/ext-demo']) {
      assert.equal((await ext.call('GET', '/api/' + route, undefined, headers)).status, 200, route);
    }
  } finally { await ext.close(); }
});

test('extensão: origem exata, Host e JSON obrigatórios, lista fechada de operações', async () => {
  const ext = await startHub({ trustedOrigins: extensionOrigins(), staticDir: site });
  try {
    const headers = { Origin: official, 'Sec-Fetch-Site': 'none' };
    for (const Origin of [other, official + '/', official + '.example', official.toUpperCase()]) {
      assert.equal((await ext.call('POST', '/api/commands', instruction, { Origin })).status, 403);
    }
    assert.equal((await ext.call('GET', '/api/health', undefined, { ...headers, Host: 'example.org' })).status, 403);
    assert.equal((await ext.call('POST', '/api/commands', instruction, { ...headers, 'Content-Type': 'text/plain' })).status, 415);
    for (const path of ['/', '/api/offices', '/api/building', '/api/remote/devices', '/api/openbot/agents', '/api/agents/demo_ana', '/api/commands']) {
      assert.equal((await ext.call('GET', path, undefined, headers)).status, 403, path);
    }
    for (const path of ['/api/queue/ext-demo/resume', '/api/remote/invite', '/api/openbot/commands', '/api/health']) {
      assert.equal((await ext.call('POST', path, instruction, headers)).status, 403, path);
    }
    for (const change of [{ type: 'approval.decide' }, { type: 'session.interrupt' }, { type: 'task.redirect' }, { access: 'edit' }, { access: 'run' }, { access: null }]) {
      assert.equal((await ext.call('POST', '/api/commands', { ...instruction, ...change }, headers)).status, 403);
    }
    assert.equal((await ext.call('GET', '/api/commands/ext-demo')).status, 404);
  } finally { await ext.close(); }
});

test('extensão: lista explícita substitui padrão, off desliga e mantém leitura local sem Origin', async () => {
  assert.deepEqual(extensionOrigins(other + ', ' + official + ',*,null,https://example.org'), [other, official]);
  for (const value of ['off', other]) {
    const ext = await startHub({ trustedOrigins: extensionOrigins(value) });
    try {
      assert.equal((await ext.call('GET', '/api/health', undefined, { Origin: official })).status, 403);
      assert.equal((await ext.call('GET', '/api/health', undefined, { Origin: other })).status, value === 'off' ? 403 : 200);
      assert.equal((await ext.call('GET', '/api/offices')).status, 200);
    } finally { await ext.close(); }
  }
});
