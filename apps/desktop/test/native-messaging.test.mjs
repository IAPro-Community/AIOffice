// Ponte com a extensão do Chrome: formato das mensagens, quem pode chamar e o que o ajudante faz com cada pedido.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromeHelperState, NATIVE_REGISTRY_KEY, registryDefaultValue,
  BACKGROUND_FLAG,
  NATIVE_EXTENSION_ORIGIN,
  NATIVE_HOST_NAME,
  STOP_FLAG,
  callerAllowed,
  createNativeFrameDecoder,
  createNativeHost,
  encodeNativeFrame,
  findRunningHub,
  hubPorts,
  validateNativeRequest,
} from '../native-messaging.mjs';

const desktopDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = join(desktopDir, '..', '..');

function decodeAll(buffer) {
  const messages = [];
  const decoder = createNativeFrameDecoder((message) => messages.push(message), { onError: (error) => { throw error; } });
  decoder.push(buffer);
  decoder.end();
  return messages;
}

/** Um ajudante com aplicativo e central de mentira; o relógio anda só quando o ajudante "dorme". */
function fakeWorld({ hub, onLaunch } = {}) {
  const world = { hub, sent: [], launches: [], clock: 0 };
  world.host = createNativeHost({
    send: (message) => world.sent.push(message),
    launch: async (args) => {
      world.launches.push(args);
      await onLaunch?.(args, world);
    },
    findHub: async () => world.hub,
    sleep: async (ms) => { world.clock += ms; world.tick?.(world); },
    now: () => world.clock,
  });
  return world;
}

test('formato do Chrome: quatro bytes de tamanho e o texto, inteiro, partido ou em fila', () => {
  const first = encodeNativeFrame({ v: 1, id: 'a', action: 'connect' });
  assert.equal(first.readUInt32LE(0), first.length - 4);
  const both = Buffer.concat([first, encodeNativeFrame({ v: 1, id: 'b', action: 'stop', texto: 'ação' })]);
  assert.deepEqual(decodeAll(both).map((m) => m.id), ['a', 'b']);

  const seen = [];
  const decoder = createNativeFrameDecoder((message) => seen.push(message));
  for (const byte of both) decoder.push(Buffer.from([byte]));
  assert.deepEqual(seen.map((m) => [m.id, m.texto]), [['a', undefined], ['b', 'ação']]);

  const errors = [];
  const strict = createNativeFrameDecoder(() => assert.fail('não deveria aceitar'), { maxBytes: 8, onError: (error) => errors.push(error.message) });
  strict.push(both);
  strict.push(both);
  assert.equal(errors.length, 1, 'depois de uma mensagem grande demais, a conversa é encerrada');
  const cut = [];
  const partial = createNativeFrameDecoder(() => {}, { onError: (error) => cut.push(error.message) });
  partial.push(first.subarray(0, 6));
  partial.end();
  assert.equal(cut.length, 1);
  assert.throws(() => encodeNativeFrame({ grande: 'x'.repeat(1024 * 1024) }), RangeError);
});

test('pedidos: só ligar, abrir e parar, na versão certa', () => {
  assert.equal(validateNativeRequest({ v: 1, id: 'p1', action: 'connect', startIfStopped: true }), undefined);
  assert.equal(validateNativeRequest({ v: 1, id: 'p1', action: 'open' }), undefined);
  assert.equal(validateNativeRequest({ v: 1, id: 'p1', action: 'stop' }), undefined);
  for (const bad of [null, [], 'connect', { v: 2, id: 'p1', action: 'connect' }, { v: 1, id: '', action: 'connect' }, { v: 1, id: 'x'.repeat(81), action: 'connect' },
    { v: 1, id: 'p1', action: 'agent-message' }, { v: 1, id: 'p1', action: 'apagar' }, { v: 1, id: 'p1', action: 'connect', startIfStopped: 'sim' }]) {
    assert.equal(typeof validateNativeRequest(bad), 'string');
  }
});

