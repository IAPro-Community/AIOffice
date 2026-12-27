import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { BUILDING_MAX_BYTES, OFFICE_MAX_BYTES } from '@aioffice3/protocol';
import { openStore } from '../src/store.ts';
import { startHub, type TestHub } from './helpers.ts';

let hub: TestHub;
before(async () => {
  hub = await startHub();
});
after(() => hub.close());

test('saúde: nome, adaptadores e a parte de prédio', async () => {
  const res = await hub.call('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.name, 'aioffice-hub');
  assert.deepEqual(res.body.features, ['building']);
  assert.ok(res.body.adapters.includes('demo'));
  assert.equal(res.headers['access-control-allow-origin'], undefined);
});

test('escritório: criar, ler, regravar e conflito de revisão', async () => {
  assert.deepEqual((await hub.call('GET', '/api/offices')).body, { offices: [], activeId: null });
  assert.equal((await hub.call('GET', '/api/offices/sede')).status, 404);

  const doc = { version: 1, walls: [{ x: 1 }], note: 'ação' };
  const created = await hub.call('PUT', '/api/offices/sede', { name: '  Sede  ', baseRevision: 0, doc });
  assert.equal(created.status, 200);
  assert.equal(created.body.revision, 1);
  assert.equal(created.body.name, 'Sede');
  assert.equal(created.body.bytes, Buffer.byteLength(JSON.stringify(doc)));

  const read = await hub.call('GET', '/api/offices/sede');
  assert.deepEqual(read.body.doc, doc);
  assert.equal(read.body.revision, 1);

  // Criar de novo por cima: recusa e diz qual revisão está gravada.
  const again = await hub.call('PUT', '/api/offices/sede', { name: 'Sede', baseRevision: 0, doc });
  assert.equal(again.status, 409);
  assert.equal(again.body.revision, 1);
  assert.equal(typeof again.body.error, 'string');

  const saved = await hub.call('PUT', '/api/offices/sede', { name: 'Sede 2', baseRevision: 1, doc: { version: 2 } });
  assert.equal(saved.body.revision, 2);
  // Janela atrasada: ainda acha que está na revisão 1.
  const late = await hub.call('PUT', '/api/offices/sede', { name: 'Sede', baseRevision: 1, doc });
  assert.equal(late.status, 409);
  assert.equal(late.body.revision, 2);
  assert.deepEqual((await hub.call('GET', '/api/offices/sede')).body.doc, { version: 2 });
});

test('escritório: o primeiro vira o ativo, trocar o ativo e apagar', async () => {
  await hub.call('PUT', '/api/offices/filial', { name: 'Filial', baseRevision: 0, doc: {} });
  let list = (await hub.call('GET', '/api/offices')).body;
  assert.deepEqual(list.offices.map((o: { id: string }) => o.id), ['sede', 'filial']);
  assert.equal(list.activeId, 'sede');

  assert.equal((await hub.call('PUT', '/api/active-office', { id: 'nao-existe' })).status, 404);
  assert.equal((await hub.call('PUT', '/api/active-office', { id: 5 })).status, 400);
  assert.deepEqual((await hub.call('PUT', '/api/active-office', { id: 'filial' })).body, { id: 'filial' });

  const headers = { 'Content-Type': 'application/json' };
  const gone = await hub.call('DELETE', '/api/offices/filial', undefined, headers);
  assert.equal(gone.status, 200);
  assert.deepEqual(gone.body, { ok: true });
  assert.equal((await hub.call('DELETE', '/api/offices/filial', undefined, headers)).status, 200);
  list = (await hub.call('GET', '/api/offices')).body;
  assert.equal(list.activeId, 'sede');
  assert.equal((await hub.call('GET', '/api/offices/filial')).status, 404);
  // Gravar um escritório que foi apagado em outra janela: conflito, não recriação silenciosa.
  const ghost = await hub.call('PUT', '/api/offices/filial', { name: 'Filial', baseRevision: 3, doc: {} });
  assert.equal(ghost.status, 409);
  assert.equal(ghost.body.revision, 0);
});

test('escritório: pedidos inválidos são recusados com frase', async () => {
  for (const id of ['Sede', '-x', 'a.b', 'a'.repeat(65), '..%2Fx']) {
    const res = await hub.call('PUT', `/api/offices/${id}`, { name: 'X', baseRevision: 0, doc: {} });
    assert.equal(res.status, 400, id);
  }
  const bad: unknown[] = [
    { name: '', baseRevision: 0, doc: {} },
    { name: 'x'.repeat(81), baseRevision: 0, doc: {} },
    { name: 'X', baseRevision: -1, doc: {} },
    { name: 'X', baseRevision: 1.5, doc: {} },
    { name: 'X', baseRevision: 0, doc: [] },
    { name: 'X', baseRevision: 0 },
    [],
  ];
  for (const body of bad) {
    const res = await hub.call('PUT', '/api/offices/novo', body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.error.length > 10);
  }
  assert.equal((await hub.call('PUT', '/api/offices/novo', '{isto não é json')).status, 400);
  assert.equal((await hub.call('PUT', '/api/offices/novo', { name: 'X', baseRevision: 0, doc: {} }, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await hub.call('POST', '/api/offices/novo', {})).status, 405);
  assert.equal((await hub.call('GET', '/api/offices/novo')).status, 404);
});

test('escritório: documento grande demais é recusado', async () => {
  const res = await hub.call('PUT', '/api/offices/gigante', { name: 'G', baseRevision: 0, doc: { blob: 'x'.repeat(OFFICE_MAX_BYTES + 10_000) } });
  assert.equal(res.status, 413);
  assert.equal((await hub.call('GET', '/api/offices/gigante')).status, 404);
});

test('escritório: o limite em bytes inclui o envelope do pedido', async () => {
  const body = { name: 'Grande', baseRevision: 0, doc: { text: 'x'.repeat(OFFICE_MAX_BYTES - 20) } };
  assert.equal((await hub.call('PUT', '/api/offices/borda', body)).status, 413);
  assert.equal((await hub.call('GET', '/api/offices/borda')).status, 404);
});

test('prédio: vazio antes de gravar, criar, ler, conflito e tamanho', async () => {
  assert.equal((await hub.call('GET', '/api/building')).body, null);
  const doc = { kind: 'aioffice-building', version: 1, floors: [{ id: 'sede', role: 'reception' }] };
  const created = await hub.call('PUT', '/api/building', { baseRevision: 0, doc });
  assert.equal(created.status, 200);
  assert.equal(created.body.revision, 1);
  assert.equal(created.body.updatedAt, hub.clock.now);

  const read = await hub.call('GET', '/api/building');
  assert.deepEqual(read.body.doc, doc);
  assert.equal(read.body.revision, 1);

  const clash = await hub.call('PUT', '/api/building', { baseRevision: 0, doc });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.revision, 1);
  assert.equal((await hub.call('PUT', '/api/building', { baseRevision: 1, doc: { floors: [] } })).body.revision, 2);

  const big = await hub.call('PUT', '/api/building', { baseRevision: 2, doc: { blob: 'x'.repeat(BUILDING_MAX_BYTES + 8000) } });
  assert.equal(big.status, 413);
  assert.equal((await hub.call('GET', '/api/building')).body.revision, 2);
  assert.equal((await hub.call('PUT', '/api/building', { baseRevision: 2, doc: 'x' })).status, 400);
  assert.equal((await hub.call('DELETE', '/api/building')).status, 405);
});

test('dados ficam em arquivos só do usuário e voltam depois de reabrir', async () => {
  // O Windows não tem permissões por dono, grupo e outros; lá a pasta de dados herda o acesso do perfil do usuário.
  if (process.platform !== 'win32') {
    assert.equal(statSync(join(hub.dir, 'index.json')).mode & 0o777, 0o600);
    assert.equal(statSync(join(hub.dir, 'offices', 'sede.json')).mode & 0o777, 0o600);
  }
  assert.deepEqual(JSON.parse(readFileSync(join(hub.dir, 'offices', 'sede.json'), 'utf8')), { version: 2 });
  const reopened = openStore(hub.dir);
  assert.deepEqual(reopened.list().offices.map((o) => [o.id, o.revision]), [['sede', 2]]);
  assert.equal(reopened.list().activeId, 'sede');
  assert.equal(reopened.building()?.revision, 2);
});

test('apagar o último escritório deixa o ativo nulo também na reabertura', async () => {
  const isolated = await startHub();
  try {
    const path = '/api/offices/unico';
    await isolated.call('PUT', path, { name: 'Único', baseRevision: 0, doc: {} });
    assert.equal((await isolated.call('DELETE', path, undefined, { 'Content-Type': 'application/json' })).status, 200);
    assert.deepEqual((await isolated.call('GET', '/api/offices')).body, { offices: [], activeId: null });
    assert.equal(openStore(isolated.dir).list().activeId, null);
  } finally {
    await isolated.close();
  }
});
