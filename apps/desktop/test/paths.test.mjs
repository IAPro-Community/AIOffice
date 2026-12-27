import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import test from 'node:test';
import {
  canListen, configuredPort, DATA_FOLDER, HUB_HOST, HUB_PORT_DEFAULT, HUB_PORT_RANGE, hubDataDir, hubEnvironment, isHubHealth, legacyToolDirs, pickHubPort, waitForFreePort,
} from '../paths.mjs';

test('the hub data lives in its own folder inside the application data, next to the 2.x files', () => {
  const userData = resolve('/tmp/aioffice-user-data');
  assert.equal(DATA_FOLDER, 'office3');
  assert.equal(hubDataDir(userData), join(userData, 'office3'));
  assert.equal(hubDataDir(userData, { AIOFFICE_V3_DATA: '  ' }), join(userData, 'office3'));
  assert.equal(hubDataDir(userData, { AIOFFICE_V3_DATA: '/srv/offices' }), resolve('/srv/offices'));
});

test('the hub receives its port and data folder and keeps the rest of the environment', () => {
  const env = hubEnvironment({ userDataDir: '/tmp/aioffice-user-data', port: 4901, env: { PATH: '/usr/bin', AIOFFICE_V3_DEMO: '0' } });
  assert.equal(env.AIOFFICE_V3_PORT, '4901');
  assert.equal(env.AIOFFICE_V3_DATA, join(resolve('/tmp/aioffice-user-data'), 'office3'));
  assert.equal(env.AIOFFICE_DESKTOP, '1');
  assert.equal(env.PATH, '/usr/bin');
  assert.equal(env.AIOFFICE_V3_DEMO, '0');
});

test('only a valid port number is accepted from the configuration', () => {
  assert.equal(configuredPort('4900'), 4900);
  assert.equal(configuredPort(undefined), HUB_PORT_DEFAULT);
  assert.equal(configuredPort('0'), HUB_PORT_DEFAULT);
  assert.equal(configuredPort('70000'), HUB_PORT_DEFAULT);
  assert.equal(configuredPort('4850; rm -rf /'), HUB_PORT_DEFAULT);
});

test('an explicit port wins; otherwise a busy default port gives way to a free one', async () => {
  assert.equal(await pickHubPort({ AIOFFICE_V3_PORT: '4999' }), 4999);
  const busy = createServer();
  const busyDefault = await new Promise((done) => {
    busy.once('error', () => done(false));
    busy.listen(HUB_PORT_DEFAULT, '127.0.0.1', () => done(true));
  });
  try {
    const port = await pickHubPort({});
    assert.notEqual(port, HUB_PORT_DEFAULT);
    assert.ok(port > 0 && port <= 65535);
  } finally {
    if (busyDefault) await new Promise((done) => busy.close(done));
  }
});

const occupy = (port) => new Promise((done) => {
  const server = createServer();
  server.once('error', () => done(undefined));
  server.listen(port, '127.0.0.1', () => done(server));
});

test('a busy default port gives way to the next free one in the range the Chrome extension scans', async () => {
  assert.equal(HUB_PORT_RANGE, 10);
  const first = await occupy(HUB_PORT_DEFAULT);
  const second = await occupy(HUB_PORT_DEFAULT + 1);
  try {
    // Whoever holds the first ports (these servers or another program), the pick is the first free port of the range.
    const port = await pickHubPort({});
    assert.ok(port >= HUB_PORT_DEFAULT + 2 && port < HUB_PORT_DEFAULT + HUB_PORT_RANGE, `picked ${port}`);
    for (let earlier = HUB_PORT_DEFAULT + 2; earlier < port; earlier += 1) {
      const free = await occupy(earlier);
      if (free) await new Promise((done) => free.close(done));
      assert.equal(free, undefined, `port ${earlier} was free and should have been picked`);
    }
  } finally {
    for (const server of [first, second]) if (server) await new Promise((done) => server.close(done));
  }
});

