import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BACKUP_SUFFIX, detectLinuxInstall, extractDeb, findSystemTool, installDebWithSystem, preparePortableUpdate, swapPortable, systemInstallCommand } from '../linux-install.mjs';

const posix = process.platform !== 'win32';
const linux = process.platform === 'linux';
const tools = (...names) => (name) => (names.includes(name) ? `/usr/bin/${name}` : undefined);

/** Pasta com cara de AIOffice instalado: executável, pacote e o tipo do pacote. */
function fakeApp(dir, { type = 'deb', mark = 'antiga' } = {}) {
  mkdirSync(join(dir, 'resources'), { recursive: true });
  writeFileSync(join(dir, 'aioffice'), `#!/bin/sh\n# ${mark}\n`);
  chmodSync(join(dir, 'aioffice'), 0o755);
  writeFileSync(join(dir, 'resources', 'app.asar'), mark);
  if (type) writeFileSync(join(dir, 'resources', 'package-type'), `${type}\n`);
  return join(dir, 'aioffice');
}

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'aioffice-linux-install-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('AppImage keeps its own update path', () => {
  assert.deepEqual(detectLinuxInstall({ env: { APPIMAGE: '/home/x/AIOffice.AppImage' }, arch: 'x64' }), { kind: 'appimage' });
});

test('a DEB extracted into a folder of the user updates by swapping the folder', { skip: !posix }, (t) => {
  const root = sandbox(t);
  const exe = fakeApp(join(root, 'aioffice-2.4.7'));
  const found = detectLinuxInstall({ execPath: exe, env: {}, arch: 'x64', findTool: tools('dpkg-deb'), dpkgList: join(root, 'no-list') });
  assert.equal(found.kind, 'portable');
  assert.equal(found.exeName, 'aioffice');
  assert.ok(found.appDir.endsWith('aioffice-2.4.7'));
  // Sem `dpkg-deb`, o par `ar` e `tar` serve.
  assert.equal(detectLinuxInstall({ execPath: exe, env: {}, arch: 'x64', findTool: tools('ar', 'tar'), dpkgList: join(root, 'no-list') }).kind, 'portable');
});

test('a package the system knows updates through the system installer', { skip: !posix }, (t) => {
  const root = sandbox(t);
  const exe = fakeApp(join(root, 'opt', 'AIOffice'));
  const list = join(root, 'aioffice.list');
  writeFileSync(list, `/opt\n${exe}\n`);
  const found = detectLinuxInstall({ execPath: exe, env: {}, arch: 'x64', findTool: tools('pkexec', 'apt-get', 'dpkg-deb'), dpkgList: list });
  assert.equal(found.kind, 'deb');
  // Sem a janela de senha do sistema não há como instalar: fica só o aviso.
  assert.deepEqual(detectLinuxInstall({ execPath: exe, env: {}, arch: 'x64', findTool: tools('apt-get', 'dpkg-deb'), dpkgList: list }), { kind: 'other', reason: 'no-system-installer' });
});

test('anything else falls back to the manual notice', { skip: !posix }, (t) => {
  const root = sandbox(t);
  const none = join(root, 'no-list');
  const deb = fakeApp(join(root, 'a'));
  assert.equal(detectLinuxInstall({ execPath: deb, env: {}, arch: 'arm64', findTool: tools('dpkg-deb'), dpkgList: none }).reason, 'arch');
  assert.equal(detectLinuxInstall({ execPath: deb, env: {}, arch: 'x64', findTool: tools(), dpkgList: none }).reason, 'no-extractor');
  assert.equal(detectLinuxInstall({ execPath: deb, env: {}, arch: 'x64', uid: 0, findTool: tools('dpkg-deb'), dpkgList: none }).reason, 'not-writable');
  assert.equal(detectLinuxInstall({ execPath: fakeApp(join(root, 'b'), { type: 'rpm' }), env: {}, arch: 'x64', findTool: tools('dpkg-deb'), dpkgList: none }).reason, 'package-type');
  assert.equal(detectLinuxInstall({ execPath: fakeApp(join(root, 'c'), { type: '' }), env: {}, arch: 'x64', findTool: tools('dpkg-deb'), dpkgList: none }).reason, 'package-type');
  assert.equal(detectLinuxInstall({ execPath: join(root, 'missing', 'aioffice'), env: {}, arch: 'x64', dpkgList: none }).kind, 'other');
});

