import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { delimiter, dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const HUB_PORT_DEFAULT = 4850;
/** Quantas portas seguidas, a partir da padrão, o aplicativo tenta. A extensão do Chrome procura nessa mesma faixa. */
export const HUB_PORT_RANGE = 10;
export const HUB_HOST = '127.0.0.1';
/** Subpasta dos dados da linha 3.x dentro da pasta do aplicativo. Os dados da 2.x ficam ao lado, intactos. */
export const DATA_FOLDER = 'office3';

export function configuredPort(raw, fallback = HUB_PORT_DEFAULT) {
  const port = Number(raw);
  return typeof raw === 'string' && /^\d{1,5}$/.test(raw.trim()) && port >= 1 && port <= 65535 ? port : fallback;
}

/** Onde a central grava: a escolha de quem configurou vence; senão, dentro da pasta do aplicativo. */
export function hubDataDir(userDataDir, env = {}) {
  const chosen = typeof env.AIOFFICE_V3_DATA === 'string' ? env.AIOFFICE_V3_DATA.trim() : '';
  return chosen ? resolve(chosen) : join(resolve(userDataDir), DATA_FOLDER);
}

/** Pasta em que o AIOffice 2.x baixava o Claude Code, o Codex e o OMP, dentro da pasta do aplicativo. */
export const LEGACY_TOOLS_FOLDER = 'provider-tools';
const LEGACY_MANIFEST = 'aioffice-provider.json';
const LEGACY_MANIFEST_MAX_BYTES = 16 * 1024;
const LEGACY_TOOLS_MAX = 16;

function isInside(parent, child) {
  const path = relative(parent, child);
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
}

/**
 * Pastas dos programas que o AIOffice 2.x baixou, para a central da 3.x continuar achando-os depois da atualização.
 * Só leitura: nada da 2.x é escrito, movido ou apagado. Vale a mesma conferência que a 2.x fazia: cada programa
 * vem do seu manifesto, tem que ser desta máquina (sistema e processador) e tem que estar dentro da própria pasta;
 * o que não passar é ignorado.
 */
export function legacyToolDirs(userDataDir, { platform = process.platform, arch = process.arch } = {}) {
  const dirs = [];
  let root;
  let ids;
  try {
    root = realpathSync(join(resolve(userDataDir), LEGACY_TOOLS_FOLDER));
    ids = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort().slice(0, LEGACY_TOOLS_MAX);
  } catch {
    return dirs;
  }
  for (const id of ids) {
    try {
      const home = join(root, id);
      // Como na 2.x: a pasta em uso é uma pasta de verdade, nunca um atalho para outro lugar.
      if (lstatSync(join(home, 'current')).isSymbolicLink()) continue;
      const current = realpathSync(join(home, 'current'));
      if (!isInside(home, current)) continue;
      const manifestFile = join(current, LEGACY_MANIFEST);
      if (statSync(manifestFile).size > LEGACY_MANIFEST_MAX_BYTES) continue;
      const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
      if (!manifest || manifest.id !== id || manifest.platform !== platform || manifest.arch !== arch) continue;
      if (typeof manifest.binary !== 'string' || !manifest.binary || isAbsolute(manifest.binary)) continue;
      const binary = realpathSync(join(current, manifest.binary));
      if (!isInside(current, binary) || !statSync(binary).isFile()) continue;
      const dir = dirname(binary);
      if (!dirs.includes(dir)) dirs.push(dir);
    } catch {
      // Pasta sem manifesto, manifesto torto ou programa ausente: essa ferramenta fica de fora.
    }
  }
  return dirs;
}

/** Pasta privada em que o aplicativo instala o Codex CLI, o Claude Code e o OMP (a mesma da 2.x). */
export function providerToolsDir(userDataDir) {
  return join(resolve(userDataDir), LEGACY_TOOLS_FOLDER);
}

/**
 * O npm que acompanha o aplicativo instalado (`resources/npm`); em desenvolvimento, o npm que chamou o aplicativo.
 * Só vale um `npm-cli.js` de caminho absoluto que exista; senão, instalar por npm fica indisponível.
 */
export function npmCliPath({ packaged, resourcesPath, env = {}, exists = existsSync }) {
  const candidate = packaged ? join(String(resourcesPath || ''), 'npm', 'bin', 'npm-cli.js') : env.AIOFFICE_NPM_CLI || env.npm_execpath;
  if (typeof candidate !== 'string' || !isAbsolute(candidate) || !/(?:^|[\\/])npm-cli\.js$/i.test(candidate)) return undefined;
  return exists(candidate) ? resolve(candidate) : undefined;
}

/**
 * Modelos das integrações que acompanham o aplicativo instalado (`resources/integrations`).
 * Em desenvolvimento devolve `undefined`: a central usa a pasta do próprio repositório.
 * Instalado, devolve a pasta só quando o `manifest.json` está lá; senão `null`, e nenhuma pasta indicada por fora vale.
 */
export function integrationsPath({ packaged, resourcesPath, exists = existsSync }) {
  if (!packaged) return undefined;
  const dir = join(String(resourcesPath || ''), 'integrations');
  return isAbsolute(dir) && exists(join(dir, 'manifest.json')) ? resolve(dir) : null;
}

/**
 * Ambiente da central: só na própria máquina, com a pasta de dados fora do pacote instalado.
 * `toolDirs` são as pastas dos programas herdados da 2.x; uma lista já configurada por quem instalou vence.
 * `npmCli` é o npm que acompanha o aplicativo: a central usa para conferir e atualizar o Orquestrador-Maestro.
 * `integrationsDir` é a pasta dos modelos das integrações: texto define, `null` retira a que veio de fora, sem valor mantém.
 * Com os modelos do pacote, a central liga sozinha a integração de cada ferramenta presente, como a 2.x fazia;
 * `AIOFFICE_INTEGRATIONS_AUTO=off` de fora mantém tudo só a pedido.
 */
export function hubEnvironment({ userDataDir, port, env = {}, toolDirs = [], npmCli, integrationsDir }) {
  const configured = typeof env.AIOFFICE_V3_TOOL_DIRS === 'string' && env.AIOFFICE_V3_TOOL_DIRS.trim() !== '';
  const { AIOFFICE_INTEGRATIONS_DIR: outside, AIOFFICE_INTEGRATIONS_AUTO: auto, ...rest } = env;
  const integrations = integrationsDir === undefined ? outside : integrationsDir;
  return {
    ...rest,
    ...(typeof integrations === 'string' && integrations ? { AIOFFICE_INTEGRATIONS_DIR: integrations } : {}),
    ...(typeof integrationsDir === 'string' && integrationsDir && auto !== 'off' ? { AIOFFICE_INTEGRATIONS_AUTO: '1' } : {}),
    ...(!configured && toolDirs.length ? { AIOFFICE_V3_TOOL_DIRS: toolDirs.join(delimiter) } : {}),
    ...(typeof npmCli === 'string' && npmCli ? { AIOFFICE_NPM_CLI: npmCli } : {}),
    AIOFFICE_V3_PORT: String(port),
    AIOFFICE_V3_DATA: hubDataDir(userDataDir, env),
    AIOFFICE_DESKTOP: '1',
  };
}

export function canListen(port, host = HUB_HOST) {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, host, () => probe.close(() => done(true)));
  });
}

