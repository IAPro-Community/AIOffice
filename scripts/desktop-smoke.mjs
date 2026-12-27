import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createServer } from 'node:net';

const root = resolve(process.env.AIOFFICE_DESKTOP_SMOKE_ROOT || 'dist/installers');
const target = process.argv[2] || process.platform;

function findApp(base, predicate) {
  if (!existsSync(base)) return undefined;
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const path = join(base, entry.name);
    if (predicate(path, entry)) return path;
    if (entry.isDirectory()) {
      const found = findApp(path, predicate);
      if (found) return found;
    }
  }
}

function executable() {
  if (target === 'win32' || target === 'windows') {
    const app = join(root, 'win-unpacked', 'AIOffice.exe');
    return existsSync(app) ? app : undefined;
  }
  if (target === 'linux') {
    const app = join(root, 'linux-unpacked', 'aioffice');
    return existsSync(app) ? app : undefined;
  }
  if (target === 'darwin' || target === 'macos') {
    const bundle = findApp(root, (path, entry) => entry.isDirectory() && path.endsWith('.app'));
    if (!bundle) return undefined;
    const name = bundle.slice(bundle.lastIndexOf('/') + 1, -4);
    const app = join(bundle, 'Contents', 'MacOS', name);
    return existsSync(app) ? app : undefined;
  }
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

const ORIGIN = 'chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc/';
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

function frame(message) {
  const payload = Buffer.from(JSON.stringify(message), 'utf8');
  const head = Buffer.alloc(4);
  head.writeUInt32LE(payload.length, 0);
  return Buffer.concat([head, payload]);
}

function frames(buffer) {
  const list = [];
  for (let at = 0; at + 4 <= buffer.length;) {
    const size = buffer.readUInt32LE(at);
    list.push(JSON.parse(buffer.subarray(at + 4, at + 4 + size).toString('utf8')));
    at += 4 + size;
  }
  return list;
}

async function bridgeSmoke(normalFolder = false) {
  const resources = windows ? join(dirname(app), 'resources') : target === 'linux' ? join(dirname(app), 'resources') : join(dirname(app), '..', 'Resources');
  const script = join(resources, 'app.asar.unpacked', 'apps', 'desktop', 'native-host.mjs');
  const bat = join(resources, 'aioffice-native-host.bat');
  for (const file of windows ? [script, bat] : [script]) if (!existsSync(file)) throw new Error(`Chrome bridge file is missing from the packaged app: ${file}`);
  const plain = { ...env };
  for (const name of ['AIOFFICE_DESKTOP_SMOKE', 'AIOFFICE_DESKTOP_SMOKE_USERDATA', 'AIOFFICE_DESKTOP_SMOKE_SCREENSHOT']) delete plain[name];
  // Fora do modo de teste o aplicativo usaria a pasta normal dele (no Windows, a do sistema, que não obedece às
  // variáveis de ambiente). O teste aponta a mesma pasta temporária da primeira parte.
  // Com `normalFolder` (só na máquina descartável da montagem, no Windows) nada é apontado: o aplicativo e o
  // ajudante rodam como na máquina de uma pessoa, com as pastas do sistema, para provar esse caminho também.
  if (normalFolder) for (const name of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) {
    if (process.env[name] === undefined) delete plain[name];
    else plain[name] = process.env[name];
  }
  else plain.AIOFFICE_DESKTOP_TEST_USERDATA = userData;
  const realLogFile = join(normalFolder ? join(process.env.APPDATA, 'AIOffice') : userData, 'aioffice.log');
  const readLog = () => (existsSync(realLogFile) ? readFileSync(realLogFile, 'utf8') : '');
  // A primeira parte do teste escreveu no mesmo arquivo: só conta o que vier daqui em diante.
  const already = readLog().length;
  const realLog = () => readLog().slice(already);
  const count = (text) => realLog().split(text).length - 1;
  const healthy = async () => {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
      return response.status === 200 && (await response.json()).name === 'aioffice-hub';
    } catch {
      return false;
    }
  };
  const until = async (check, ms, what) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await check()) return;
      await sleep(400);
    }
    throw new Error(`Chrome bridge smoke: timed out waiting for ${what}.\n--- aioffice.log ---\n${realLog().slice(-12_000)}`);
  };
  /** Um pedido ao ajudante, do jeito que o Chrome faz: pedido pela entrada, respostas pela saída. */
  const ask = (request, ms = 30_000) => new Promise((done, fail) => {
    const child = windows
      ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${bat}" ${ORIGIN} --parent-window=0"`], { cwd: home, env: plain, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, windowsVerbatimArguments: true })
      : spawn(app, [script, ORIGIN], { cwd: home, env: { ...plain, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    let err = '';
    const timer = setTimeout(() => child.kill(), ms);
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => { err += chunk.toString('utf8'); });
    child.once('error', fail);
    child.once('close', (exit) => {
      clearTimeout(timer);
      const replies = frames(Buffer.concat(out));
      const last = replies.at(-1);
      if (exit !== 0 || !last?.final || last.id !== request.id) fail(new Error(`Chrome bridge helper failed on ${request.action} (exit ${exit}; replies ${JSON.stringify(replies)}).\n${err.slice(-4000)}`));
      else done(last);
    });
    child.stdin.write(frame({ v: 1, ...request }));
    child.stdin.end();
  });
  const launch = (extra) => {
    const child = spawn(app, [...args, ...extra], { cwd: home, env: plain, shell: false, detached: !windows, windowsHide: true, stdio: 'ignore' });
    child.unref();
    return child;
  };
  const expect = (reply, state, what) => {
    if (reply.state !== state) throw new Error(`Chrome bridge smoke: ${what} answered ${JSON.stringify(reply)} instead of ${state}.\n--- aioffice.log ---\n${realLog().slice(-12_000)}`);
  };

  expect(await ask({ id: 'smoke-closed', action: 'connect' }), 'stopped', 'connect with the app closed');
  try {
    if (windows) {
      // No Windows o caminho inteiro é o do Chrome: o ajudante liga o aplicativo, abre a janela e o para.
      const started = await ask({ id: 'smoke-start', action: 'connect', startIfStopped: true }, 120_000);
      expect(started, 'ready', 'connect asking to start');
      if (started.port !== port) throw new Error(`Chrome bridge smoke: helper reported port ${started.port}, expected ${port}.`);
    } else {
      launch(['--aioffice-background']);
      await until(healthy, 90_000, 'the hub of the background app');
      expect(await ask({ id: 'smoke-running', action: 'connect', startIfStopped: true }), 'ready', 'connect with the app running');
    }
    await until(() => count('Running in the background without a window.') === 1, 20_000, 'the background start in the log');
    const windowsBefore = count('Desktop window is ready to show.');
    if (windowsBefore !== 0) throw new Error('Chrome bridge smoke: the background app opened a window by itself.');
    const tray = count('Background tray icon is ready.') === 1;
    if (windows) expect(await ask({ id: 'smoke-open', action: 'open' }), 'ready', 'open with the app running');
    else launch([]);
    await until(() => count('Desktop window is ready to show.') === 1, 60_000, 'the window asked by the second launch');
    if (!(await healthy())) throw new Error('Chrome bridge smoke: opening the window stopped the hub.');
    if (windows) expect(await ask({ id: 'smoke-stop', action: 'stop' }, 60_000), 'stopped', 'stop');
    else launch(['--aioffice-stop']);
    await until(async () => !(await healthy()), 30_000, 'the app to stop');
    await until(() => count('Stop requested by another launch of the app.') === 1, 10_000, 'the stop request in the log');
    expect(await ask({ id: 'smoke-after', action: 'connect' }), 'stopped', 'connect after stop');
    return `background start, window on demand and stop all worked; tray icon ${tray ? 'created' : 'not available on this machine'}`;
  } catch (error) {
    // Nada fica rodando depois de uma falha.
    try { launch(['--aioffice-stop']); await sleep(4000); } catch { /* sem o que parar */ }
    throw error;
  }
}

/**
 * Integrações com as ferramentas no aplicativo montado: os modelos vêm de dentro do pacote, a ponte do OMP e os
 * ganchos do Antigravity ligam sozinhos ao abrir (como na 2.x), o gancho gravado roda com o executável do pacote
 * (no Windows, pelo `runner.cmd`), o que foi removido a pedido continua desligado depois de reabrir e volta a
 * ligar a pedido. As ferramentas são arquivos de mentira, nunca executados, e tudo fica na pasta temporária do
 * teste; Claude e Codex ficam de fora desta parte.
 */
async function integrationsSmoke() {
  const resources = target === 'darwin' || target === 'macos' ? join(dirname(app), '..', 'Resources') : join(dirname(app), 'resources');
  if (!existsSync(join(resources, 'integrations', 'manifest.json'))) throw new Error('Integrations smoke: the packaged app has no integrations folder.');
  const fake = (name) => {
    const file = join(tempRoot, windows ? `${name}.cmd` : name);
    writeFileSync(file, windows ? '@exit /b 0\r\n' : '#!/bin/sh\nexit 0\n');
    if (!windows) chmodSync(file, 0o755);
    return file;
  };
  const plain = { ...env, AIOFFICE_DESKTOP_TEST_USERDATA: userData, AIOFFICE_V3_OMP_BIN: fake('omp'), AIOFFICE_V3_AGY: fake('agy'),
    AIOFFICE_V3_CLAUDE_DIR: 'off', AIOFFICE_V3_CODEX_DIR: 'off' };
  for (const name of ['AIOFFICE_DESKTOP_SMOKE', 'AIOFFICE_DESKTOP_SMOKE_USERDATA', 'AIOFFICE_DESKTOP_SMOKE_SCREENSHOT', 'AIOFFICE_V3_TALK',
    'AIOFFICE_INTEGRATIONS_AUTO', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']) delete plain[name];
  const base = `http://127.0.0.1:${port}`;
  const logFile = join(userData, 'aioffice.log');
  const tail = () => (existsSync(logFile) ? readFileSync(logFile, 'utf8').slice(-12_000) : '');
  const call = async (path, method = 'GET') => {
    const response = await fetch(base + path, { method, headers: { Origin: base }, signal: AbortSignal.timeout(5000) });
    return { status: response.status, body: await response.json().catch(() => undefined) };
  };
  const launch = (extra) => spawn(app, [...args, ...extra], { cwd: home, env: plain, shell: false, detached: !windows, windowsHide: true, stdio: 'ignore' }).unref();
  const item = async (id) => (await call('/api/integrations')).body?.items?.find((entry) => entry.id === id);
  const until = async (check, ms, what) => {
    const end = Date.now() + ms;
    let last;
    while (Date.now() < end) {
      try { last = await check(); } catch (error) { last = String(error); }
      if (last === true) return;
      await sleep(400);
    }
    throw new Error(`Integrations smoke: timed out waiting for ${what} (last: ${JSON.stringify(last)}).\n--- aioffice.log ---\n${tail()}`);
  };
  const state = (id, wanted) => until(async () => { const entry = await item(id); return entry?.state === wanted || entry; }, 30_000, `${id} to be ${wanted}`);
  const change = async (id, action) => {
    const reply = await call(`/api/integrations/${id}/${action}`, 'POST');
    if (reply.status !== 202) throw new Error(`Integrations smoke: ${action} of ${id} answered ${reply.status} ${JSON.stringify(reply.body)}.\n--- aioffice.log ---\n${tail()}`);
  };
  const extension = join(home, '.omp', 'agent', 'extensions', 'aioffice-bridge.ts');
  const hooks = join(home, '.gemini', 'config', 'hooks.json');
  const up = () => until(async () => (await call('/api/health')).status === 200, 90_000, 'the hub of the background app');
  const down = async () => {
    launch(['--aioffice-stop']);
    await until(async () => { try { await call('/api/health'); return false; } catch { return true; } }, 30_000, 'the app to stop');
  };
  if (existsSync(extension) || existsSync(hooks)) throw new Error('Integrations smoke: an integration file exists before the app opens.');
  launch(['--aioffice-background']);
  try {
    await up();
    // Ferramenta presente: a integração liga sozinha ao abrir, com a versão lida dos modelos do pacote.
    for (const id of ['omp-bridge', 'antigravity-hooks']) {
      await state(id, 'installed');
      if (!/^\d+\.\d+\.\d+$/.test((await item(id)).installedVersion ?? '')) throw new Error(`Integrations smoke: ${id} has no version from the packaged templates.`);
    }
    if (!existsSync(extension)) throw new Error('Integrations smoke: the OMP bridge file was not written.');
    const command = JSON.parse(readFileSync(hooks, 'utf8')).AiOffice3?.SessionStart?.[0]?.command;
    if (typeof command !== 'string' || !command.includes(windows ? 'runner.cmd' : app)) throw new Error(`Integrations smoke: unexpected Antigravity hook command: ${command}`);
    // O gancho como a ferramenta o chama: pela linha gravada, com o evento na entrada. Sempre responde um JSON.
    const ran = await new Promise((done) => {
      const hook = spawn(command, { shell: true, cwd: home, env: plain, windowsHide: true, timeout: 30_000 });
      let out = '', err = '';
      hook.stdout.on('data', (chunk) => { out += chunk; });
      hook.stderr.on('data', (chunk) => { err += chunk; });
      hook.once('error', (error) => done({ code: -1, out, err: String(error) }));
      hook.once('close', (code) => done({ code, out: out.trim(), err: err.slice(-2000) }));
      hook.stdin.on('error', () => {});
      hook.stdin.end(JSON.stringify({ conversationId: 'smoke' }));
    });
    if (ran.code !== 0 || ran.out !== '{}') throw new Error(`Integrations smoke: the installed hook did not run (${JSON.stringify(ran)}).`);
    const off = async () => {
      for (const id of ['omp-bridge', 'antigravity-hooks']) {
        await change(id, 'remove');
        await state(id, 'missing');
      }
      if (existsSync(extension) || existsSync(hooks)) throw new Error('Integrations smoke: removing left an integration file behind.');
    };
    await off();
    // Removidas a pedido: reabrir o aplicativo não liga de novo.
    await down();
    launch(['--aioffice-background']);
    await up();
    await sleep(5000);
    for (const id of ['omp-bridge', 'antigravity-hooks']) await state(id, 'missing');
    if (existsSync(extension) || existsSync(hooks)) throw new Error('Integrations smoke: a removed integration came back by itself after reopening.');
    // E voltam a ligar a pedido.
    for (const id of ['omp-bridge', 'antigravity-hooks']) {
      await change(id, 'install');
      await state(id, 'installed');
    }
    if (!existsSync(extension) || !existsSync(hooks)) throw new Error('Integrations smoke: installing on request did not write the files.');
    await off();
    return 'OMP bridge and Antigravity hooks turned on by themselves at start, the installed hook ran with the packaged executable, both stayed off after being removed and reopening the app, and both turned on again on request';
  } finally {
    // Nada fica rodando, com ou sem falha.
    try { await down(); } catch { /* já parado */ }
  }
}

const app = executable();
if (!app) throw new Error(`Unpacked AIOffice executable not found for ${target} under ${root}.`);
// Tudo numa pasta temporária: o teste nunca toca nos dados de um AIOffice instalado nesta máquina.
const tempRoot = mkdtempSync(join(tmpdir(), 'aioffice-desktop-smoke-'));
const home = join(tempRoot, 'home');
const appData = join(tempRoot, 'appdata');
const userData = join(appData, 'AIOffice');
const localAppData = join(tempRoot, 'localappdata');
const xdgConfig = join(tempRoot, 'config');
for (const dir of [home, appData, userData, localAppData, xdgConfig]) mkdirSync(dir, { recursive: true });
const port = await freePort();
// Terminal: liga com um Claude Code de mentira (nunca é executado) só para a central testar o módulo de terminal
// de verdade dentro do aplicativo montado. Ela abre um processo de prova; se der certo, anuncia `pty`.
const windows = target === 'win32' || target === 'windows';
const fakeClaude = join(tempRoot, windows ? 'claude.cmd' : 'claude');
writeFileSync(fakeClaude, windows ? '@exit /b 0\r\n' : '#!/bin/sh\nexit 0\n');
if (!windows) chmodSync(fakeClaude, 0o755);
const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  APPDATA: appData,
  LOCALAPPDATA: localAppData,
  XDG_CONFIG_HOME: xdgConfig,
  AIOFFICE_DESKTOP_SMOKE: '1',
  AIOFFICE_DESKTOP_SMOKE_USERDATA: userData,
  AIOFFICE_DISABLE_UPDATES: '1',
  AIOFFICE_V3_PORT: String(port),
  AIOFFICE_V3_TALK: 'off',
  AIOFFICE_V3_PTY: '1',
  AIOFFICE_V3_CLAUDE_BIN: fakeClaude,
  AIOFFICE_V3_CODEX_BIN: 'off',
  AIOFFICE_V3_QUOTA_LIVE: 'off',
  ELECTRON_NO_UPDATER: '1',
};
delete env.AIOFFICE_V3_DATA;
const args = ['--enable-logging=stderr'];
if (target === 'linux') args.push('--no-sandbox');
if (target === 'darwin' || target === 'macos') args.push('--disable-gpu');
// Para rodar numa máquina com tela sem abrir nada nela: AIOFFICE_DESKTOP_SMOKE_EXTRA_ARGS="--ozone-platform=headless".
args.push(...(process.env.AIOFFICE_DESKTOP_SMOKE_EXTRA_ARGS || '').split(' ').filter(Boolean));
const child = spawn(app, args, { cwd: home, env, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
const append = (chunk, stream) => {
  const text = chunk.toString('utf8');
  output += text;
  if (output.length > 256 * 1024) output = output.slice(-256 * 1024);
  if (process.env.AIOFFICE_DESKTOP_SMOKE_VERBOSE === '1') stream.write(text);
};
child.stdout?.on('data', (chunk) => append(chunk, process.stdout));
child.stderr?.on('data', (chunk) => append(chunk, process.stderr));
const timeoutMs = 120_000;
const timer = setTimeout(() => child.kill(), timeoutMs);
const code = await new Promise((resolve, reject) => {
  child.once('error', (error) => { clearTimeout(timer); reject(error); });
  child.once('close', (exitCode) => { clearTimeout(timer); resolve(exitCode); });
});
const logFile = join(userData, 'aioffice.log');
const log = existsSync(logFile) ? readFileSync(logFile, 'utf8') : '';
const expected = [`Hub ready at http://127.0.0.1:${port}`, 'Desktop window is ready to show.', 'Desktop smoke passed'];
const missing = expected.filter((line) => !log.includes(line));
const wroteOfficeData = existsSync(join(userData, 'office3'));
if (code !== 0 || missing.length || !wroteOfficeData) {
  throw new Error(`Packaged desktop smoke failed (exit ${code ?? 'unknown'}; missing: ${missing.join(' | ') || 'nothing'}; data folder: ${wroteOfficeData}).\n${output}\n--- aioffice.log ---\n${log.slice(-24_000)}`);
}
// Segunda parte: a ponte com a extensão do Chrome no aplicativo montado. O ajudante roda como o Chrome o roda
// (no Windows, pelo arquivo .bat que o instalador registra) e o aplicativo liga em segundo plano, abre a janela
// e para. Tudo na mesma pasta temporária e na mesma porta; nada de uma instalação de verdade é tocado.
const bridge = await bridgeSmoke();
// Terceira parte, só na máquina descartável da montagem no Windows: a mesma ponte com a pasta normal do aplicativo.
// Nunca roda no computador de uma pessoa, porque usaria a pasta de dados de verdade dela.
const bridgeNormal = windows && process.env.GITHUB_ACTIONS === 'true' && process.env.APPDATA ? await bridgeSmoke(true) : undefined;
// Quarta parte: as integrações com as ferramentas, a pedido, com os modelos de dentro do pacote.
const integrations = await integrationsSmoke();

const features = /Desktop smoke passed:.* features (\[[^\]]*\])/.exec(log)?.[1] ?? '[]';
const terminal = JSON.parse(features).includes('pty');
if (process.env.AIOFFICE_DESKTOP_SMOKE_KEEP !== '1') rmSync(tempRoot, { recursive: true, force: true });
if (!terminal) {
  // No Linux o módulo é compilado na montagem e foi conferido: faltar é erro. Nos outros sistemas vem pronto
  // do pacote; se não subir, o aplicativo funciona e o terminal aparece desligado, com o motivo na tela.
  const message = `The packaged ${target} app could not start its terminal module (node-pty). Features: ${features}.`;
  if (target === 'linux') throw new Error(message);
  console.log(`::warning::${message}`);
}
console.log(`Packaged ${target} app started its local hub and loaded the screen successfully. Terminal module: ${terminal ? 'working' : 'not working'}.`);
console.log(`Chrome bridge in the packaged ${target} app: ${bridge}.`);
console.log(`Integrations in the packaged ${target} app: ${integrations}.`);
if (bridgeNormal) console.log(`Chrome bridge with the app's normal data folder: ${bridgeNormal}.`);
