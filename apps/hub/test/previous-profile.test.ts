import assert from 'node:assert/strict';
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { projectOf } from '../src/agents/project.ts';
import { ompAdapter } from '../src/agents/observed.ts';
import type { SourceAgent } from '../src/agents/types.ts';
import { catalog } from '../src/history/sessions.ts';
import { previousProfile } from '../src/previous-profile.ts';
import { startHub, tempDir } from './helpers.ts';

function setup(t: TestContext) {
  const root = tempDir(), old = join(root, 'habblaud'), dir = join(root, 'office3');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(old);
  mkdirSync(dir);
  const save = (path: string, data: object) => {
    const content = JSON.stringify({ version: 1, ...data });
    writeFileSync(join(old, path), content);
    return content;
  };
  return { root, old, dir, save };
}

const face = { name: 'Téo', seed: 42, look: 'm', parts: { hairStyle: 'afro', eyes: '#aAbBCc' }, owner: 'dono', at: 10 };
const main = (cwd: string, session: string): SourceAgent => ({
  ...projectOf(cwd), id: 'id_' + session, key: { provider: 'codex', agent: 'main', account: 'default', session },
  provider: 'codex', name: 'Codex', capabilities: ['observe'], status: 'idle', activeAt: 10,
});

test('2.x: o apelido e o personagem chegam à sessão dona, sobrevivem a reinício e respeitam edição na 3.x', async t => {
  const { dir, old, save } = setup(t);
  const cwd = '/privado/Estúdio';
  const names = save('names.json', { names: { vizinho: { name: 'Bia', look: 'f' } }, rooms: { [cwd]: face } });
  const aliases = save('rooms.json', { aliases: { '/privado/estúdio': 'Arte' } });
  let rows = [main(cwd, 'vizinho'), main(cwd, 'dono')];
  const open = () => startHub({ dataDir: dir, demoMode: 'never', adapters: [{
    name: 'codex', available: () => true, poll: () => rows,
  }] });
  let hub = await open();
  try {
    const first = await hub.call('GET', '/api/building');
    assert.equal(first.status, 200);
    assert.equal(first.body.revision, 0);
    assert.equal(existsSync(join(dir, 'building.json')), false);
    const list = (await hub.call('GET', '/api/agents')).body.agents;
    assert.equal(list[0].name, 'Bia');
    assert.deepEqual(list.map((a: SourceAgent) => a.projectName), ['Arte', 'Arte']);
    assert.doesNotMatch(JSON.stringify([list, first.body]), /privado|legacySession|roomId|aliasId/);
    assert.deepEqual(first.body.doc.characters, [{ id: 'v2_' + rows[0]!.projectId, owner: 'id_dono',
      project: rows[0]!.projectId, name: 'Téo', seed: 42, parts: { hairStyle: 'afro', eyes: '#aabbcc' }, at: 10 }]);
    await hub.close();
    rows = rows.reverse();
    hub = await open();
    assert.deepEqual((await hub.call('GET', '/api/building')).body, first.body);
    const doc = first.body.doc;
    doc.characters[0].name = 'Novo';
    assert.equal((await hub.call('PUT', '/api/building', { doc, baseRevision: 0 })).status, 200);
    await hub.close();
    hub = await open();
    assert.deepEqual((await hub.call('GET', '/api/building')).body.doc, doc);
    delete doc.characters;
    assert.equal((await hub.call('PUT', '/api/building', { doc, baseRevision: 1 })).status, 200);
    assert.deepEqual((await hub.call('GET', '/api/building')).body.doc, doc);
    assert.equal(readFileSync(join(old, 'names.json'), 'utf8'), names);
    assert.equal(readFileSync(join(old, 'rooms.json'), 'utf8'), aliases);
  } finally { await hub.close(); }
});

test('2.x: não trocar projetos Linux distintos nem adivinhar o dono entre duas sessões', t => {
  const { dir, save } = setup(t);
  save('rooms.json', { aliases: { '/loja': 'Outra' } });
  save('names.json', { rooms: { '/Loja': face } });
  const profile = previousProfile(dir)!;
  const a = main('/Loja', 'um'), b = main('/loja', 'dono');
  assert.deepEqual(profile.identify([a,b]).map(p => p.projectName), ['Loja','loja']);
  assert.equal((profile.draft()?.doc.characters as { owner: string }[])[0]?.owner, a.id);
  profile.identify([a, main('/Loja', 'dois')]);
  assert.equal(profile.draft(), null);
});

