// Bagagem do navegador da 2.x: o que a 2.4.7 guardava na própria janela (ordem das salas e dos agentes,
// jeito da cena, sons e carteiras) e que não chegava à 3.x, porque cada linha abre a tela num endereço diferente.
// Aqui fica só a conversão, sem Electron: ler o endereço antigo e gravar no novo é serviço do main.mjs.
// Nada da 2.x é escrito, movido ou apagado; na 3.x só entra o que ainda não existe.
import { createHash } from 'node:crypto';
import { join, posix, resolve, win32 } from 'node:path';
import { DATA_FOLDER } from './paths.mjs';

/** Porta em que a 2.x abria quando ninguém escolhia outra. */
export const PREVIOUS_PORT_DEFAULT = 4747;
/** Página em branco, respondida pelo próprio aplicativo, só para alcançar o que cada endereço guardou. */
export const CARRY_PAGE = '/__aioffice-bagagem__';
/** O que a 2.4.7 guardava na janela e a 3.x sabe aproveitar. */
export const PREVIOUS_KEYS = Object.freeze(['habblaud.rooms.order', 'habblaud.tabs.order', 'habblaud:prefs', 'habblaud.wallets.v1']);
/** Onde a 3.x guarda as mesmas coisas. */
export const ROOM_ORDER_KEY = 'habblaud.rooms.order';
export const AGENT_ORDER_KEY = 'habblaud.tabs.order';
export const HABITS_KEY = 'aioffice-editor3d/cena';
export const WALLETS_KEY = 'aioffice3.wallets.v1';

const VALUE_MAX = 2 * 1024 * 1024;
const ROOMS_MAX = 100;
const GROUPS_MAX = 50;
const WALLETS_MAX = 400;
const LEDGER_MAX = 12;
const MARKER_FILE = 'from-v2.json';

/** Aviso de que a bagagem já veio: fica na pasta da 3.x, ao lado dos escritórios. */
export function carryMarkerFile(userDataDir) {
  return join(resolve(userDataDir), DATA_FOLDER, MARKER_FILE);
}

