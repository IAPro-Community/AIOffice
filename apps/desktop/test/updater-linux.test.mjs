import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createUpdater } from '../updater.mjs';
import { fakeRelease } from './fake-release.mjs';

// A escolha do caminho depende do sistema em que o aplicativo roda; estes caminhos só existem no Linux.
const linux = process.platform === 'linux';

function harness(t, { kind, currentVersion = '3.0.0', answers = [0, 0], linuxTools }) {
  const userData = mkdtempSync(join(tmpdir(), 'aioffice-updater-linux-'));
  t.after(() => rmSync(userData, { recursive: true, force: true }));
  const release = fakeRelease();
  const events = [];
  const states = [];
  const boxes = [];
  let finished;
  const done = new Promise((resolve) => { finished = resolve; });
  const updater = createUpdater({
    app: {
      isPackaged: true,
      getVersion: () => currentVersion,
      getPath: () => userData,
      relaunch: () => events.push('relaunch'),
      quit: () => { events.push('quit'); finished(); },
    },
    dialog: {
      showMessageBox: async (options) => {
        boxes.push(options);
        if (options.type === 'error') finished();
        return { response: answers.length ? answers.shift() : 1 };
      },
    },
    shell: { openExternal: () => events.push('open-releases') },
    autoUpdater: {},
    getWindow: () => undefined,
    writeLog: (level, message) => events.push(`log:${level}:${message}`),
    onState: (state) => states.push(state.state),
    stopServices: async () => { events.push('stop-services'); },
    allowQuit: () => events.push('allow-quit'),
    release: {},
    // Ambiente vazio: o teste não depende de como quem o roda foi aberto.
    env: {},
    linuxInstall: { kind, appDir: '/home/x/.local/opt/aioffice', exeName: 'aioffice' },
    fetchImpl: release.fetchImpl,
    linuxTools: linuxTools(events),
  });
  return { updater, events, states, boxes, done, userData, release };
}

test('a folder copy downloads the package, swaps the folder and only then restarts', { skip: !linux }, async (t) => {
  const { updater, events, states, boxes, done, userData } = harness(t, {
    kind: 'portable',
    linuxTools: (log) => ({
      installDebWithSystem: async () => { throw new Error('caminho errado'); },
      preparePortableUpdate: async (input) => { log.push(`prepare:${input.debPath}:${input.appDir}:${input.exeName}`); return { staging: '/s', nextDir: '/s/opt/AIOffice' }; },
      swapPortable: async (input) => { log.push(`swap:${input.appDir}:${input.nextDir}`); return { backupDir: `${input.appDir}.anterior` }; },
    }),
  });
  assert.deepEqual(await updater.check(true), { ok: true, available: true, version: '3.1.0' });
  await done;
  const deb = join(userData, 'updates', 'AIOffice-Setup-Linux-x64-3.1.0.deb');
  assert.deepEqual(events.filter((event) => !event.startsWith('log:')), [
    `prepare:${deb}:/home/x/.local/opt/aioffice:aioffice`,
    'swap:/home/x/.local/opt/aioffice:/s/opt/AIOffice',
    'stop-services',
    'allow-quit',
    'relaunch',
    'quit',
  ]);
  assert.ok(events.some((event) => event.includes('previous copy was kept at /home/x/.local/opt/aioffice.anterior')));
  for (const state of ['checking', 'available', 'downloading', 'downloaded', 'installing']) assert.ok(states.includes(state), state);
  assert.equal(boxes.length, 2);
  assert.match(boxes[1].detail, /troca a pasta do aplicativo/);
  assert.equal(updater.state().latestVersion, '3.1.0');
});

test('a system package is installed by the system and the app restarts after it', { skip: !linux }, async (t) => {
  const { updater, events, boxes, done, userData } = harness(t, {
    kind: 'deb',
    linuxTools: (log) => ({
      installDebWithSystem: async (path) => { log.push(`system-install:${path}`); return { ok: true }; },
      preparePortableUpdate: async () => { throw new Error('caminho errado'); },
      swapPortable: async () => { throw new Error('caminho errado'); },
    }),
  });
  await updater.check(true);
  await done;
  assert.deepEqual(events, [`system-install:${join(userData, 'updates', 'AIOffice-Setup-Linux-x64-3.1.0.deb')}`, 'stop-services', 'allow-quit', 'relaunch', 'quit']);
  assert.match(boxes[1].detail, /senha de administrador/);
});