test('2.x: Windows, rede e nome sem sessão aberta, sem transmitir a pasta nem o identificador antigo', t => {
  const { dir, save } = setup(t);
  save('rooms.json', { aliases: { 'c:/loja': 'Negócios', '//host/users/arte': 'Arte' } });
  save('names.json', { rooms: { 'c:/loja': face, '/offline': { ...face, name: 'Lia' } } });
  const profile = previousProfile(dir)!;
  const win = main('C:\\LOJA\\', 'dono'), network = main('\\\\Host\\Users\\Arte', 'outra');
  assert.deepEqual(profile.identify([win,network]).map(p => p.projectName), ['Negócios','Arte']);
  const chars = profile.draft()!.doc.characters as { name: string; owner: string; project: string }[];
  assert.equal(chars.length, 2);
  assert.equal(chars.find(c => c.name === 'Téo')?.project, win.projectId);
  assert.match(chars.find(c => c.name === 'Lia')?.owner ?? '', /^v2_p_/);
  assert.doesNotMatch(JSON.stringify(chars), /offline|loja|users/);
});

test('2.x: OMP identifica o dono pelo cabeçalho e conserva a chave pública opaca', async t => {
  const { root, dir, save } = setup(t);
  save('names.json', { rooms: { '/loja': face } });
  save('rooms.json', { aliases: { '/loja': 'Ateliê' } });
  const sessions = join(root, 'omp');
  mkdirSync(join(sessions, 'sala'), { recursive: true });
  for (const id of ['um', 'dono']) writeFileSync(join(sessions, 'sala', id + '.jsonl'),
    JSON.stringify({ type: 'session', id, cwd: '/loja' }) + '\n' +
    JSON.stringify({ type: 'message', message: { role: 'user', content: 'teste' } }) + '\n');
  const adapter = ompAdapter({ dir: sessions, recentMs: 3600000, max: 10 });
  const hub = await startHub({ dataDir: dir, demoMode: 'never', adapters: [adapter] });
  try {
    hub.clock.now = Date.now();
    const list = (await hub.call('GET','/api/agents')).body;
    assert.equal(list.agents.length, 2);
    const search = catalog({ ompDir: sessions }, hub.registry, 'UTC');
    for (const q of ['atelie', 'loja']) {
      const cards = await search(undefined, new URLSearchParams({ q }), hub.clock.now);
      assert.ok(cards.sessions);
      assert.deepEqual(cards.sessions.map(c => c.projectName), ['Ateliê', 'Ateliê']);
    }
    assert.doesNotMatch(JSON.stringify(list), /dono|legacySession/);
    const owner = adapter.poll(hub.clock.now, () => {}).find(a => a.legacySession === 'dono');
    assert.equal((await hub.call('GET','/api/building')).body.doc.characters[0].owner, owner?.id);
  } finally { await hub.close(); }
});

test('2.x: respeita perfis separados, arquivos inválidos, links e nomes privados', t => {
  const { dir, old, save } = setup(t);
  save('names.json', { rooms: { '/a': { ...face, seed: -1 }, '/b': { ...face, parts: { eyes: 'url' } },
    '/c': { ...face, name: 'a@example.com' } } });
  save('rooms.json', { aliases: { '/app': '/dados/privados' } });
  assert.equal(previousProfile(dir), undefined);
  save('names.json', { rooms: { '/a': face } });
  assert.equal(previousProfile(join(dir, 'outro')), undefined);
  linkSync(join(old, 'names.json'), join(old, 'copia'));
  assert.equal(previousProfile(dir), undefined);
  writeFileSync(join(old, 'rooms.json'), '{');
  assert.equal(previousProfile(dir), undefined);
});

test('2.x: não impedir que o navegador leve seus andares e o próprio prédio à central', async t => {
  const { dir, save } = setup(t);
  save('names.json', { rooms: { '/loja': face } });
  const hub = await startHub({ dataDir: dir });
  try {
    const saved = await hub.call('PUT', '/api/offices/loja', { name: 'Loja', doc: { id: 'loja' }, baseRevision: 0 });
    assert.equal(saved.status, 200);
    assert.equal((await hub.call('GET','/api/building')).body, null);
  } finally { await hub.close(); }
});

