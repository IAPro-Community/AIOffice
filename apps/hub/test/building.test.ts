import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { API, BUILDING_MAX_BYTES } from '@aioffice3/protocol';
import { openStore } from '../src/store.ts';
import { startHub } from './helpers.ts';

async function isolated(t: TestContext) {
  const hub = await startHub({ trustedPorts: [4851] });
  t.after(() => hub.close());
  return hub;
}

test('prédio: abrir pela primeira vez devolve JSON nulo, sem erro e sem gravar', async (t) => {
  const hub = await isolated(t);
  for (let i = 0; i < 2; i++) {
    const result = await hub.call('GET', API.building);
    assert.equal(result.status, 200);
    assert.equal(result.body, null);
    assert.equal(result.headers['cache-control'], 'no-store');
    assert.ok(!readdirSync(hub.dir).includes('building.json'));
  }
});

test('prédio: recusa pedidos inválidos sem criar o arquivo', async (t) => {
  const hub = await isolated(t);
  const put = (body: unknown, headers = {}) => hub.call('PUT', API.building, body, headers);
  const body = { baseRevision: 0, doc: {} };
  assert.equal((await put(body, { Host: 'localhost:4851' })).status, 403);
  assert.equal((await put(body, { Origin: 'null' })).status, 403);
  assert.equal((await put(body, { 'Content-Type': 'text/plain' })).status, 415);
  for (const invalid of [null, [], {}, { doc: {} }, { ...body, doc: [] }, { ...body, doc: null },
    { ...body, baseRevision: -1 }, { ...body, baseRevision: 0.5 }, { ...body, baseRevision: '0' }]) {
    assert.equal((await put(invalid)).status, 400);
  }
  const conflict = await put({ ...body, baseRevision: 1 });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.revision, 0);
  assert.equal((await hub.call('GET', API.building)).body, null);
});

test('prédio: o documento aceita exatamente 256 KiB em UTF-8 e preserva campos desconhecidos', async (t) => {
  const hub = await isolated(t);
  const doc = { futuro: [true, null, { nome: 'Recepção' }], texto: '' };
  const remaining = BUILDING_MAX_BYTES - Buffer.byteLength(JSON.stringify(doc));
  doc.texto = 'á'.repeat(Math.floor(remaining / 2)) + 'x'.repeat(remaining % 2);
  const saved = await hub.call('PUT', API.building, { baseRevision: 0, doc }, { Origin: 'http://localhost:4851' });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { revision: 1, updatedAt: hub.clock.now });
  const large = await hub.call('PUT', API.building, { baseRevision: 1, doc: { ...doc, texto: doc.texto + 'x' } });
  assert.equal(large.status, 413);
  assert.deepEqual(openStore(hub.dir).building(), { ...saved.body, doc });
  // O Windows não tem permissões por dono, grupo e outros; lá a pasta de dados herda o acesso do perfil do usuário.
  if (process.platform !== 'win32') assert.equal(statSync(join(hub.dir, 'building.json')).mode & 0o777, 0o600);
  assert.ok(!readdirSync(hub.dir).some((file) => file.endsWith('.tmp')));
});

test('prédio: duas janelas com a mesma revisão só conseguem gravar uma vez', async (t) => {
  const hub = await isolated(t);
  const path = API.building;
  await hub.call('PUT', path, { baseRevision: 0, doc: {} });
  const docs = [{ andares: [1, 2] }, { andares: [1, 3] }];
  const replies = await Promise.all(docs.map((doc) => hub.call('PUT', path, { baseRevision: 1, doc })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
  const winner = replies.findIndex((r) => r.status === 200);
  for (const r of replies) assert.equal(r.body.revision, 2);
  assert.deepEqual((await hub.call('GET', path)).body.doc, docs[winner]);
});

test('prédio: um arquivo danificado não pode ser substituído como se fosse um prédio novo', async (t) => {
  const hub = await isolated(t);
  const file = join(hub.dir, 'building.json');
  for (const contents of ['{"revision":1,', '{"revision":0,"doc":{}}']) {
    writeFileSync(file, contents);
    assert.equal((await hub.call('GET', API.building)).status, 500);
    const put = await hub.call('PUT', API.building, { baseRevision: 0, doc: {} });
    assert.equal(put.status, 500);
    assert.equal(readFileSync(file, 'utf8'), contents);
  }
});
