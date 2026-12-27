// Porta da central e memória da janela.
// A tela guarda as escolhas da pessoa (ordem das salas, cena, sons, carteiras, rascunhos) na própria janela,
// presas ao endereço `127.0.0.1:<porta>`. Se a central abre noutra porta, a janela nasce vazia. Por isso:
// 1. o aplicativo volta para a porta da última vez sempre que ela estiver livre;
// 2. uma central do próprio aplicativo que ficou para trás recebe um pedido para sair e devolve a porta;
// 3. se mesmo assim a porta mudar, o que a janela guardava vai junto para o endereço novo.
// Aqui fica só o que não depende do Electron. Nenhum processo recebe sinal: quem ficou para trás sai sozinho.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DATA_FOLDER, HUB_HOST } from './paths.mjs';

const RUN_FILE = 'desktop-hub.json';
const STOP_FILE = 'desktop-hub.stop';
const WINDOW_FILE = 'window-port.json';
const NONCE = /^[0-9a-f]{32}$/;
/** Chaves que a tela do AIOffice grava na janela. Só estas acompanham a troca de porta. */
export const WINDOW_KEY_PREFIXES = Object.freeze(['aioffice3.', 'aioffice-', 'aioffice.', 'habblaud.']);
const WINDOW_MEMORY_MAX = 16 * 1024 * 1024;
export const RELEASE_TIMEOUT_MS = 6_000;

function validPort(value) {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

function readJson(file) {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8').slice(0, 4096));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function runFile(dataDir) { return join(resolve(dataDir), RUN_FILE); }
export function stopFile(dataDir) { return join(resolve(dataDir), STOP_FILE); }

/** A central ligada pelo aplicativo deixa dito quem é, em que porta está e a senha para pedir que saia. */
export function readRun(dataDir) {
  const run = readJson(runFile(dataDir));
  if (!run || !Number.isInteger(run.pid) || run.pid < 2 || !validPort(run.port) || typeof run.nonce !== 'string' || !NONCE.test(run.nonce)) return undefined;
  return { pid: run.pid, port: run.port, nonce: run.nonce };
}

export function writeRun(dataDir, run) {
  writeFileSync(runFile(dataDir), `${JSON.stringify({ pid: run.pid, port: run.port, nonce: run.nonce })}\n`, { mode: 0o600 });
}

/** O pedido de saída só vale com a senha de quem está ligado. */
export function stopAsked(dataDir, nonce) {
  try { return readFileSync(stopFile(dataDir), 'utf8').slice(0, 64).trim() === nonce; } catch { return false; }
}

/** Quem sai limpa só o que é seu. */
export function clearRun(dataDir, nonce) {
  if (readRun(dataDir)?.nonce === nonce) rmSync(runFile(dataDir), { force: true });
  if (stopAsked(dataDir, nonce)) rmSync(stopFile(dataDir), { force: true });
}

export function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error?.code === 'EPERM'; }
}