test('system tools are only looked up by plain name in fixed folders', { skip: !posix }, (t) => {
  const root = sandbox(t);
  writeFileSync(join(root, 'tool'), '#!/bin/sh\n');
  chmodSync(join(root, 'tool'), 0o755);
  writeFileSync(join(root, 'plain'), 'text');
  chmodSync(join(root, 'plain'), 0o644);
  assert.equal(findSystemTool('tool', [root]), join(root, 'tool'));
  assert.equal(findSystemTool('plain', [root]), undefined);
  assert.equal(findSystemTool('../tool', [root]), undefined);
  assert.equal(findSystemTool('missing', [root]), undefined);
});

test('the system install asks for the administrator password and prefers apt-get', async () => {
  assert.deepEqual(systemInstallCommand('/tmp/a.deb', tools('pkexec', 'apt-get', 'dpkg')), { command: '/usr/bin/pkexec', args: ['/usr/bin/apt-get', 'install', '-y', '/tmp/a.deb'] });
  assert.deepEqual(systemInstallCommand('/tmp/a.deb', tools('pkexec', 'dpkg')), { command: '/usr/bin/pkexec', args: ['/usr/bin/dpkg', '-i', '/tmp/a.deb'] });
  assert.equal(systemInstallCommand('a.deb', tools('pkexec', 'apt-get')), undefined);
  assert.equal(systemInstallCommand('/tmp/a.deb', tools('apt-get')), undefined);

  const calls = [];
  const ok = await installDebWithSystem('/tmp/a.deb', { findTool: tools('pkexec', 'apt-get'), run: async (...call) => { calls.push(call); return {}; } });
  assert.deepEqual(ok, { ok: true });
  assert.equal(calls[0][0], '/usr/bin/pkexec');
  const fail = (code) => async () => { throw Object.assign(new Error('falhou'), { code }); };
  assert.equal((await installDebWithSystem('/tmp/a.deb', { findTool: tools('pkexec', 'apt-get'), run: fail(126) })).reason, 'not-authorized');
  assert.equal((await installDebWithSystem('/tmp/a.deb', { findTool: tools('pkexec', 'apt-get'), run: fail(127) })).reason, 'not-authorized');
  assert.equal((await installDebWithSystem('/tmp/a.deb', { findTool: tools('pkexec', 'apt-get'), run: fail(100) })).reason, 'failed');
  assert.equal((await installDebWithSystem('/tmp/a.deb', { findTool: tools(), run: fail(1) })).reason, 'no-system-installer');
});

test('the folder swap keeps the previous copy and cleans up after itself', { skip: !posix }, async (t) => {
  const root = sandbox(t);
  const appDir = join(root, 'aioffice-2.4.7');
  fakeApp(appDir, { mark: 'antiga' });
  const extract = (mark) => async (_deb, target) => { fakeApp(join(target, 'opt', 'AIOffice'), { mark }); };

  const prepared = await preparePortableUpdate({ debPath: '/tmp/a.deb', appDir, exeName: 'aioffice', extract: extract('nova') });
  // Preparar não toca a pasta em uso.
  assert.equal(readFileSync(join(appDir, 'resources', 'app.asar'), 'utf8'), 'antiga');
  const { backupDir } = await swapPortable({ appDir, ...prepared });
  assert.equal(backupDir, `${appDir}${BACKUP_SUFFIX}`);
  assert.equal(readFileSync(join(appDir, 'resources', 'app.asar'), 'utf8'), 'nova');
  assert.equal(readFileSync(join(backupDir, 'resources', 'app.asar'), 'utf8'), 'antiga');
  assert.deepEqual(readdirSync(root).sort(), ['aioffice-2.4.7', `aioffice-2.4.7${BACKUP_SUFFIX}`]);

  // A atualização seguinte guarda só a cópia imediatamente anterior.
  await swapPortable({ appDir, ...(await preparePortableUpdate({ debPath: '/tmp/b.deb', appDir, exeName: 'aioffice', extract: extract('mais nova') })) });
  assert.equal(readFileSync(join(appDir, 'resources', 'app.asar'), 'utf8'), 'mais nova');
  assert.equal(readFileSync(join(backupDir, 'resources', 'app.asar'), 'utf8'), 'nova');
  assert.deepEqual(readdirSync(root).sort(), ['aioffice-2.4.7', `aioffice-2.4.7${BACKUP_SUFFIX}`]);
});