test('quem pode chamar: só a extensão oficial, a mesma da 2.x', () => {
  assert.equal(NATIVE_HOST_NAME, 'com.iapro.aioffice');
  assert.equal(callerAllowed([NATIVE_EXTENSION_ORIGIN, '--parent-window=0']), true);
  assert.equal(callerAllowed(['--parent-window=0']), false);
  assert.equal(callerAllowed(['chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/']), false);
  assert.equal(callerAllowed([NATIVE_EXTENSION_ORIGIN, 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/']), false);
  assert.equal(callerAllowed([NATIVE_EXTENSION_ORIGIN.slice(0, -1)]), false);
  assert.equal(callerAllowed(undefined), false);
});

test('portas: a pedida, ou a faixa do aplicativo; só vale quem responde como a central do AIOffice', async () => {
  assert.deepEqual(hubPorts({}), [4850, 4851, 4852, 4853, 4854, 4855, 4856, 4857, 4858, 4859]);
  assert.deepEqual(hubPorts({ AIOFFICE_V3_PORT: '5123' }), [5123]);
  const asked = [];
  const fetchFn = async (url) => {
    asked.push(url);
    if (url.includes(':4852/')) return new Response(JSON.stringify({ ok: true, name: 'aioffice-hub', version: '3.0.0' }), { status: 200 });
    if (url.includes(':4850/')) return new Response(JSON.stringify({ ok: true, name: 'outro-programa' }), { status: 200 });
    if (url.includes(':4851/')) return new Response('<html>', { status: 200 });
    throw new TypeError('fetch failed');
  };
  assert.deepEqual(await findRunningHub({ fetch: fetchFn }), { port: 4852, version: '3.0.0' });
  assert.equal(asked.every((url) => url.startsWith('http://127.0.0.1:') && url.endsWith('/api/health')), true, 'só fala com este computador');
  assert.equal(await findRunningHub({ fetch: async () => { throw new TypeError('fetch failed'); } }), undefined);
});

test('conectar: aberto responde na hora; fechado só liga quando o painel pede', async () => {
  const open = fakeWorld({ hub: { port: 4851, version: '3.0.0' } });
  await open.host.handle({ v: 1, id: 'c1', action: 'connect', startIfStopped: true });
  assert.deepEqual(open.sent, [{ v: 1, id: 'c1', type: 'status', state: 'ready', capabilities: ['background', 'open', 'stop'], final: true, port: 4851, version: '3.0.0' }]);
  assert.deepEqual(open.launches, [], 'já aberto: não abre outra cópia');

  const closed = fakeWorld();
  await closed.host.handle({ v: 1, id: 'c2', action: 'connect' });
  assert.deepEqual(closed.sent.map((m) => [m.state, m.final]), [['stopped', true]]);
  assert.deepEqual(closed.launches, []);

  const starting = fakeWorld();
  starting.tick = (world) => { if (world.clock >= 25_000) world.hub = { port: 4850 }; };
  await starting.host.handle({ v: 1, id: 'c3', action: 'connect', startIfStopped: true });
  assert.deepEqual(starting.launches, [[BACKGROUND_FLAG], [BACKGROUND_FLAG]], 'liga sem janela, como na 2.x; sem resposta em 8 segundos, chama mais uma vez e só uma');
  assert.deepEqual(starting.sent.map((m) => m.state), ['starting', 'starting', 'starting', 'ready'], 'enquanto liga, avisa o painel a cada 10 segundos');
  assert.deepEqual([starting.sent.at(-1).port, starting.sent.at(-1).started, starting.sent.at(-1).final], [4850, true, true]);
  assert.equal(starting.sent.filter((m) => m.final).length, 1);

  const quick = fakeWorld();
  quick.tick = (world) => { if (world.clock >= 2_000) world.hub = { port: 4850 }; };
  await quick.host.handle({ v: 1, id: 'c4', action: 'connect', startIfStopped: true });
  assert.deepEqual(quick.launches, [[BACKGROUND_FLAG]], 'ligou logo: uma chamada só');

  // O AIOffice anterior ainda estava terminando: a primeira chamada não liga nada, a segunda liga.
  const late = fakeWorld({ onLaunch: (_args, world) => { if (world.launches.length === 2) world.hub = { port: 4852 }; } });
  await late.host.handle({ v: 1, id: 'c5', action: 'connect', startIfStopped: true });
  assert.deepEqual(late.launches, [[BACKGROUND_FLAG], [BACKGROUND_FLAG]]);
  assert.deepEqual([late.sent.at(-1).state, late.sent.at(-1).port, late.sent.at(-1).final], ['ready', 4852, true]);
});

test('ligar que não dá certo: o painel recebe o motivo, uma vez', async () => {
  const never = fakeWorld();
  await never.host.handle({ v: 1, id: 'f1', action: 'connect', startIfStopped: true });
  assert.equal(never.clock >= 75_000, true);
  assert.deepEqual([never.sent.at(-1).state, never.sent.at(-1).final], ['error', true]);
  assert.match(never.sent.at(-1).message, /não respondeu a tempo/);

  const broken = fakeWorld({ onLaunch: async () => { throw new Error('arquivo não encontrado'); } });
  await broken.host.handle({ v: 1, id: 'f2', action: 'open' });
  assert.deepEqual(broken.sent.map((m) => [m.state, m.final]), [['error', true]]);
  assert.match(broken.sent[0].message, /arquivo não encontrado/);

  const invalid = fakeWorld({ hub: { port: 4850 } });
  await invalid.host.handle({ v: 1, id: 'f3', action: 'terminal-open' });
  await invalid.host.handle('lixo');
  assert.deepEqual(invalid.sent.map((m) => [m.id, m.state, m.final]), [['f3', 'error', true], ['', 'error', true]]);
  assert.deepEqual(invalid.launches, []);
});

test('abrir e parar: chama o próprio aplicativo e confere se a central subiu ou desceu', async () => {
  const running = fakeWorld({ hub: { port: 4850 } });
  await running.host.handle({ v: 1, id: 'o1', action: 'open' });
  assert.deepEqual(running.launches, [[]], 'aberto: chamar de novo só traz a janela');
  assert.deepEqual([running.sent[0].state, running.sent[0].opened, running.sent[0].final], ['ready', true, true]);

  const closed = fakeWorld({ onLaunch: (_args, world) => { world.hub = { port: 4853 }; } });
  await closed.host.handle({ v: 1, id: 'o2', action: 'open' });
  assert.deepEqual(closed.launches, [[]], 'fechado: abre com a janela');
  assert.deepEqual(closed.sent.map((m) => m.state), ['starting', 'ready']);

  const stopping = fakeWorld({ hub: { port: 4850 } });
  stopping.tick = (world) => { if (world.clock >= 2_000) world.hub = undefined; };
  await stopping.host.handle({ v: 1, id: 's1', action: 'stop' });
  assert.deepEqual(stopping.launches, [[STOP_FLAG]]);
  assert.deepEqual(stopping.sent.map((m) => [m.state, m.final]), [['stopped', true]]);

  const already = fakeWorld();
  await already.host.handle({ v: 1, id: 's2', action: 'stop' });
  assert.deepEqual(already.launches, []);
  assert.equal(already.sent[0].state, 'stopped');

  const stuck = fakeWorld({ hub: { port: 4850 } });
  await stuck.host.handle({ v: 1, id: 's3', action: 'stop' });
  assert.deepEqual([stuck.sent[0].state, stuck.sent[0].final], ['error', true]);
  assert.match(stuck.sent[0].message, /não parou/);
});

/** Roda o ajudante de verdade como o Chrome roda: pedidos pela entrada, respostas pela saída, e a entrada fecha. */
function runHost(command, args, requests, env = {}, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, ...options });
    const out = [];
    let err = '';
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => { err += chunk.toString('utf8'); });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, out: Buffer.concat(out), err }));
    for (const request of requests) child.stdin.write(encodeNativeFrame(request));
    child.stdin.end();
  });
}