/** Portas em que a 2.x pode ter aberto: a escolhida no arquivo de configuração dela e a padrão. Nunca a da 3.x. */
export function previousPorts(envText, currentPort) {
  const ports = [];
  const add = (raw) => {
    const port = Number(raw);
    if (Number.isInteger(port) && port >= 1 && port <= 65535 && port !== currentPort && !ports.includes(port)) ports.push(port);
  };
  const chosen = /^[ \t]*HABBLAUD_PORT[ \t]*=[ \t]*["']?(\d{1,5})["']?[ \t]*$/m.exec(typeof envText === 'string' ? envText.slice(0, 64 * 1024) : '');
  if (chosen) add(chosen[1]);
  add(PREVIOUS_PORT_DEFAULT);
  return ports;
}

/**
 * Código que a central da 3.x dá a um projeto, tirado da pasta dele. Tem que dar o mesmo resultado de
 * `projectOf` em apps/hub/src/agents/project.ts; o teste compara os dois.
 */
export function projectIdOf(folder) {
  if (typeof folder !== 'string' || folder.length > 4096 || !/^(?:[a-z]:[\\/]|\/|\\\\)/i.test(folder)) return undefined;
  // Na 2.x os caminhos de rede já estavam gravados com barras normais.
  const raw = folder.startsWith('//') ? folder.replaceAll('/', '\\') : folder;
  const path = /^(?:[a-z]:[\\/]|\\\\)/i.test(raw) ? win32 : posix;
  const normalized = path.normalize(raw);
  const root = path.parse(normalized).root;
  const clean = normalized === root ? root : normalized.replace(/[\\/]+$/, '');
  return `p_${createHash('sha256').update(clean).digest('hex').slice(0, 12)}`;
}

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
function parse(text) {
  if (typeof text !== 'string' || text.length > VALUE_MAX) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
}
const nameKey = (value) => (typeof value === 'string' ? value.normalize('NFC').trim().toLowerCase() : '');

/** Quem a central conhece agora: código novo, sessão e nomes (o do agente e o do personagem do prédio). */
function knownAgents(agents, characters) {
  const list = [];
  for (const agent of Array.isArray(agents) ? agents : []) {
    if (!isObject(agent) || typeof agent.id !== 'string' || !agent.id) continue;
    const session = isObject(agent.key) && typeof agent.key.session === 'string' ? agent.key.session : '';
    list.push({ id: agent.id, session, names: [nameKey(agent.name)].filter(Boolean) });
  }
  for (const character of Array.isArray(characters) ? characters : []) {
    if (!isObject(character) || typeof character.owner !== 'string') continue;
    const agent = list.find((item) => item.id === character.owner);
    const name = nameKey(character.name);
    if (agent && name && !agent.names.includes(name)) agent.names.push(name);
  }
  return list;
}

function roomOrder(text) {
  const raw = parse(text);
  if (!Array.isArray(raw)) return undefined;
  const order = [];
  for (const room of raw.slice(0, ROOMS_MAX)) {
    const id = projectIdOf(room);
    if (id && !order.includes(id)) order.push(id);
  }
  return order.length ? order : undefined;
}

function agentOrder(text, known) {
  const raw = parse(text);
  if (!isObject(raw)) return undefined;
  const bySession = new Map();
  for (const agent of known) if (agent.session && !bySession.has(agent.session)) bySession.set(agent.session, agent.id);
  const out = {};
  for (const [room, sessions] of Object.entries(raw).slice(-GROUPS_MAX)) {
    const project = projectIdOf(room);
    if (!project || !Array.isArray(sessions)) continue;
    const ids = [];
    for (const session of sessions) {
      const id = typeof session === 'string' ? bySession.get(session) : undefined;
      if (id && !ids.includes(id)) ids.push(id);
    }
    if (ids.length) out[project] = ids;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Jeito da cena. Só vão os campos que a 3.x tem; cada valor estranho ela mesma troca pelo padrão ao ler. */
function habits(text) {
  const raw = parse(text);
  if (!isObject(raw)) return undefined;
  const out = {};
  if (typeof raw.showNames === 'boolean') out.names = raw.showNames;
  if (typeof raw.bubbles === 'string') out.bubbles = raw.bubbles;
  if (typeof raw.liveliness === 'string') out.liveliness = raw.liveliness;
  // Na 2.x a luz era automática, sempre dia ou sempre noite; na 3.x a hora fixa é de cada andar.
  if (typeof raw.daylight === 'string') out.clock = raw.daylight === 'auto';
  if (typeof raw.theme === 'string') out.season = raw.theme;
  if (typeof raw.holidayThemes === 'boolean') out.holidays = raw.holidayThemes;
  if (Array.isArray(raw.themeSchedule) && raw.themeSchedule.every((slot) => isObject(slot) && typeof slot.start === 'string' && typeof slot.theme === 'string')) {
    out.slots = raw.themeSchedule.slice(0, 12).map((slot) => ({ start: slot.start, season: slot.theme }));
  }
  if (typeof raw.sound === 'boolean') out.sound = raw.sound;
  if (isObject(raw.sounds)) {
    const sounds = {};
    if (typeof raw.sounds.volume === 'number' && Number.isFinite(raw.sounds.volume)) sounds.volume = Math.min(1, Math.max(0, raw.sounds.volume));
    for (const group of ['alerts', 'keys', 'elevator', 'social']) if (typeof raw.sounds[group] === 'boolean') sounds[group] = raw.sounds[group];
    if (Object.keys(sounds).length) out.sounds = sounds;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Carteiras. A 2.x dava a cada agente um código diferente do da 3.x: o dono é achado pela sessão que
 * aparece no código antigo e, sem isso, pelo nome, quando ele é de um só dos dois lados.
 * Vão saldo, ganhos, vitórias, derrotas e extrato; a lista de pedidos já pagos não tem equivalente.
 */
function wallets(text, known) {
  const raw = parse(text);
  if (!isObject(raw) || raw.v !== 1 || !isObject(raw.wallets)) return undefined;
  const entries = Object.entries(raw.wallets).slice(0, WALLETS_MAX).filter(([, wallet]) => isObject(wallet) && typeof wallet.coins === 'number' && Number.isFinite(wallet.coins));
  const nameCount = new Map();
  for (const [, wallet] of entries) { const key = nameKey(wallet.name); if (key) nameCount.set(key, (nameCount.get(key) ?? 0) + 1); }
  const agentsByName = new Map();
  for (const agent of known) for (const name of agent.names) agentsByName.set(name, [...(agentsByName.get(name) ?? []), agent.id]);
  const owner = new Map();
  const taken = new Set();
  const give = (oldId, newId) => {
    if (!newId || owner.has(oldId) || taken.has(newId)) return;
    owner.set(oldId, newId);
    taken.add(newId);
  };
  for (const [oldId] of entries) {
    const matches = known.filter((agent) => agent.session && (oldId === agent.session || oldId.endsWith(`:${agent.session}`)));
    if (matches.length === 1) give(oldId, matches[0].id);
  }
  for (const [oldId, wallet] of entries) {
    const key = nameKey(wallet.name);
    const ids = agentsByName.get(key) ?? [];
    if (key && nameCount.get(key) === 1 && ids.length === 1) give(oldId, ids[0]);
  }
  const out = {};
  for (const [oldId, wallet] of entries) {
    const id = owner.get(oldId);
    if (!id) continue;
    const vs = {};
    if (isObject(wallet.vs)) {
      for (const [rival, score] of Object.entries(wallet.vs)) {
        const rivalId = owner.get(rival);
        if (rivalId && Array.isArray(score)) vs[rivalId] = [num(score[0]), num(score[1])];
      }
    }
    const ledger = (Array.isArray(wallet.ledger) ? wallet.ledger : [])
      .filter((entry) => isObject(entry) && typeof entry.text === 'string' && typeof entry.at === 'number' && typeof entry.delta === 'number')
      .slice(0, LEDGER_MAX)
      .map((entry) => ({ at: entry.at, delta: entry.delta, text: entry.text.slice(0, 200) }));
    out[id] = {
      name: typeof wallet.name === 'string' ? wallet.name.slice(0, 80) : id,
      coins: Math.max(0, Math.floor(wallet.coins)),
      earned: num(wallet.earned),
      wins: num(wallet.wins),
      losses: num(wallet.losses),
      vs,
      paid: [],
      ledger,
      seenAt: num(wallet.seenAt),
    };
  }
  return Object.keys(out).length ? { v: 1, wallets: out } : undefined;
}

/**
 * Converte o que a janela da 2.x guardava para o que a tela da 3.x lê.
 * `previous`: chave da 2.x para o texto gravado. `agents`: lista de `/api/agents`. `characters`: os do prédio.
 * Devolve chave da 3.x para o texto a gravar; quem grava só preenche o que ainda está vazio.
 */
export function translatePrevious(previous, { agents = [], characters = [] } = {}) {
  const source = isObject(previous) ? previous : {};
  const known = knownAgents(agents, characters);
  const out = {};
  const put = (key, value) => { if (value !== undefined) out[key] = JSON.stringify(value); };
  put(ROOM_ORDER_KEY, roomOrder(source['habblaud.rooms.order']));
  put(AGENT_ORDER_KEY, agentOrder(source['habblaud.tabs.order'], known));
  put(HABITS_KEY, habits(source['habblaud:prefs']));
  put(WALLETS_KEY, wallets(source['habblaud.wallets.v1'], known));
  return out;
}

/** Roda na página em branco do endereço antigo: devolve, em texto, só as chaves conhecidas. */
export function readScript() {
  return `JSON.stringify(Object.fromEntries(${JSON.stringify(PREVIOUS_KEYS)}.map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => typeof v === 'string' && v.length <= ${VALUE_MAX})))`;
}

/** Roda na página em branco do endereço novo: grava só o que ainda não existe e devolve as chaves gravadas. */
export function writeScript(values) {
  return `(() => { const values = ${JSON.stringify(values)}; const written = []; for (const [k, v] of Object.entries(values)) { if (localStorage.getItem(k) === null) { localStorage.setItem(k, v); written.push(k); } } return JSON.stringify(written); })()`;
}

/** O que a página do endereço antigo devolveu, já conferido. */
export function readResult(text) {
  const raw = parse(text);
  const out = {};
  if (isObject(raw)) for (const key of PREVIOUS_KEYS) if (typeof raw[key] === 'string' && raw[key].length <= VALUE_MAX) out[key] = raw[key];
  return out;
}
