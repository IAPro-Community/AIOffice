import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
