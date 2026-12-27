// Abre o programa oficial (Codex, Claude Code ou OMP) num terminal para a pessoa entrar na própria conta.
// O login acontece no programa e no provedor: o AIOffice não pede, não lê e não guarda senha nem token.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { accessSync, chmodSync, constants, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export const LOGIN_IDS = Object.freeze(['codex', 'claude', 'omp']);
export const LOGIN_TERMINALS = Object.freeze(['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xterm', 'kitty']);
const LOGIN_FOLDER = 'login';

export function shellQuote(value) {
  if (typeof value !== 'string' || !value || /[\r\n\0]/.test(value)) throw new Error('O caminho do programa não pode ser aberto num terminal com segurança.');
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/** Texto do arquivo que o terminal roda: chama o programa, avisa que acabou e apaga a si mesmo. */
export function loginScript(id, executable, platform = process.platform) {
  if (!LOGIN_IDS.includes(id)) throw new Error('Programa não permitido.');
  // Só o Codex tem um comando próprio de login; os outros pedem a conta ao abrir.
  const command = id === 'codex' ? ' login' : '';
  if (platform === 'win32') {
    if (typeof executable !== 'string' || !executable || /["\r\n\0]/.test(executable)) throw new Error('O caminho do programa não pode ser aberto num terminal com segurança.');
    return {
      extension: '.cmd',
      mode: 0o600,
      content: `@echo off\r\nsetlocal DisableDelayedExpansion\r\n"${executable.replaceAll('%', '%%')}"${command}\r\nset "AIOFFICE_LOGIN_EXIT=%ERRORLEVEL%"\r\necho.\r\necho O login foi encerrado. Esta janela pode ser fechada.\r\npause\r\ndel "%~f0" >nul 2>&1\r\nexit /b %AIOFFICE_LOGIN_EXIT%\r\n`,
    };
  }
  return {
    extension: platform === 'darwin' ? '.command' : '.sh',
    mode: 0o700,
    // `read -p` não existe em todo /bin/sh; o aviso sai pelo printf.
    content: `#!/bin/sh\n${shellQuote(executable)}${command}\nstatus=$?\nprintf '\\nO login foi encerrado. Esta janela pode ser fechada.\\n'\nprintf 'Pressione Enter para fechar...'\nread -r _\nrm -f -- "$0"\nexit "$status"\n`,
  };
}

/** Como cada terminal do Linux recebe o arquivo a rodar. */
export function terminalArgs(terminal, file) {
  const name = String(terminal).split(/[\\/]/).pop();
  if (name === 'gnome-terminal') return ['--', '/bin/sh', file];
  if (name === 'kitty') return ['/bin/sh', file];
  return ['-e', '/bin/sh', file];
}

export function findTerminal(names = LOGIN_TERMINALS, env = process.env, canRun = (path) => { accessSync(path, constants.X_OK); return true; }) {
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path');
  const dirs = (pathKey ? String(env[pathKey] ?? '') : '').split(delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = join(dir, name);
      try { if (canRun(candidate)) return candidate; } catch { /* tenta o próximo */ }
    }
  }
  return undefined;
}

/**
 * Grava o arquivo de login na pasta privada das ferramentas e abre um terminal com ele.
 * `openPath` é o `shell.openPath` do aplicativo (Windows e macOS abrem o arquivo pelo sistema).
 */
export async function openProviderTerminal({ id, executable, toolsDir, platform = process.platform, env = process.env, openPath, spawnImpl = spawn, cwd = homedir() }) {
  let script;
  try { script = loginScript(id, executable, platform); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Não foi possível preparar o login.' }; }
  const directory = join(toolsDir, LOGIN_FOLDER);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, `aioffice-${id}-${randomBytes(8).toString('hex')}${script.extension}`);
  writeFileSync(file, script.content, { encoding: 'utf8', mode: script.mode, flag: 'wx' });
  if (platform !== 'win32') chmodSync(file, script.mode);
  const drop = () => { try { unlinkSync(file); } catch { /* o erro de abertura é o que importa */ } };
  if (platform !== 'linux') {
    const error = await openPath(file);
    if (error) { drop(); return { ok: false, error: `Não foi possível abrir o terminal: ${error}` }; }
    return { ok: true };
  }
  const terminal = findTerminal(LOGIN_TERMINALS, env);
  if (!terminal) {
    drop();
    return { ok: false, error: 'Nenhum terminal gráfico compatível foi encontrado. Abra o programa pelo terminal do sistema.' };
  }
  return new Promise((done) => {
    let settled = false;
    const child = spawnImpl(terminal, terminalArgs(terminal, file), { cwd, detached: true, stdio: 'ignore', windowsHide: false, shell: false });
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      drop();
      done({ ok: false, error: `Não foi possível abrir o terminal: ${error.message}` });
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      child.unref();
      done({ ok: true });
    });
  });
}
