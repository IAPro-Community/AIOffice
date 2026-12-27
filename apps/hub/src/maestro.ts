/** Controle local do núcleo compartilhado. Só um POST explícito pode escrever nele. */
import { execFile } from 'node:child_process';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const pkg = '@iapro/orquestrador-maestro-cli';
const repository = 'https://github.com/IAPro-Community/Orquestrador-Maestro.git';
const version = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-([0-9A-Za-z.-]{1,40}))?$/;
const core = ['rules.md', 'maestro.md', 'PERSISTENCE.md'];

interface Status {
  state: 'checking' | 'ok' | 'missing' | 'updating' | 'blocked' | 'error';
  installed: boolean;
  installedVersion?: string;
  latestVersion?: string;
  checkedAt?: number;
  available: boolean;
  canUpdate: boolean;
  message?: string;
  error?: string;
}

function newer(left: string, right: string): boolean {
  const a = version.exec(left)!;
  const b = version.exec(right)!;
  for (let i = 1; i <= 3; i++) {
    if (a[i] !== b[i]) return Number(a[i]) > Number(b[i]);
  }
  return !!b[4] && (!a[4] || a[4].localeCompare(b[4], 'en', { numeric: true }) > 0);
}

function findNpm(env: NodeJS.ProcessEnv): string | undefined {
  const candidates = [env.AIOFFICE_NPM_CLI, env.npm_execpath];
  for (const dir of [dirname(process.execPath), ...(env.PATH ?? '').split(delimiter)]) {
    if (!isAbsolute(dir)) continue;
    candidates.push(join(dir, 'node_modules/npm/bin/npm-cli.js'), resolve(dir, '../lib/node_modules/npm/bin/npm-cli.js'));
    try { candidates.push(realpathSync(join(dir, 'npm'))); } catch { /* sem atalho */ }
  }
  return candidates.find(path => path && isAbsolute(path) && basename(path) === 'npm-cli.js' && statSync(path, { throwIfNoEntry: false })?.isFile());
}

// Não devolver ao navegador caminhos, variáveis ou a saída dos programas.
class Failure extends Error {}