/**
 * Espera a porta ficar livre. Ao reiniciar a central, o aviso de que ela saiu chega um instante antes de o
 * sistema devolver a porta; sem esperar, a central voltaria noutra porta e a janela mudaria de endereço.
 */
export async function waitForFreePort(port, { host = HUB_HOST, probe = canListen, timeoutMs = 3000, stepMs = 100, sleep = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return false;
  for (let waited = 0; ; waited += stepMs) {
    if (await probe(port, host)) return true;
    if (waited >= timeoutMs) return false;
    await sleep(stepMs);
  }
}

function anyFreePort(host) {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, host, () => {
      const { port } = probe.address();
      probe.close((error) => (error ? fail(error) : done(port)));
    });
  });
}

/**
 * Porta da central. Uma porta pedida de propósito é respeitada (se estiver ocupada, a central avisa).
 * Sem pedido, volta para a da última vez (`last`) se ela for da faixa e estiver livre, porque a janela guarda
 * as escolhas da pessoa presas ao endereço. Senão usa a padrão; senão a próxima livre da faixa em que a extensão
 * do Chrome procura (4850 a 4859); e só então outra qualquer, para o aplicativo abrir de qualquer jeito.
 */
export async function pickHubPort(env = {}, host = HUB_HOST, last = undefined) {
  const asked = configuredPort(env.AIOFFICE_V3_PORT, 0);
  if (asked) return asked;
  if (Number.isInteger(last) && last >= HUB_PORT_DEFAULT && last < HUB_PORT_DEFAULT + HUB_PORT_RANGE && await canListen(last, host)) return last;
  for (let port = HUB_PORT_DEFAULT; port < HUB_PORT_DEFAULT + HUB_PORT_RANGE; port += 1) {
    if (await canListen(port, host)) return port;
  }
  return anyFreePort(host);
}

/** A resposta de saúde só vale se for mesmo da central do AIOffice. */
export function isHubHealth(payload) {
  return !!payload && typeof payload === 'object' && payload.ok === true && payload.name === 'aioffice-hub';
}