export async function hubAnswers(port, fetchFn = fetch) {
  try {
    const response = await fetchFn(`http://${HUB_HOST}:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
    const body = response.ok ? await response.json() : undefined;
    return !!body && body.ok === true && body.name === 'aioffice-hub';
  } catch {
    return false;
  }
}

/**
 * Antes de escolher a porta: se a central da última vez ainda está ligada sem o aplicativo, pede que saia e espera
 * a porta voltar. Estados: `none` (nada ficou), `stale` (o aviso era velho), `other` (a porta está com outro
 * programa, não se mexe), `released` (saiu e devolveu a porta), `stuck` (não saiu a tempo; o aplicativo segue).
 */
export async function releasePreviousHub({ dataDir, canListen, alive = pidAlive, answers = hubAnswers, timeoutMs = RELEASE_TIMEOUT_MS, stepMs = 150, sleep = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  const run = readRun(dataDir);
  if (!run) return { state: 'none' };
  if (!alive(run.pid) || await canListen(run.port)) {
    rmSync(runFile(dataDir), { force: true });
    rmSync(stopFile(dataDir), { force: true });
    return { state: 'stale', port: run.port };
  }
  if (!(await answers(run.port))) return { state: 'other', port: run.port };
  writeFileSync(stopFile(dataDir), `${run.nonce}\n`, { mode: 0o600 });
  let free = false;
  for (let waited = 0; waited < timeoutMs && !free; waited += stepMs) {
    await sleep(stepMs);
    free = await canListen(run.port);
  }
  rmSync(stopFile(dataDir), { force: true });
  if (free) rmSync(runFile(dataDir), { force: true });
  return { state: free ? 'released' : 'stuck', port: run.port, pid: run.pid };
}

/** Onde fica anotada a porta em que a janela guardou as coisas da última vez. */
export function windowPortFile(userDataDir) {
  return join(resolve(userDataDir), DATA_FOLDER, WINDOW_FILE);
}

/** `port`: endereço em que a memória da janela está. `failedTo`: porta para a qual a mudança não deu certo. */
export function readWindowPort(userDataDir) {
  const memo = readJson(windowPortFile(userDataDir));
  if (!memo || !validPort(memo.port)) return undefined;
  return { port: memo.port, ...(validPort(memo.failedTo) && memo.failedTo !== memo.port ? { failedTo: memo.failedTo } : {}) };
}

export function writeWindowPort(userDataDir, memo) {
  const file = windowPortFile(userDataDir);
  mkdirSync(join(resolve(userDataDir), DATA_FOLDER), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify({ port: memo.port, ...(validPort(memo.failedTo) && memo.failedTo !== memo.port ? { failedTo: memo.failedTo } : {}) })}\n`, { mode: 0o600 });
}

/**
 * O que fazer com a memória da janela nesta abertura. `keep`: mesma porta, nada a fazer. `first`: primeira vez,
 * só anota. `mirror`: a porta mudou, o endereço novo fica igual ao da última vez. `fill`: a mudança falhou antes
 * e a pessoa já usou o endereço novo, então só entra o que estiver faltando.
 */
export function windowMove(memo, currentPort) {
  if (!memo) return { mode: 'first' };
  if (memo.port === currentPort) return { mode: 'keep' };
  return { mode: memo.failedTo === currentPort ? 'fill' : 'mirror', from: memo.port };
}

/** Roda na página em branco do endereço antigo: devolve, em texto, tudo o que a tela do AIOffice guardou ali. */
export function dumpScript() {
  return `(() => { const prefixes = ${JSON.stringify(WINDOW_KEY_PREFIXES)}; const out = {}; for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); if (typeof k === 'string' && prefixes.some((p) => k.startsWith(p))) out[k] = localStorage.getItem(k); } return JSON.stringify(out); })()`;
}

/** O que a página devolveu, já conferido: só chaves do AIOffice, só texto, dentro do tamanho. */
export function dumpResult(text) {
  const out = {};
  if (typeof text !== 'string' || text.length > WINDOW_MEMORY_MAX) return out;
  let raw;
  try { raw = JSON.parse(text); } catch { return out; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' && WINDOW_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) out[key] = value;
  }
  return out;
}

/**
 * Roda na página em branco do endereço novo. `mirror`: as chaves do AIOffice ficam iguais às de `values` (as que
 * sobraram de um uso mais antigo dessa porta saem). `fill`: só entra o que ainda não existe. Chaves de fora do
 * AIOffice nunca são tocadas. Devolve quantas entraram, quantas saíram e quais não couberam.
 */
export function placeScript(values, mode) {
  return `(() => { const prefixes = ${JSON.stringify(WINDOW_KEY_PREFIXES)}; const values = ${JSON.stringify(values)}; const fill = ${JSON.stringify(mode === 'fill')}; let removed = 0; let written = 0; const failed = [];`
    + ' if (!fill) { const old = []; for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); if (typeof k === "string" && prefixes.some((p) => k.startsWith(p)) && !(k in values)) old.push(k); } for (const k of old) { localStorage.removeItem(k); removed += 1; } }'
    + ' for (const [k, v] of Object.entries(values)) { if (fill && localStorage.getItem(k) !== null) continue; if (localStorage.getItem(k) === v) continue; try { localStorage.setItem(k, v); written += 1; } catch { failed.push(k); } }'
    + ' return JSON.stringify({ written, removed, failed }); })()';
}

export function placeResult(text) {
  try {
    const raw = JSON.parse(text);
    return { written: Number(raw.written) || 0, removed: Number(raw.removed) || 0, failed: Array.isArray(raw.failed) ? raw.failed.filter((k) => typeof k === 'string').slice(0, 50) : [] };
  } catch {
    return { written: 0, removed: 0, failed: ['?'] };
  }
}