test('an incomplete package or a failed swap leaves the installed copy as it was', { skip: !posix }, async (t) => {
  const root = sandbox(t);
  const appDir = join(root, 'aioffice');
  fakeApp(appDir, { mark: 'antiga' });

  // Pacote sem o aplicativo dentro.
  await assert.rejects(preparePortableUpdate({ debPath: '/tmp/a.deb', appDir, exeName: 'aioffice', extract: async (_deb, target) => { mkdirSync(join(target, 'opt', 'AIOffice', 'resources'), { recursive: true }); } }), /aplicativo completo/);
  // Programa de abrir o pacote falhou.
  await assert.rejects(preparePortableUpdate({ debPath: '/tmp/a.deb', appDir, exeName: 'aioffice', extract: async () => { throw new Error('quebrou'); } }), /quebrou/);
  assert.deepEqual(readdirSync(root), ['aioffice']);

  // Uma sobra de tentativa interrompida some na preparação seguinte.
  mkdirSync(join(root, '.aioffice-update-sobra'));
  const prepared = await preparePortableUpdate({ debPath: '/tmp/a.deb', appDir, exeName: 'aioffice', extract: async (_deb, target) => { fakeApp(join(target, 'opt', 'AIOffice'), { mark: 'nova' }); } });
  assert.equal(existsSync(join(root, '.aioffice-update-sobra')), false);

  // A troca falha no segundo passo: a pasta anterior volta para o lugar.
  rmSync(prepared.nextDir, { recursive: true, force: true });
  await assert.rejects(swapPortable({ appDir, ...prepared }));
  assert.equal(readFileSync(join(appDir, 'resources', 'app.asar'), 'utf8'), 'antiga');
  assert.equal(existsSync(`${appDir}${BACKUP_SUFFIX}`), false);
});

const realTools = linux && findSystemTool('dpkg-deb') && findSystemTool('ar') && findSystemTool('tar');

test('a real DEB opens with dpkg-deb and with ar plus tar', { skip: !realTools }, async (t) => {
  const root = sandbox(t);
  const source = join(root, 'pacote');
  mkdirSync(join(source, 'DEBIAN'), { recursive: true });
  writeFileSync(join(source, 'DEBIAN', 'control'), 'Package: aioffice-teste\nVersion: 9.9.9\nArchitecture: amd64\nMaintainer: teste\nDescription: pacote de teste\n');
  fakeApp(join(source, 'opt', 'AIOffice'), { mark: 'do pacote' });
  writeFileSync(join(source, 'opt', 'AIOffice', 'chrome-sandbox'), 'x');
  chmodSync(join(source, 'opt', 'AIOffice', 'chrome-sandbox'), 0o4755);
  const deb = join(root, 'teste.deb');
  execFileSync(findSystemTool('dpkg-deb'), ['--root-owner-group', '-b', source, deb], { stdio: 'ignore' });

  for (const findTool of [findSystemTool, (name) => (name === 'dpkg-deb' ? undefined : findSystemTool(name))]) {
    const target = mkdtempSync(join(root, 'aberto-'));
    await extractDeb(deb, target, { findTool });
    assert.equal(readFileSync(join(target, 'opt', 'AIOffice', 'resources', 'app.asar'), 'utf8'), 'do pacote');
    assert.deepEqual(readdirSync(target), ['opt']);
  }

  // Do pacote de verdade até a pasta trocada.
  const appDir = join(root, 'instalado');
  fakeApp(appDir, { mark: 'antiga' });
  const prepared = await preparePortableUpdate({ debPath: deb, appDir, exeName: 'aioffice' });
  await swapPortable({ appDir, ...prepared });
  assert.equal(readFileSync(join(appDir, 'resources', 'app.asar'), 'utf8'), 'do pacote');
  assert.equal(readFileSync(join(appDir, 'resources', 'package-type'), 'utf8').trim(), 'deb');
  // Numa pasta do usuário o auxiliar de isolamento fica sem o bit de administrador.
  assert.equal(statSync(join(appDir, 'chrome-sandbox')).mode & 0o7777, 0o755);
});