test('2.x: respeita o nome do vizinho e ignora cópias e subagentes ao escolher o sucessor', t => {
  const { dir, save } = setup(t);
  save('names.json', { rooms: { '/sala': face }, names: { colega: { name: 'Bia', look: 'f' } } });
  const profile = previousProfile(dir)!;
  const a = main('/sala', 'colega'), b = main('/sala', 'novo');
  const copy = { ...main('/sala', 'copia'), continues: a.id };
  const child = { ...main('/sala', 'filho'), parentId: a.id };
  profile.identify([a, copy, child]);
  assert.equal(profile.draft(), null);
  profile.identify([child, a, copy, b]);
  assert.equal((profile.draft()?.doc.characters as { owner: string }[])[0]?.owner, b.id);
});

test('2.x: a central preserva as sementes sociais reproduzíveis e não inventa o PID anterior do Claude', async t => {
  const { root, old, dir, save } = setup(t);
  const { scoped } = await import('../src/profiles.ts');
  const { hash32 } = await import('../src/agents/types.ts');
  const names = save('names.json', { names: { s0: { look: 'm', name: 'Azul' }, s1: { look: 'm', name:'Verde' }, s2: { look: 'm', name:'Roxo' }, s3: { look: 'm', name:'Cinza' } } });
  const agents = ['omp','antigravity','claude-code'].map((provider,i) => ({
    ...main(root, 'a' + i), provider, legacySession: 's' + (i + 1),
  }));
  const hub = await startHub({ dataDir: dir, demoMode:'never', adapters:[
    scoped({ name:'codex', available: () => true, poll: () => [main(root,'s0'),main(root,'nova')] },
      { provider:'codex', primary:true, bot:false, account:'Codex', root:join(root,'.codex'), dir:root }),
    { name:'outros', available: () => true, poll: () => agents },
  ] });
  // No Windows a pasta só sai depois de a central fechar: fecha aqui, antes da limpeza registrada no setup.
  const list = await hub.call('GET','/api/agents').then(r => r.body.agents).finally(() => hub.close());
  const seed = (id: string) => list.find((a: SourceAgent) => a.id === 'id_' + id).appearanceSeed;
  assert.equal(seed('s0'),hash32('.codex:s0'));
  assert.equal(seed('a0'),hash32('omp:s1'));
  assert.equal(seed('a1'),hash32('antigravity:s2'));
  assert.equal(seed('a2'),hash32('id_a2'));
  assert.equal(seed('nova'),hash32('id_nova'));
  assert.doesNotMatch(JSON.stringify(list), /legacySeed|legacySession/);
  assert.equal(readFileSync(join(old,'names.json'),'utf8'),names);
});

test('2.x: recupera o Claude pelo replay só com nome único, sala, conta e semente sem conflito', t => {
  const { dir, root, old, save } = setup(t);
  const person = { name:'Azul', look:'m' };
  save('names.json',{ names:{ s0:person } });
  mkdirSync(join(old,'timeline'));
  const file = join(old,'timeline','2026-12-26.jsonl');
  const row = { id:'.claude:4321', kind:'main', account:'.claude', roomId:root, ...person, seed:123 };
  const frame = JSON.stringify({ t:'k', v:1, agents:[row,{ ...row, demo:true, seed:432 }] });
  writeFileSync(file,frame + '\n{');
  const agent = { ...main(root, 's0'), provider:'claude-code', legacyAccount:'.claude' };
  const seed = (a = agent) => previousProfile(dir)!.identify([a])[0]!.appearanceSeed;
  assert.equal(seed(),123);
  assert.equal(seed({ ...agent, legacyAccount:'.outra' }),undefined);
  assert.equal(seed({ ...agent, roomId:'outra' }),undefined);
  assert.equal(readFileSync(file,'utf8'),frame + '\n{');
  save('names.json',{ names:{ s0:person, s1:person } });
  assert.equal(seed(),undefined);
  save('names.json',{ names:{ s0:person } });
  const delta = JSON.stringify({ t:'d', agents:[[row.id,{ ...row, seed:321 }]] });
  writeFileSync(file,frame + '\n' + delta);
  assert.equal(seed(),undefined);
  writeFileSync(file,delta);
  assert.equal(seed(),321);
});