export function createMaestro(env: NodeJS.ProcessEnv, locate = findNpm) {
  const home = env.AIOFFICE_MAESTRO_HOME || homedir();
  const lock = join(home, '.aioffice/maestro-bootstrap.lock');
  const child: NodeJS.ProcessEnv = { ...env, HOME: home, USERPROFILE: home, ELECTRON_RUN_AS_NODE: '1', CI: '1', NPM_CONFIG_UPDATE_NOTIFIER: 'false' };
  if (env.AIOFFICE_MAESTRO_HOME) {
    // Isolar também o pacote global se o ensaio só configurar a pasta de teste.
    delete child.npm_config_prefix;
    child.NPM_CONFIG_PREFIX = env.NPM_CONFIG_PREFIX || join(home, '.npm-global');
  }
  let current: Status = { state: 'checking', installed: false, available: false, canUpdate: false };
  const blocked = (message: string): Status => ({ ...current, state: 'blocked', message });
  let cli: string | undefined;

  async function run(file: string, args: string[], message: string, timeout = 30_000) {
    try {
      const { stdout } = await exec(process.execPath, [file, ...args], {
        cwd: home, env: child, timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
      });
      return stdout.trim();
    } catch { throw new Failure(message); }
  }

  async function latest() {
    const output = await run(cli!, ['view', pkg + '@latest', 'version', '--json'], 'Não consegui consultar o npm. Confira a conexão e tente de novo.');
    const value = JSON.parse(output);
    // O npm 12 também retorna um vetor para uma única versão.
    const target = Array.isArray(value) && value.length === 1 ? value[0] : value;
    if (typeof target !== 'string' || !version.test(target)) throw new Failure('O npm informou uma versão inválida.');
    return target;
  }

  async function local() {
    const root = await run(cli!, ['root', '--global'], 'Não consegui localizar os pacotes globais do npm.');
    if (!isAbsolute(root)) throw new Failure('A pasta global do npm é inválida.');
    const dir = join(root, pkg);
    const file = join(dir, 'package.json');
    if (!existsSync(file)) return;
    const info = JSON.parse(await readFile(file, 'utf8'));
    const url = typeof info.repository === 'string' ? info.repository : info.repository?.url;
    const bin = join(dir, 'bin/orquestrador-maestro.js');
    if (info.name !== pkg || typeof info.version !== 'string' || !version.test(info.version) ||
        typeof url !== 'string' || url.replace(/^git\+/, '').replace(/\/$/, '') !== repository || !existsSync(bin)) {
      throw new Failure('A instalação do Maestro está incompleta ou não corresponde ao pacote oficial.');
    }
    return { bin, version: info.version as string, ready: core.every(name => existsSync(join(home, '.orquestrador', name))) };
  }

  function report(found: Awaited<ReturnType<typeof local>>, latestVersion: string): Status {
    return {
      state: found?.ready ? 'ok' : 'missing', installed: !!found?.ready, installedVersion: found?.version,
      latestVersion, checkedAt: Date.now(), available: !!found?.ready && newer(latestVersion, found.version), canUpdate: true,
    };
  }

  async function change(target?: string): Promise<Status> {
    // Mesmo bloqueio da 2.x, inclusive quando há duas centrais abertas.
    await mkdir(dirname(lock), { recursive: true });
    const handle = await open(lock, 'wx', 0o600).catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'EEXIST') throw new Failure('A instalação do Maestro está bloqueada por outra operação. Confira antes de tentar de novo.');
      throw err;
    });
    try {
      await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
      const published = await latest();
      let found = await local();
      if (target ? !found?.ready || target !== published || !newer(target, found.version) : found?.ready) {
        throw new Failure('A versão ou a instalação mudou. Verifique o Maestro novamente.');
      }
      if (!found || target) {
        await run(cli!, ['install', '--global', '--prefer-online', '--no-audit', '--no-fund', '--ignore-scripts', pkg + '@' + published],
          'O npm não conseguiu instalar o Maestro. Confira a conexão e a permissão da pasta global.', 300_000);
        found = await local();
        if (!found || found.version !== published) throw new Failure('O pacote instalado não corresponde à versão confirmada.');
      }
      const options = ['--core-only', '--home-path', home];
      // Se faltava só a CLI, preserve as regras já presentes e apenas verifique.
      if (target || !found.ready) {
        await run(found.bin, [target ? 'update' : 'install', '--non-interactive', ...options],
          'Não foi possível configurar o núcleo do Maestro.', 300_000);
      }
      await run(found.bin, ['verify', ...options], 'A verificação do Maestro falhou.', 120_000);
      const verified = await local();
      if (!verified?.ready || verified.version !== found.version) throw new Failure('A instalação do Maestro não foi confirmada.');
      return report(verified, published);
    } finally {
      await handle.close();
      await unlink(lock);
    }
  }

  function start(action: 'check' | 'install' | 'update', target?: unknown): Status {
    if (current.state === 'updating' || (current.state === 'checking' && cli)) return blocked('Aguarde a operação em andamento.');
    if (action === 'check') {
      try { cli = locate(env); } catch { cli = undefined; }
      if (!cli || !isAbsolute(home)) {
        current = { ...blocked('Não encontrei o npm ou a pasta local do Maestro. Confira a instalação do Node.js com npm.'), canUpdate: false };
        return current;
      }
    } else {
      if (!cli || !current.canUpdate) return blocked(current.message ?? 'Verifique o Maestro novamente.');
      if (existsSync(lock)) return blocked('Outra instalação do Maestro está em andamento.');
      if (action === 'install' && current.installed) return blocked('O Maestro já está instalado.');
      if (action === 'update' && (!current.installed || !current.available || typeof target !== 'string' || target !== current.latestVersion)) {
        return blocked('Confirme a versão mais recente no npm antes de atualizar.');
      }
    }
    const checking = action === 'check';
    current = { ...current, state: checking ? 'checking' : 'updating', canUpdate: false, error: undefined,
      message: checking ? 'Consultando o Maestro…' : action === 'install' ? 'Instalando o Maestro…' : 'Atualizando o Maestro…' };
    const operation = checking ? Promise.all([local(), latest()]).then(([found, published]) => report(found, published))
      : change(action === 'update' ? target as string : undefined);
    void operation.then(status => { current = status; }).catch(err => {
      current = { ...current, state: 'error', available: false, message: undefined, canUpdate: false,
        error: err instanceof Failure ? err.message : 'Não foi possível verificar o Maestro. Confira o npm e tente de novo.' };
    });
    return current;
  }

  return { status: () => current, start };
}