async function fakeHubServer() {
  const server = createServer((request, response) => {
    if (request.url === '/api/health') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ ok: true, name: 'aioffice-hub', version: '3.9.9' }));
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return { port: server.address().port, close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); }) };
}

test('ajudante de verdade: responde pela saída no formato do Chrome e sai quando o painel desliga', async () => {
  const hub = await fakeHubServer();
  const script = join(desktopDir, 'native-host.mjs');
  try {
    const up = await runHost(process.execPath, [script, NATIVE_EXTENSION_ORIGIN, '--parent-window=0'], [
      { v: 1, id: 'r1', action: 'connect', startIfStopped: true },
      { v: 1, id: 'r2', action: 'apagar' },
    ], { AIOFFICE_V3_PORT: String(hub.port) });
    assert.equal(up.code, 0, up.err);
    assert.deepEqual(decodeAll(up.out).map((m) => [m.id, m.state, m.final, m.port, m.version]), [['r1', 'ready', true, hub.port, '3.9.9'], ['r2', 'error', true, undefined, undefined]]);
  } finally {
    await hub.close();
  }

  const down = await runHost(process.execPath, [script, NATIVE_EXTENSION_ORIGIN], [{ v: 1, id: 'r3', action: 'connect' }, { v: 1, id: 'r4', action: 'stop' }], { AIOFFICE_V3_PORT: String(hub.port) });
  assert.equal(down.code, 0, down.err);
  assert.deepEqual(decodeAll(down.out).map((m) => [m.id, m.state, m.final]), [['r3', 'stopped', true], ['r4', 'stopped', true]]);

  const stranger = await runHost(process.execPath, [script, 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/'], [{ v: 1, id: 'r5', action: 'connect', startIfStopped: true }]);
  assert.equal(stranger.code, 2);
  assert.equal(stranger.out.length, 0, 'outra extensão não recebe resposta nenhuma');

  const garbage = await runHost(process.execPath, [script, NATIVE_EXTENSION_ORIGIN], []);
  assert.equal(garbage.code, 0);
  assert.equal(garbage.out.length, 0);
});

test('Windows: o arquivo que o Chrome chama repassa a origem e a conversa ao ajudante', { skip: process.platform !== 'win32' && 'só existe no instalador do Windows' }, async () => {
  // Mesma arrumação da pasta instalada, com o Node no lugar do AIOffice.exe (o arquivo .bat é o de verdade).
  const root = mkdtempSync(join(tmpdir(), 'aioffice native host '));
  try {
    const resources = join(root, 'resources');
    const unpacked = join(resources, 'app.asar.unpacked', 'apps', 'desktop');
    mkdirSync(unpacked, { recursive: true });
    copyFileSync(process.execPath, join(root, 'AIOffice.exe'));
    copyFileSync(join(desktopDir, 'aioffice-native-host.bat'), join(resources, 'aioffice-native-host.bat'));
    for (const file of ['native-host.mjs', 'native-messaging.mjs', 'paths.mjs']) copyFileSync(join(desktopDir, file), join(unpacked, file));
    const hub = await fakeHubServer();
    try {
      const bat = join(resources, 'aioffice-native-host.bat');
      const result = await runHost(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${bat}" ${NATIVE_EXTENSION_ORIGIN} --parent-window=0"`], [{ v: 1, id: 'w1', action: 'connect' }], { AIOFFICE_V3_PORT: String(hub.port) }, { windowsVerbatimArguments: true });
      assert.equal(result.code, 0, result.err);
      assert.deepEqual(decodeAll(result.out).map((m) => [m.id, m.state, m.port]), [['w1', 'ready', hub.port]], 'nada além das respostas pode sair pela saída');
    } finally {
      await hub.close();
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('instalador e pacote: o ajudante vai junto, fora do pacote compactado, e é registrado só para a extensão oficial', () => {
  const builder = readFileSync(join(desktopDir, 'electron-builder.config.cjs'), 'utf8');
  for (const file of ['apps/desktop/native-host.mjs', 'apps/desktop/native-messaging.mjs']) {
    assert.equal(builder.split(`'${file}'`).length - 1, 2, `${file} precisa estar na lista de arquivos e fora do pacote compactado`);
  }
  assert.match(builder, /from: 'apps\/desktop\/aioffice-native-host\.bat', to: 'aioffice-native-host\.bat'/);
  const nsh = readFileSync(join(desktopDir, 'installer.nsh'), 'utf8');
  const manifest = /FileWrite \$0 "(.+)"\r?\n/.exec(nsh)?.[1].replaceAll('$\\"', '"');
  assert.deepEqual(JSON.parse(manifest), {
    name: NATIVE_HOST_NAME,
    description: 'AIOffice Chrome companion',
    path: 'aioffice-native-host.bat',
    type: 'stdio',
    allowed_origins: [NATIVE_EXTENSION_ORIGIN],
  });
  assert.match(nsh, /WriteRegStr HKCU "Software\\Google\\Chrome\\NativeMessagingHosts\\com\.iapro\.aioffice" "" "\$INSTDIR\\resources\\aioffice-native-host\.json"/);
  assert.match(nsh, /!macro customUnInstall[\s\S]+DeleteRegKey HKCU "Software\\Google\\Chrome\\NativeMessagingHosts\\com\.iapro\.aioffice"/);
  const bat = readFileSync(join(desktopDir, 'aioffice-native-host.bat'), 'utf8');
  assert.match(bat, /^@echo off\r?\n/);
  assert.match(bat, /set ELECTRON_RUN_AS_NODE=1\r?\n"%~dp0\.\.\\AIOffice\.exe" "%~dp0app\.asar\.unpacked\\apps\\desktop\\native-host\.mjs" %\*/);
  const extension = JSON.parse(readFileSync(join(repoDir, 'apps', 'chrome-extension', 'manifest.json'), 'utf8'));
  assert.equal(extension.permissions.includes('nativeMessaging'), true);
  const main = readFileSync(join(desktopDir, 'main.mjs'), 'utf8');
  assert.match(main, /process\.argv\.includes\(BACKGROUND_FLAG\)/);
  assert.match(main, /process\.argv\.includes\(STOP_FLAG\)/);
});

test('aba Extensão: no Windows diz se o ajudante está registrado para esta cópia; nos outros sistemas avisa que não existe', async () => {
  assert.equal(registryDefaultValue('\r\nHKEY_CURRENT_USER\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.iapro.aioffice\r\n    (Padrão)    REG_SZ    C:\\Users\\Ana Maria\\AppData\\Local\\Programs\\AIOffice\\resources\\aioffice-native-host.json\r\n\r\n'),
    'C:\\Users\\Ana Maria\\AppData\\Local\\Programs\\AIOffice\\resources\\aioffice-native-host.json');
  assert.equal(registryDefaultValue('ERRO: O sistema não pôde encontrar a chave'), undefined);
  assert.equal(NATIVE_REGISTRY_KEY, 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.iapro.aioffice');

  const resourcesPath = 'C:\\Programas\\AIOffice\\resources';
  const files = new Set([`${resourcesPath}\\aioffice-native-host.json`, `${resourcesPath}\\aioffice-native-host.bat`]);
  const ask = (registered, exists = (file) => files.has(file)) => chromeHelperState({ platform: 'win32', resourcesPath, readRegistry: async () => registered, fileExists: exists, now: () => 7 });

  const ready = await ask('c:\\programas\\aioffice\\RESOURCES\\aioffice-native-host.json');
  assert.deepEqual([ready.state, ready.hostInstalled, ready.supported, ready.canRepair, ready.checkedAt], ['ready', true, true, false, 7]);
  assert.equal((await ask(undefined)).state, 'missing', 'sem registro');
  assert.equal((await ask('D:\\Outra\\resources\\aioffice-native-host.json')).state, 'missing', 'registro de outra cópia');
  assert.equal((await ask(`${resourcesPath}\\aioffice-native-host.json`, () => false)).state, 'missing', 'arquivos apagados');
  const failing = await chromeHelperState({ platform: 'win32', resourcesPath, readRegistry: async () => { throw new Error('reg'); }, fileExists: () => true });
  assert.equal(failing.state, 'missing');

  for (const platform of ['linux', 'darwin']) {
    const other = await chromeHelperState({ platform, resourcesPath: '/opt/AIOffice/resources', readRegistry: async () => { throw new Error('não deve consultar'); }, fileExists: () => true });
    assert.deepEqual([other.state, other.supported, other.hostInstalled, other.canRepair], ['unsupported', false, false, false]);
    assert.match(other.message, /só existe no Windows/);
  }
});