test('a refused password or a failed swap keeps the app open on the current version', { skip: !linux }, async (t) => {
  const refused = harness(t, {
    kind: 'deb',
    linuxTools: () => ({ installDebWithSystem: async () => ({ ok: false, reason: 'not-authorized' }) }),
  });
  await refused.updater.check(true);
  await refused.done;
  assert.deepEqual(refused.events, []);
  assert.equal(refused.updater.state().state, 'error');
  assert.equal(refused.boxes.at(-1).message, 'A instalação não foi autorizada.');

  const broken = harness(t, {
    kind: 'portable',
    linuxTools: () => ({
      preparePortableUpdate: async () => ({ staging: '/s', nextDir: '/s/opt/AIOffice' }),
      swapPortable: async () => { throw new Error('sem permissão'); },
    }),
  });
  await broken.updater.check(true);
  await broken.done;
  assert.deepEqual(broken.events.filter((event) => !event.startsWith('log:')), []);
  assert.ok(broken.events.some((event) => event.startsWith('log:error:') && event.includes('sem permissão')));
  assert.equal(broken.updater.state().state, 'error');
});

test('nothing is downloaded when the installed version is the latest or the person says later', { skip: !linux }, async (t) => {
  const current = harness(t, { kind: 'portable', currentVersion: '3.1.0', linuxTools: () => ({}) });
  assert.deepEqual(await current.updater.check(), { ok: true, available: false, version: '3.1.0' });
  assert.equal(current.updater.state().state, 'current');
  assert.deepEqual(current.release.requests.length, 1);

  const later = harness(t, { kind: 'portable', answers: [1], linuxTools: () => ({}) });
  await later.updater.check(true);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(later.release.requests.length, 1);
  assert.equal(later.updater.state().state, 'available');
});

test('an install with no safe path only explains where to download', { skip: !linux }, async (t) => {
  const manual = harness(t, { kind: 'other', linuxTools: () => ({}) });
  manual.updater.start();
  assert.equal(manual.updater.state().state, 'manual');
  assert.deepEqual(await manual.updater.check(true), { ok: false, reason: 'use-system-package-manager' });
  assert.deepEqual(manual.events, ['open-releases']);
  assert.equal(manual.release.requests.length, 0);
});

test('a check asked by the screen shows no notice window, but still asks before downloading', { skip: !linux }, async (t) => {
  const current = harness(t, { kind: 'portable', currentVersion: '3.1.0', linuxTools: () => ({}) });
  assert.equal(current.updater.mode(), 'linux-portable');
  assert.deepEqual(await current.updater.check(true, { quiet: true }), { ok: true, available: false, version: '3.1.0' });
  assert.equal(current.updater.state().state, 'current');
  assert.equal(current.boxes.length, 0);

  const loud = harness(t, { kind: 'portable', currentVersion: '3.1.0', linuxTools: () => ({}) });
  await loud.updater.check(true);
  assert.equal(loud.boxes.length, 1);

  const manual = harness(t, { kind: 'other', linuxTools: () => ({}) });
  assert.equal(manual.updater.mode(), 'manual');
  assert.deepEqual(await manual.updater.check(true, { quiet: true }), { ok: false, reason: 'use-system-package-manager' });
  assert.deepEqual(manual.events, []);
  assert.equal(manual.boxes.length, 0);

  const available = harness(t, { kind: 'portable', answers: [1], linuxTools: () => ({}) });
  assert.deepEqual(await available.updater.check(true, { quiet: true }), { ok: true, available: true, version: '3.1.0' });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(available.boxes.length, 1);
  assert.deepEqual(available.boxes[0].buttons, ['Baixar atualização', 'Mais tarde']);
  assert.equal(available.updater.state().state, 'available');
});
