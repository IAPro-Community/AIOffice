import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createMaestro } from '../src/maestro.ts';
import { startHub, tempDir } from './helpers.ts';

// Executáveis de teste sem rede. Uma chamada fora do perfil descartável deve falhar.
const fake = `
const fs = require('node:fs'), path = require('node:path');
const args = process.argv.slice(2), home = process.env.AIOFFICE_MAESTRO_HOME;
const root = path.join(home, 'prefix'), dir = path.join(root, '@iapro/orquestrador-maestro-cli');
if (home !== process.cwd() || process.env.ELECTRON_RUN_AS_NODE !== '1' || process.env.NPM_CONFIG_PREFIX !== root) process.exit(1);
const log = text => fs.appendFileSync(path.join(home, 'calls'), text + '\\n');
if (path.basename(__filename) === 'npm-cli.js') {
  if (args[0] === 'root') console.log(root);
  else if (args[0] === 'view') console.log(fs.readFileSync(path.join(home, 'latest'), 'utf8'));
  else if (args[0] === 'install') {
    const version = args.at(-1).split('@').at(-1);
    log('npm ' + version);
    fs.mkdirSync(path.join(dir,'bin'), {recursive:true});
    fs.copyFileSync(__filename, path.join(dir,'bin/orquestrador-maestro.js'));
    fs.writeFileSync(path.join(dir,'package.json'), JSON.stringify({
      version, name:'@iapro/orquestrador-maestro-cli', repository:{url:'git+https://github.com/IAPro-Community/Orquestrador-Maestro.git'}
    }));
  } else process.exit(1);
} else {
  if (!args.includes('--core-only') || args[args.indexOf('--home-path')+1] !== home) process.exit(1);
  log(args[0]);
  const core = path.join(home,'.orquestrador');
  if (args[0] === 'verify') {
    if (fs.existsSync(path.join(home, 'fail'))) throw Error('SEGREDO INTERNO');
  } else {
    if (!args.includes('--non-interactive')) process.exit(1);
    fs.mkdirSync(core,{recursive:true});
    for (const name of ['rules.md','maestro.md','PERSISTENCE.md']) fs.writeFileSync(path.join(core,name),'ok');
  }
}`;

async function setup(t: TestContext, absent = false) {
  const home = tempDir();
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const npm = join(home, 'npm-cli.js');
  writeFileSync(npm, fake);
  const publish = (v: unknown) => writeFileSync(join(home, 'latest'), JSON.stringify(v));
  publish(['1.2.3']);
  const maestro = createMaestro({ ...process.env, AIOFFICE_NPM_CLI: npm, AIOFFICE_MAESTRO_HOME: home,
    NPM_CONFIG_PREFIX: join(home, 'prefix') }, absent ? () => undefined : undefined);
  const ext = 'chrome-extension://' + 'a'.repeat(32);
  const hub = await startHub({ maestro, trustedOrigins: [ext], trustedPorts: [49770] });
  t.after(() => hub.close());
  const origin = 'http://127.0.0.1:' + hub.port;
  const get = () => hub.call('GET', '/api/maestro');
  const post = (action: string, body: unknown = {}) => hub.call('POST', '/api/maestro/' + action, body, { origin });
  const done = async () => {
    for (let i = 0; i < 400; i++) {
      const { body } = await get();
      if (!['checking', 'updating'].includes(body.state)) return body;
      await delay(25);
    }
    throw Error('O Maestro não terminou.');
  };
  const calls = () => existsSync(join(home,'calls')) ? readFileSync(join(home,'calls'), 'utf8').trim().split('\n') : [];
  return { home, hub, ext, origin, get, post, done, publish, calls, maestro };
}

test('Maestro sem npm não impede a abertura e não oferece instalação', async t => {
  const { hub, get, post, maestro } = await setup(t, true);
  maestro.start('check');
  const { body } = await get();
  assert.equal(body.canUpdate, false);
  assert.match(body.message, /npm/);
  assert.equal((await post('install')).status, 409);
  assert.equal((await post('check')).status, 409);
  assert.equal((await hub.call('GET', '/api/health')).status, 200);
});

test('Maestro exige origem local exata, sem extensão, proxy ou outra porta', async t => {
  const { hub, ext, origin, calls } = await setup(t);
  const denied: Record<string, string>[] = [{ origin: ext }, { origin: 'http://127.0.0.1:49770' }, { origin, host: 'externo.invalid' },
    { origin, 'cf-connecting-ip': '127.0.0.1' }, { origin, 'x-forwarded-for': '127.0.0.1' }, { origin, 'sec-fetch-site': 'none' }];
  for (const h of denied) {
    assert.equal((await hub.call('GET', '/api/maestro', undefined, h)).status, 403);
    for (const action of ['check','install','update']) assert.equal((await hub.call('POST','/api/maestro/'+action,{},h)).status, 403);
  }
  assert.equal((await hub.call('POST','/api/maestro/install',{})).status, 403);
  assert.equal((await hub.call('GET','/api/maestro/install')).status, 405);
  assert.equal((await hub.call('POST','/api/maestro/check','{',{ origin })).status, 400);
  assert.deepEqual(calls(), []);
});

