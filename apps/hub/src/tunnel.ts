/** Quick Tunnel a pedido do computador. Só a porta dedicada aos aparelhos pode ser publicada. */
import { spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { HttpError } from './http.ts';

export function findCloudflared(env: NodeJS.ProcessEnv): string | undefined {
  const explicit = env.AIOFFICE_V3_CLOUDFLARED_BIN;
  const name = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const dirs = [...(env.PATH ?? env.Path ?? '').split(delimiter), join(homedir(), '.local', 'bin'),
    '/usr/bin', '/usr/local/bin', '/opt/homebrew/bin'];
  for (const base of [env.ProgramFiles, env['ProgramFiles(x86)']]) if (base) dirs.push(join(base, 'cloudflared'));
  const paths = explicit ? [explicit] : dirs.filter(isAbsolute).map(dir => join(dir, name));
  for (const path of paths) {
    try {
      if (!isAbsolute(path) || !statSync(path).isFile()) continue;
      accessSync(path, constants.X_OK);
      return path;
    } catch { /* Tentar a próxima pasta. */ }
  }
}

export interface TunnelOptions {
  bin?: string;
  mobileDir?: string;
  timeoutMs?: number;
}

export function quickTunnel(options: TunnelOptions, reset: () => void) {
  let state: 'off' | 'starting' | 'on' | 'error' = 'off';
  let url: string | undefined;
  let error: string | undefined;
  let running: ReturnType<typeof spawn> | undefined;
  const stopping = new Set<ReturnType<typeof spawn>>();
  function shutdown() {
    if (running) stopping.add(running);
    running = undefined;
    clearTimeout(timer);
    url = undefined;
    state = 'off';
    reset();
    for (const child of stopping) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
    stopping.clear();
  }
  let timer: NodeJS.Timeout | undefined;
  const unavailable = () => !options.bin ? 'cloudflared não encontrado.' :
    !options.mobileDir ? 'Página do celular não instalada.' : undefined;
  const status = () => ({ available: !unavailable(), state, url, reason: error ?? unavailable() });
  function stop(reason?: string) {
    const child = running;
    running = undefined;
    clearTimeout(timer);
    url = undefined;
    error = reason;
    state = reason ? 'error' : 'off';
    reset();
    if (child && child.exitCode === null && child.signalCode === null) {
      stopping.add(child);
      child.kill();
      const force = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }, 1500);
      child.once('close', () => { clearTimeout(force); stopping.delete(child); });
    }
    return status();
  }
  function start(port: number) {
    if (running) return status();
    if (!options.bin || unavailable()) throw new HttpError(503, unavailable() ?? 'Túnel indisponível.');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new HttpError(503, 'Porta de aparelhos indisponível.');
    // Sem shell, token de túnel nomeado, variáveis de serviço ou URL fornecida pela tela.
    const env: NodeJS.ProcessEnv = {};
    for (const name of ['PATH', 'HOME', 'USERPROFILE', 'SystemRoot', 'TMP', 'TEMP', 'TMPDIR', 'LANG']) {
      if (process.env[name]) env[name] = process.env[name];
    }
    const child = spawn(options.bin, ['tunnel', '--no-autoupdate', '--metrics', '127.0.0.1:0', '--url', 'http://127.0.0.1:' + port],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env });
    running = child;
    state = 'starting';
    error = undefined;
    const fail = () => { if (running === child) stop('O túnel encerrou. Confira o cloudflared.'); };
    child.once('error', fail);
    child.once('exit', fail);
    timer = setTimeout(() => {
      if (running === child) stop('O cloudflared não informou o endereço a tempo.');
    }, options.timeoutMs ?? 120000);
    for (const stream of [child.stdout, child.stderr]) {
      let tail = '';
      stream.setEncoding('utf8');
      stream.on('data', (text: string) => {
        if (running !== child || state !== 'starting') return;
        // Exigir separador terminado, inclusive se o endereço vier dividido em dois blocos.
        const chunk = tail + text;
        tail = chunk.slice(-200);
        const match = /(?:^|\s|\|)(https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com)\/?(?=\s|\|)/i.exec(chunk);
        if (!match?.[1]) return;
        clearTimeout(timer);
        url = match[1].toLowerCase();
        state = 'on';
      });
    }
    return status();
  }
  return { start, stop, status, shutdown };
}
