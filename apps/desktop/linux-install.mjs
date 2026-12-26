// Atualização no Linux fora do AppImage. Dois casos, os dois com o DEB já baixado e conferido (SHA-256 da release oficial):
// - pacote instalado pelo sistema: o próprio sistema instala o DEB novo, pedindo a senha de administrador;
// - cópia em pasta do usuário (DEB extraído): a pasta é trocada pela versão nova e a anterior fica guardada ao lado.
// Nenhum comando passa por shell, e os programas do sistema são achados em pastas fixas, nunca pelo PATH.
import { execFile } from 'node:child_process';
import { accessSync, constants, readFileSync, realpathSync, statSync } from 'node:fs';
import { chmod, lstat, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

const TOOL_DIRS = ['/usr/bin', '/bin', '/usr/sbin', '/sbin'];
/** Lista de arquivos que o sistema guarda para o pacote `aioffice`. */
const DPKG_LIST = '/var/lib/dpkg/info/aioffice.list';
const DPKG_LIST_MAX_BYTES = 8 * 1024 * 1024;
/** Onde o DEB põe o aplicativo. */
const DEB_APP_DIR = ['opt', 'AIOffice'];
const STAGING_PREFIX = '.aioffice-update-';
/** Sufixo da pasta em que a versão anterior fica guardada depois da troca. */
export const BACKUP_SUFFIX = '.anterior';
const EXTRACT_TIMEOUT_MS = 5 * 60_000;
/** A pessoa pode demorar na janela da senha; o sistema ainda instala depois. */
const SYSTEM_INSTALL_TIMEOUT_MS = 20 * 60_000;

/** Caminho de um programa do sistema, só nas pastas fixas. */
export function findSystemTool(name, dirs = TOOL_DIRS) {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) return undefined;
  for (const dir of dirs) {
    const path = join(dir, name);
    try {
      if (statSync(path).isFile()) {
        accessSync(path, constants.X_OK);
        return path;
      }
    } catch {
      // Não está nesta pasta.
    }
  }
  return undefined;
}