test('Maestro só instala sob pedido, recusa operação simultânea e verifica o núcleo', async t => {
  const { home, maestro, done, post, calls, hub, origin } = await setup(t);
  assert.equal(maestro.start('check').state, 'checking');
  assert.equal((await done()).state, 'missing');
  assert.deepEqual(calls(), []);
  assert.equal(existsSync(join(home,'.orquestrador')), false);
  assert.equal((await hub.call('POST', '/api/maestro/install', undefined, { origin })).status, 202);
  assert.equal((await post('install')).status, 409);
  assert.equal((await post('check')).status, 409);
  const result = await done();
  assert.equal(result.state, 'ok');
  assert.equal(result.installedVersion, '1.2.3');
  assert.equal(result.available, false);
  assert.equal((await post('install')).status, 409);
  assert.deepEqual(calls(), ['npm 1.2.3','install','verify']);
});

test('Maestro atualiza apenas o alvo conferido, inclusive quando o npm muda após a consulta', async t => {
  const { post, done, publish, calls } = await setup(t);
  assert.equal((await post('check')).status, 202);
  await done();
  await post('install');
  await done();
  publish('1.10.0');
  await post('check');
  assert.equal((await done()).available, true);
  for (const target of [null, undefined, '--global', '1.2.3', '2.0.0']) assert.equal((await post('update', { target })).status, 409);
  publish('1.10.1');
  assert.equal((await post('update', { target: '1.10.0' })).status, 202);
  assert.equal((await done()).state, 'error');
  await post('check');
  const target = (await done()).latestVersion;
  assert.equal((await post('update', { target })).status, 202);
  assert.equal((await done()).installedVersion, '1.10.1');
  assert.deepEqual(calls(), ['npm 1.2.3','install','verify','npm 1.10.1','update','verify']);
});

test('Maestro respeita o bloqueio da 2.x, não expõe erros internos e recusa pacote estranho', async t => {
  const { post, done, home, calls } = await setup(t);
  await post('check');
  await done();
  const lock = join(home,'.aioffice/maestro-bootstrap.lock');
  mkdirSync(join(home,'.aioffice'));
  writeFileSync(lock, 'ocupado');
  assert.equal((await post('install')).status, 409);
  assert.equal(readFileSync(lock,'utf8'),'ocupado');
  rmSync(lock);
  writeFileSync(join(home,'fail'),'');
  await post('install');
  const error = await done();
  assert.equal(error.state, 'error');
  assert.doesNotMatch(JSON.stringify(error), /SEGREDO|aioffice3-hub-/);
  assert.equal(existsSync(lock), false);
  writeFileSync(join(home,'prefix/@iapro/orquestrador-maestro-cli/package.json'), '{}');
  await post('check');
  assert.match((await done()).error, /oficial/);
  assert.equal((await post('install')).status, 409);
  assert.deepEqual(calls(), ['npm 1.2.3','install','verify']);
});

test('Maestro instala só a CLI se já existirem regras e completa um núcleo incompleto sob pedido', async t => {
  const { post, done, home, calls } = await setup(t);
  const core = join(home, '.orquestrador');
  mkdirSync(core);
  for (const name of ['rules.md', 'maestro.md', 'PERSISTENCE.md']) writeFileSync(join(core, name), 'original');
  await post('check');
  assert.equal((await done()).state, 'missing');
  assert.equal((await post('install')).status, 202);
  assert.equal((await done()).state, 'ok');
  assert.deepEqual(calls(), ['npm 1.2.3', 'verify']);
  assert.equal(readFileSync(join(core, 'rules.md'), 'utf8'), 'original');
  rmSync(join(core, 'rules.md'));
  await post('check');
  assert.equal((await done()).state, 'missing');
  assert.equal(existsSync(join(core, 'rules.md')), false);
  assert.equal((await post('install')).status, 202);
  assert.equal((await done()).state, 'ok');
  assert.deepEqual(calls(), ['npm 1.2.3', 'verify', 'install', 'verify']);
});

test('Maestro não escolhe entre várias versões retornadas pelo npm', async t => {
  const { post, done, publish, calls } = await setup(t);
  publish(['1.2.3', '1.2.4']);
  await post('check');
  const result = await done();
  assert.equal(result.state, 'error');
  assert.equal(result.canUpdate, false);
  assert.equal((await post('install')).status, 409);
  assert.deepEqual(calls(), []);
});
