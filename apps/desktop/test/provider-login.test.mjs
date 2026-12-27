import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findTerminal, loginScript, openProviderTerminal, shellQuote, terminalArgs } from '../provider-login.mjs';

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aioffice-login-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('o caminho do programa vai entre aspas e caminho com quebra de linha é recusado', () => {
  assert.equal(shellQuote("/pasta com espaço/it's/codex"), "'/pasta com espaço/it'\\''s/codex'");
  assert.throws(() => shellQuote('/a\n/b'));
  assert.throws(() => shellQuote(''));
  assert.throws(() => loginScript('codex', 'C:\\a"b\\codex.exe', 'win32'));
  assert.throws(() => loginScript('outro', '/bin/true', 'linux'));
});

test('só o Codex ganha o comando de login; os outros abrem o programa', () => {
  assert.match(loginScript('codex', '/x/codex', 'linux').content, /^#!\/bin\/sh\n'\/x\/codex' login\n/);
  assert.match(loginScript('claude', '/x/claude', 'linux').content, /^#!\/bin\/sh\n'\/x\/claude'\n/);
  assert.equal(loginScript('omp', '/x/omp', 'darwin').extension, '.command');
  const windows = loginScript('codex', 'C:\\Users\\a%b\\codex.exe', 'win32');
  assert.equal(windows.extension, '.cmd');
  assert.ok(windows.content.includes('"C:\\Users\\a%%b\\codex.exe" login\r\n'));
});

test('o arquivo de login roda em /bin/sh comum, devolve o código do programa e apaga a si mesmo', { skip: process.platform === 'win32' }, (t) => {
  const dir = temp(t);
  const program = join(dir, "pro grama's");
  writeFileSync(program, '#!/bin/sh\necho "rodou $1"\nexit 7\n');
  chmodSync(program, 0o700);
  const file = join(dir, 'login.sh');
  writeFileSync(file, loginScript('codex', program, 'linux').content, { mode: 0o700 });
  let output = '';
  let status = 0;
  try { output = execFileSync('/bin/sh', [file], { input: '\n', encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (error) { status = error.status; output = String(error.stdout); }
  assert.equal(status, 7);
  assert.match(output, /rodou login/);
  assert.match(output, /Pressione Enter para fechar/);
  assert.equal(existsSync(file), false);
});

test('cada terminal recebe o arquivo do seu jeito', () => {
  assert.deepEqual(terminalArgs('/usr/bin/gnome-terminal', '/f.sh'), ['--', '/bin/sh', '/f.sh']);
  assert.deepEqual(terminalArgs('/usr/bin/kitty', '/f.sh'), ['/bin/sh', '/f.sh']);
  assert.deepEqual(terminalArgs('/usr/bin/xterm', '/f.sh'), ['-e', '/bin/sh', '/f.sh']);
});

test('o terminal é procurado só nas pastas do PATH, na ordem de preferência', () => {
  const has = new Set([join('/b', 'xterm'), join('/a', 'konsole')]);
  const canRun = (path) => { if (!has.has(path)) throw new Error('não'); return true; };
  assert.equal(findTerminal(['gnome-terminal', 'konsole', 'xterm'], { PATH: ['/a', '/b'].join(process.platform === 'win32' ? ';' : ':') }, canRun), join('/a', 'konsole'));
  assert.equal(findTerminal(['gnome-terminal'], { PATH: '/a' }, canRun), undefined);
  assert.equal(findTerminal(['xterm'], {}, canRun), undefined);
});

test('no Linux abre o terminal achado, com o arquivo privado na pasta das ferramentas', { skip: process.platform === 'win32' }, async (t) => {
  const dir = temp(t);
  const bin = join(dir, 'bin');
  execFileSync('mkdir', [bin]);
  writeFileSync(join(bin, 'xterm'), '#!/bin/sh\n');
  chmodSync(join(bin, 'xterm'), 0o700);
  const calls = [];
  const spawnImpl = (command, args, options) => {
    const child = new EventEmitter();
    child.unref = () => { calls.push('unref'); };
    calls.push({ command, args, options });
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
  const result = await openProviderTerminal({ id: 'claude', executable: '/x/claude', toolsDir: join(dir, 'provider-tools'), platform: 'linux', env: { PATH: bin }, spawnImpl, cwd: dir });
  assert.deepEqual(result, { ok: true });
  const [file] = readdirSync(join(dir, 'provider-tools', 'login'));
  assert.match(file, /^aioffice-claude-[0-9a-f]{16}\.sh$/);
  const full = join(dir, 'provider-tools', 'login', file);
  assert.equal(statSync(full).mode & 0o777, 0o700);
  assert.match(readFileSync(full, 'utf8'), /^#!\/bin\/sh\n'\/x\/claude'\n/);
  assert.equal(calls[0].command, join(bin, 'xterm'));
  assert.deepEqual(calls[0].args, ['-e', '/bin/sh', full]);
  assert.equal(calls[0].options.shell, false);
  assert.equal(calls[0].options.detached, true);
  assert.equal(calls[1], 'unref');
});

test('sem terminal, ou se ele não abrir, nada fica para trás e a pessoa recebe o motivo', { skip: process.platform === 'win32' }, async (t) => {
  const dir = temp(t);
  const none = await openProviderTerminal({ id: 'omp', executable: '/x/omp', toolsDir: dir, platform: 'linux', env: { PATH: join(dir, 'vazio') } });
  assert.equal(none.ok, false);
  assert.match(none.error, /Nenhum terminal/);
  assert.deepEqual(readdirSync(join(dir, 'login')), []);

  const refused = await openProviderTerminal({ id: 'omp', executable: '/x/omp', toolsDir: dir, platform: 'darwin', openPath: async () => 'recusado' });
  assert.deepEqual(refused, { ok: false, error: 'Não foi possível abrir o terminal: recusado' });
  assert.deepEqual(readdirSync(join(dir, 'login')), []);

  const opened = await openProviderTerminal({ id: 'omp', executable: '/x/omp', toolsDir: dir, platform: 'darwin', openPath: async () => '' });
  assert.deepEqual(opened, { ok: true });
  assert.equal(readdirSync(join(dir, 'login')).length, 1);

  const bad = await openProviderTerminal({ id: 'omp', executable: '/x/o\nmp', toolsDir: dir, platform: 'linux', env: {} });
  assert.equal(bad.ok, false);
});