function writable(path) {
  try {
    accessSync(path, constants.W_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function ownedBySystemPackage(executable, listFile) {
  try {
    if (statSync(listFile).size > DPKG_LIST_MAX_BYTES) return false;
    return readFileSync(listFile, 'utf8').split('\n').includes(executable);
  } catch {
    return false;
  }
}

/**
 * Como este AIOffice foi instalado no Linux.
 * - `appimage`: arquivo único; atualiza pelo caminho próprio.
 * - `deb`: pacote que o sistema conhece; atualiza com a senha de administrador.
 * - `portable`: pasta do próprio usuário com o conteúdo do DEB; atualiza trocando a pasta.
 * - `other`: sem caminho seguro; só o aviso com o link das releases.
 */
export function detectLinuxInstall({
  execPath = process.execPath,
  env = process.env,
  arch = process.arch,
  uid = typeof process.getuid === 'function' ? process.getuid() : undefined,
  findTool = findSystemTool,
  dpkgList = DPKG_LIST,
} = {}) {
  if (env.APPIMAGE) return { kind: 'appimage' };
  // A release só traz o pacote para processador x64.
  if (arch !== 'x64') return { kind: 'other', reason: 'arch' };
  let executable;
  let type = '';
  try {
    executable = realpathSync(execPath);
    type = readFileSync(join(dirname(executable), 'resources', 'package-type'), 'utf8').trim();
  } catch {
    return { kind: 'other', reason: 'package-type' };
  }
  if (type !== 'deb') return { kind: 'other', reason: 'package-type' };
  const appDir = dirname(executable);
  const exeName = basename(executable);
  if (ownedBySystemPackage(executable, dpkgList)) {
    return findTool('pkexec') && (findTool('apt-get') || findTool('dpkg'))
      ? { kind: 'deb', appDir, exeName }
      : { kind: 'other', reason: 'no-system-installer' };
  }
  let mine = false;
  try {
    mine = uid !== undefined && uid !== 0 && statSync(appDir).uid === uid;
  } catch {
    mine = false;
  }
  // Para trocar a pasta é preciso poder renomeá-la, isto é, escrever na pasta que a contém.
  if (!mine || !writable(appDir) || !writable(dirname(appDir))) return { kind: 'other', reason: 'not-writable' };
  if (!findTool('dpkg-deb') && !(findTool('ar') && findTool('tar'))) return { kind: 'other', reason: 'no-extractor' };
  return { kind: 'portable', appDir, exeName };
}

/** Roda um programa do sistema sem shell e com saída limitada. Rejeita se ele falhar; o erro traz `code`. */
export function runSystemTool(command, args, { timeout = EXTRACT_TIMEOUT_MS, cwd, env } = {}) {
  return new Promise((done, fail) => {
    execFile(command, args, { timeout, cwd, env, maxBuffer: 256 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      if (!error) return done({ stdout, stderr });
      const failure = new Error(`${basename(command)} falhou: ${String(stderr || error.message).trim().slice(-400)}`);
      failure.code = typeof error.code === 'number' ? error.code : undefined;
      fail(failure);
    });
  });
}

const CLEAN_ENV = { PATH: TOOL_DIRS.join(':'), LANG: 'C', LC_ALL: 'C' };

/** Abre o conteúdo do DEB em `target` (pasta vazia). */
export async function extractDeb(debPath, target, { run = runSystemTool, findTool = findSystemTool } = {}) {
  const dpkgDeb = findTool('dpkg-deb');
  if (dpkgDeb) {
    await run(dpkgDeb, ['-x', debPath, target], { env: CLEAN_ENV });
    return;
  }
  const ar = findTool('ar');
  const tar = findTool('tar');
  if (!ar || !tar) throw new Error('Este sistema não tem programa para abrir o pacote DEB.');
  // Um DEB é um arquivo `ar` com o conteúdo em `data.tar.*`.
  await run(ar, ['x', debPath], { cwd: target, env: CLEAN_ENV });
  const data = (await readdir(target)).find((name) => /^data\.tar(\.[a-z0-9]+)?$/.test(name));
  if (!data) throw new Error('O pacote DEB não tem a parte de dados.');
  await run(tar, ['-xf', join(target, data), '-C', target, '--no-same-owner'], { env: CLEAN_ENV });
  for (const name of await readdir(target)) {
    if (name === 'debian-binary' || /^(control|data)\.tar(\.[a-z0-9]+)?$/.test(name)) await rm(join(target, name), { force: true });
  }
}

async function isFile(path) {
  try {
    const info = await lstat(path);
    return info.isFile() && !info.isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Prepara a versão nova ao lado da pasta do aplicativo, sem tocar nela: abre o DEB numa pasta temporária
 * e confere se o que saiu é um AIOffice completo. Devolve o que `swapPortable` precisa.
 */
export async function preparePortableUpdate({ debPath, appDir, exeName, extract = extractDeb }) {
  const parent = dirname(appDir);
  // Sobras de uma tentativa interrompida.
  for (const entry of await readdir(parent, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith(STAGING_PREFIX)) await rm(join(parent, entry.name), { recursive: true, force: true }).catch(() => {});
  }
  const staging = await mkdtemp(join(parent, STAGING_PREFIX));
  try {
    await extract(debPath, staging);
    const nextDir = join(staging, ...DEB_APP_DIR);
    const executable = join(nextDir, exeName);
    if (!(await isFile(executable)) || !(await isFile(join(nextDir, 'resources', 'app.asar'))) || !(await isFile(join(nextDir, 'resources', 'package-type')))) {
      throw new Error('O pacote baixado não tem o aplicativo completo.');
    }
    if (((await lstat(executable)).mode & 0o100) === 0) throw new Error('O aplicativo do pacote baixado não pode ser executado.');
    // Numa pasta do usuário o auxiliar de isolamento não pode ter o bit de administrador: o aplicativo se recusaria a abrir.
    await chmod(join(nextDir, 'chrome-sandbox'), 0o755).catch(() => {});
    return { staging, nextDir };
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

/**
 * Troca a pasta do aplicativo pela versão preparada. A anterior fica em `<pasta>.anterior`, para voltar atrás.
 * Se a troca falhar no meio, a pasta anterior volta para o lugar.
 */
export async function swapPortable({ appDir, staging, nextDir }) {
  const backupDir = `${appDir}${BACKUP_SUFFIX}`;
  await rm(backupDir, { recursive: true, force: true });
  await rename(appDir, backupDir);
  try {
    await rename(nextDir, appDir);
  } catch (error) {
    await rename(backupDir, appDir);
    throw error;
  }
  await rm(staging, { recursive: true, force: true }).catch(() => {});
  return { backupDir };
}

/** Comando que instala o DEB pelo sistema. `apt-get` resolve dependências novas; `dpkg` é a alternativa. */
export function systemInstallCommand(debPath, findTool = findSystemTool) {
  const pkexec = findTool('pkexec');
  const aptGet = findTool('apt-get');
  const dpkg = findTool('dpkg');
  if (!pkexec || !(aptGet || dpkg) || !debPath.startsWith('/')) return undefined;
  return { command: pkexec, args: aptGet ? [aptGet, 'install', '-y', debPath] : [dpkg, '-i', debPath] };
}

/**
 * Instala o DEB pelo sistema. A janela de senha é a do próprio sistema (polkit).
 * `not-authorized`: a pessoa fechou a janela ou a senha não foi aceita; nada mudou.
 */
export async function installDebWithSystem(debPath, { run = runSystemTool, findTool = findSystemTool } = {}) {
  const install = systemInstallCommand(debPath, findTool);
  if (!install) return { ok: false, reason: 'no-system-installer' };
  try {
    await run(install.command, install.args, { timeout: SYSTEM_INSTALL_TIMEOUT_MS });
    return { ok: true };
  } catch (error) {
    // pkexec: 126 = não autorizado ou janela fechada; 127 = autorização não obtida.
    const code = error?.code;
    return { ok: false, reason: code === 126 || code === 127 ? 'not-authorized' : 'failed', detail: error instanceof Error ? error.message : String(error) };
  }
}