test('with the whole range busy the application still gets a port', async () => {
  const held = [];
  for (let port = HUB_PORT_DEFAULT; port < HUB_PORT_DEFAULT + HUB_PORT_RANGE; port += 1) held.push(await occupy(port));
  try {
    const port = await pickHubPort({});
    assert.ok(port > 0 && port <= 65535);
    assert.ok(port < HUB_PORT_DEFAULT || port >= HUB_PORT_DEFAULT + HUB_PORT_RANGE, `picked ${port}`);
  } finally {
    for (const server of held) if (server) await new Promise((done) => server.close(done));
  }
});

function legacyFolder() {
  const userData = mkdtempSync(join(tmpdir(), 'aioffice-legacy-tools-'));
  const tool = (id, manifest, binary = manifest?.binary) => {
    const current = join(userData, 'provider-tools', id, 'current');
    mkdirSync(current, { recursive: true });
    if (manifest !== undefined) writeFileSync(join(current, 'aioffice-provider.json'), typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
    if (typeof binary === 'string' && !isAbsolute(binary) && !binary.includes('..')) {
      mkdirSync(dirname(join(current, binary)), { recursive: true });
      writeFileSync(join(current, binary), '#!/bin/sh\nexit 0\n');
      chmodSync(join(current, binary), 0o755);
    }
    return current;
  };
  return { userData, tool };
}
const here = { platform: 'linux', arch: 'x64' };
/** Em alguns Windows criar atalho exige permissão especial: sem ela, o caso fica de fora do teste. */
const link = (target, path, type) => {
  try {
    symlinkSync(target, path, type);
  } catch {
    // Sem permissão para criar atalhos nesta máquina.
  }
};
const listing = (dir) => readdirSync(dir, { recursive: true }).sort().join('\n');

test('programs downloaded by AIOffice 2.x are found through their manifests, read-only', () => {
  const { userData, tool } = legacyFolder();
  try {
    const claude = tool('claude', { id: 'claude', version: '2.1.316', ...here, binary: 'node_modules/@anthropic-ai/claude-code-linux-x64/claude' });
    const codex = tool('codex', { id: 'codex', version: '0.166.0', ...here, binary: 'node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex' });
    const omp = tool('omp', { id: 'omp', version: '18.14.1', ...here, binary: 'bin/omp' });
    const before = listing(userData);

    assert.deepEqual(legacyToolDirs(userData, here), [
      join(realpathSync(claude), 'node_modules/@anthropic-ai/claude-code-linux-x64'),
      join(realpathSync(codex), 'node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin'),
      join(realpathSync(omp), 'bin'),
    ]);
    assert.equal(listing(userData), before);
  } finally {
    rmSync(userData, { recursive: true, force: true });
  }
});

test('a 2.x tool that does not check out is left out, and a missing folder is not an error', () => {
  assert.deepEqual(legacyToolDirs(join(tmpdir(), 'aioffice-there-is-no-such-folder'), here), []);
  const { userData, tool } = legacyFolder();
  const outside = mkdtempSync(join(tmpdir(), 'aioffice-outside-'));
  try {
    writeFileSync(join(outside, 'claude'), '#!/bin/sh\nexit 0\n');
    tool('good', { id: 'good', ...here, binary: 'bin/good' });
    tool('absolute', { id: 'absolute', ...here, binary: join(outside, 'claude') });
    tool('climbs', { id: 'climbs', ...here, binary: '../../../../claude' });
    tool('othername', { id: 'someone-else', ...here, binary: 'bin/othername' });
    tool('windows', { id: 'windows', platform: 'win32', arch: 'x64', binary: 'bin/windows' });
    tool('arm', { id: 'arm', platform: 'linux', arch: 'arm64', binary: 'bin/arm' });
    tool('gone', { id: 'gone', ...here, binary: 'bin/gone' }, null);
    tool('broken', '{ not json');
    tool('nomanifest', undefined);
    tool('nobinary', { id: 'nobinary', ...here });
    tool('huge', JSON.stringify({ id: 'huge', ...here, binary: 'bin/huge', padding: 'x'.repeat(20_000) }), 'bin/huge');
    // The program is a link that leaves the tool's own folder.
    const linked = tool('linked', { id: 'linked', ...here, binary: 'bin/linked' }, null);
    mkdirSync(join(linked, 'bin'), { recursive: true });
    link(join(outside, 'claude'), join(linked, 'bin', 'linked'), 'file');
    // "current" itself points outside the tool's folder.
    mkdirSync(join(userData, 'provider-tools', 'moved'), { recursive: true });
    mkdirSync(join(outside, 'current', 'bin'), { recursive: true });
    writeFileSync(join(outside, 'current', 'aioffice-provider.json'), JSON.stringify({ id: 'moved', ...here, binary: 'bin/moved' }));
    writeFileSync(join(outside, 'current', 'bin', 'moved'), '');
    link(join(outside, 'current'), join(userData, 'provider-tools', 'moved', 'current'), 'junction');
    // "current" is a link to a real folder inside the tool's folder: the 2.x never accepted that, and neither does the 3.x.
    const real = join(userData, 'provider-tools', 'indirect', 'v1');
    mkdirSync(join(real, 'bin'), { recursive: true });
    writeFileSync(join(real, 'aioffice-provider.json'), JSON.stringify({ id: 'indirect', ...here, binary: 'bin/indirect' }));
    writeFileSync(join(real, 'bin', 'indirect'), '');
    link(real, join(userData, 'provider-tools', 'indirect', 'current'), 'junction');
    writeFileSync(join(userData, 'provider-tools', 'a-file-not-a-folder'), '');

    assert.deepEqual(legacyToolDirs(userData, here), [join(realpathSync(join(userData, 'provider-tools', 'good', 'current')), 'bin')]);
  } finally {
    rmSync(userData, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test('the hub is told where the 2.x programs are, unless the installer already said so', () => {
  const base = { userDataDir: '/tmp/aioffice-user-data', port: 4850 };
  assert.equal(hubEnvironment({ ...base, env: { PATH: '/usr/bin' }, toolDirs: ['/a/bin', '/b/bin'] }).AIOFFICE_V3_TOOL_DIRS, ['/a/bin', '/b/bin'].join(delimiter));
  assert.equal(hubEnvironment({ ...base, env: { PATH: '/usr/bin' }, toolDirs: ['/a/bin'] }).PATH, '/usr/bin');
  assert.equal('AIOFFICE_V3_TOOL_DIRS' in hubEnvironment({ ...base, env: {}, toolDirs: [] }), false);
  assert.equal('AIOFFICE_V3_TOOL_DIRS' in hubEnvironment({ ...base, env: {} }), false);
  assert.equal(hubEnvironment({ ...base, env: { AIOFFICE_V3_TOOL_DIRS: '/chosen' }, toolDirs: ['/a/bin'] }).AIOFFICE_V3_TOOL_DIRS, '/chosen');
  assert.equal(hubEnvironment({ ...base, env: { AIOFFICE_V3_TOOL_DIRS: '  ' }, toolDirs: ['/a/bin'] }).AIOFFICE_V3_TOOL_DIRS, '/a/bin');
});

test('only the AIOffice hub counts as a healthy answer', () => {
  assert.equal(isHubHealth({ ok: true, name: 'aioffice-hub', version: '3.0.0' }), true);
  assert.equal(isHubHealth({ ok: true, name: 'other-service' }), false);
  assert.equal(isHubHealth({ ok: false, name: 'aioffice-hub' }), false);
  assert.equal(isHubHealth(undefined), false);
  assert.equal(isHubHealth('ok'), false);
});

test('the app goes back to the port of last time when it is free and in the range the extension looks at', async (t) => {
  const free = [];
  for (let port = HUB_PORT_DEFAULT; port < HUB_PORT_DEFAULT + HUB_PORT_RANGE && free.length < 2; port += 1) if (await canListen(port)) free.push(port);
  if (free.length < 2) { t.skip('menos de duas portas livres na faixa nesta máquina'); return; }
  const [first, second] = free;
  assert.equal(await pickHubPort({}), first);
  assert.equal(await pickHubPort({}, HUB_HOST, second), second);
  assert.equal(await pickHubPort({ AIOFFICE_V3_PORT: '4999' }, HUB_HOST, second), 4999, 'a port asked on purpose still wins');
  assert.equal(await pickHubPort({}, HUB_HOST, 5999), first, 'a port outside the range is not followed');
  assert.equal(await pickHubPort({}, HUB_HOST, Number.NaN), first);
  const holder = createServer();
  await new Promise((done, fail) => holder.once('error', fail).listen(second, HUB_HOST, done));
  try {
    assert.equal(await pickHubPort({}, HUB_HOST, second), first, 'a busy port of last time falls back to the usual order');
  } finally {
    await new Promise((done) => holder.close(done));
  }
});

test('as ferramentas instaladas pelo aplicativo ficam na mesma pasta privada da 2.x', async () => {
  const { providerToolsDir } = await import('../paths.mjs');
  assert.equal(providerToolsDir('/tmp/aioffice-user-data'), join(resolve('/tmp/aioffice-user-data'), 'provider-tools'));
});

test('o npm que acompanha o aplicativo só vale com caminho absoluto, nome certo e arquivo presente', async () => {
  const { npmCliPath } = await import('../paths.mjs');
  const resources = resolve('/opt/AIOffice/resources');
  const bundled = join(resources, 'npm', 'bin', 'npm-cli.js');
  assert.equal(npmCliPath({ packaged: true, resourcesPath: resources, env: { AIOFFICE_NPM_CLI: '/outro/npm-cli.js' }, exists: (file) => file === bundled }), bundled);
  assert.equal(npmCliPath({ packaged: true, resourcesPath: resources, exists: () => false }), undefined);
  // Instalado, o aplicativo não aceita um npm indicado por variável de ambiente.
  assert.equal(npmCliPath({ packaged: true, resourcesPath: undefined, env: { AIOFFICE_NPM_CLI: bundled }, exists: () => true }), undefined);
  const dev = resolve('/usr/lib/node_modules/npm/bin/npm-cli.js');
  assert.equal(npmCliPath({ packaged: false, env: { npm_execpath: dev }, exists: () => true }), dev);
  assert.equal(npmCliPath({ packaged: false, env: { AIOFFICE_NPM_CLI: dev, npm_execpath: '/x/npm-cli.js' }, exists: () => true }), dev);
  assert.equal(npmCliPath({ packaged: false, env: { npm_execpath: 'npm-cli.js' }, exists: () => true }), undefined);
  assert.equal(npmCliPath({ packaged: false, env: { npm_execpath: resolve('/usr/bin/pnpm.cjs') }, exists: () => true }), undefined);
  assert.equal(npmCliPath({ packaged: false, env: {}, exists: () => true }), undefined);
});

test('a central recebe o npm do aplicativo só quando ele existe', () => {
  const base = { userDataDir: '/tmp/aioffice-user-data', port: 4850 };
  assert.equal(hubEnvironment({ ...base, npmCli: '/opt/AIOffice/resources/npm/bin/npm-cli.js' }).AIOFFICE_NPM_CLI, '/opt/AIOffice/resources/npm/bin/npm-cli.js');
  assert.equal('AIOFFICE_NPM_CLI' in hubEnvironment(base), false);
  assert.equal('AIOFFICE_NPM_CLI' in hubEnvironment({ ...base, npmCli: '' }), false);
});

test('os modelos das integrações vêm só da pasta do aplicativo instalado', async () => {
  const { integrationsPath } = await import('../paths.mjs');
  const resources = resolve('/opt/AIOffice/resources');
  const dir = join(resources, 'integrations');
  assert.equal(integrationsPath({ packaged: true, resourcesPath: resources, exists: (file) => file === join(dir, 'manifest.json') }), dir);
  assert.equal(integrationsPath({ packaged: true, resourcesPath: resources, exists: () => false }), null);
  assert.equal(integrationsPath({ packaged: true, resourcesPath: undefined, exists: () => true }), null);
  assert.equal(integrationsPath({ packaged: false, resourcesPath: resources, exists: () => true }), undefined);
  const base = { userDataDir: '/tmp/aioffice-user-data', port: 4850, env: { AIOFFICE_INTEGRATIONS_DIR: '/de/fora' } };
  assert.equal(hubEnvironment({ ...base, integrationsDir: dir }).AIOFFICE_INTEGRATIONS_DIR, dir);
  // Instalado e sem a pasta: a de fora não vale.
  assert.equal('AIOFFICE_INTEGRATIONS_DIR' in hubEnvironment({ ...base, integrationsDir: null }), false);
  // Em desenvolvimento, quem roda pode indicar a pasta.
  assert.equal(hubEnvironment(base).AIOFFICE_INTEGRATIONS_DIR, '/de/fora');
});

test('só o aplicativo instalado, com os modelos do pacote, pede a ligação automática das integrações', async () => {
  const base = { userDataDir: '/tmp/aioffice-user-data', port: 4850 };
  const dir = resolve('/opt/AIOffice/resources/integrations');
  assert.equal(hubEnvironment({ ...base, integrationsDir: dir }).AIOFFICE_INTEGRATIONS_AUTO, '1');
  // Quem abre pode manter tudo só a pedido.
  assert.equal('AIOFFICE_INTEGRATIONS_AUTO' in hubEnvironment({ ...base, env: { AIOFFICE_INTEGRATIONS_AUTO: 'off' }, integrationsDir: dir }), false);
  // Sem os modelos do pacote, ou em desenvolvimento, nada liga sozinho, nem com o pedido vindo de fora.
  for (const integrationsDir of [null, undefined]) {
    assert.equal('AIOFFICE_INTEGRATIONS_AUTO' in hubEnvironment({ ...base, env: { AIOFFICE_INTEGRATIONS_AUTO: '1', AIOFFICE_INTEGRATIONS_DIR: '/de/fora' }, integrationsDir }), false);
  }
});

test('a restart waits for the port to come back instead of moving the window to another address', async () => {
  const answers = [false, false, true];
  const slept = [];
  const asked = [];
  const free = await waitForFreePort(4852, { probe: async (port, host) => { asked.push(`${host}:${port}`); return answers.shift(); }, sleep: async (ms) => { slept.push(ms); }, stepMs: 100, timeoutMs: 3000 });
  assert.equal(free, true);
  assert.deepEqual(asked, ['127.0.0.1:4852', '127.0.0.1:4852', '127.0.0.1:4852']);
  assert.deepEqual(slept, [100, 100]);

  // A port that never comes back gives up after the limit; the caller then picks another one.
  let probes = 0;
  assert.equal(await waitForFreePort(4852, { probe: async () => { probes += 1; return false; }, sleep: async () => {}, stepMs: 100, timeoutMs: 300 }), false);
  assert.equal(probes, 4);
  for (const bad of [0, -1, 70000, 4852.5, undefined, '4852']) assert.equal(await waitForFreePort(bad, { probe: async () => true }), false);

  // With a real socket: busy while a server holds it, free right after it closes.
  const server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  assert.equal(await waitForFreePort(port, { timeoutMs: 150, stepMs: 50 }), false);
  setTimeout(() => server.close(), 120);
  assert.equal(await waitForFreePort(port, { timeoutMs: 2000, stepMs: 40 }), true);
});
