/**
 * O prédio: a ordem dos andares, as salas de cada um e as regras de quem fica onde.
 * Puro: sem DOM, sem central. Cada andar é um escritório gravado (um documento do editor).
 *
 * Regra que não muda: a sala de cada agente sai sempre do estado real dele
 * (projeto, situação) ou de uma escolha explícita do usuário. Nada é sorteado.
 */
import { OFFICE_ID_PATTERN, type AgentSnapshot } from '@aioffice3/protocol';
import { readCharacters, type Character } from './characters.ts';
import { ROOM_ROLES, type DirectoryLine, type RoomInfo, type RoomRole, type RoomTag } from './contracts.ts';

export const FLOOR_MAX = 24;
export const ROOM_MAX = 24;
export const ROOM_NAME_MAX = 60;
export const BUILDING_NAME_MAX = 80;
const PIN_MAX = 200;
const ROOM_ID = /^[A-Za-z0-9_-]{1,64}$/;

export interface FloorRef {
  /** Id do escritório gravado. */
  officeId: string;
  name: string;
  /** Resumo das salas, copiado do documento do andar a cada mudança. */
  rooms: RoomInfo[];
  /** Vale só enquanto o andar não tem salas: o andar inteiro conta como uma sala com este uso. */
  role: RoomRole;
  /** Com `role: 'project'` e sem salas: o projeto dono do andar. */
  projectId?: string;
}

/** Um lugar do prédio. Sem `roomId`: o andar inteiro (andar sem salas). */
export interface Place {
  floorId: string;
  roomId?: string;
}

export interface BuildingDoc {
  schemaVersion: 1;
  name: string;
  /** De baixo para cima: o primeiro é o térreo. */
  floors: FloorRef[];
  /** Agentes que o usuário fixou num lugar, por id do agente. */
  pins: Record<string, Place>;
  /** Quem espera uma resposta do usuário vai para a recepção. */
  waitInReception: boolean;
  /** Personagens que o usuário montou. Ausente: ninguém mudou de nome nem de cara. */
  characters?: Character[];
}

/** Por que um agente está onde está. Aparece para o usuário em palavras simples. */
export type PlaceReason = 'pin' | 'waiting' | 'break' | 'project' | 'general' | 'unassigned';

export interface Placement extends Place {
  why: PlaceReason;
}

/** Uma sala do prédio, já com o andar junto. Andar sem salas vira um único item sem `roomId`. */
export interface Spot extends Place {
  floorIndex: number;
  name: string;
  role: RoomRole;
  projectId?: string;
}

export const ROLE_WORDS: Record<RoomRole, string> = {
  reception: 'Recepção',
  project: 'Sala de projeto',
  cafe: 'Copa',
  lounge: 'Lounge',
  meeting: 'Reunião',
  corridor: 'Corredor',
  general: 'Uso geral',
};

export const REASON_WORDS: Record<PlaceReason, string> = {
  pin: 'Você fixou aqui.',
  waiting: 'Veio para a recepção porque espera uma resposta sua.',
  break: 'Sem tarefa agora, foi para a área comum.',
  project: 'Está na sala do projeto em que trabalha.',
  general: 'Não há sala de projeto livre para o projeto dele agora.',
  unassigned: 'Não está em nenhum projeto.',
};

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isRole = (v: unknown): v is RoomRole => typeof v === 'string' && (ROOM_ROLES as readonly string[]).includes(v);
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export const floorLabel = (index: number): string => (index === 0 ? 'Térreo' : `${index}º andar`);
export const spotKey = (p: Place): string => `${p.floorId}/${p.roomId ?? ''}`;
export const projectOf = (a: Pick<AgentSnapshot, 'projectId' | 'projectName'>): string => a.projectId ?? a.projectName ?? '';

function readRoom(raw: unknown): RoomInfo | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !ROOM_ID.test(raw.id) || !isRole(raw.role)) return null;
  const name = text(raw.name, ROOM_NAME_MAX) || ROLE_WORDS[raw.role];
  const projectId = raw.role === 'project' ? text(raw.projectId, 200) : '';
  return { id: raw.id, name, role: raw.role, ...(projectId ? { projectId } : {}), ...(raw.named === true ? { named: true } : {}) };
}

/** Salas de um documento de andar. Tolerante: item fora do formato ou repetido é ignorado. */
export function roomsOf(doc: unknown): RoomInfo[] {
  const list = isObject(doc) && Array.isArray(doc.rooms) ? doc.rooms : [];
  const out: RoomInfo[] = [];
  for (const raw of list) {
    const room = readRoom(raw);
    if (room && !out.some((r) => r.id === room.id) && out.length < ROOM_MAX) out.push(room);
  }
  return out;
}

function readPlace(raw: unknown): Place | null {
  if (!isObject(raw) || typeof raw.floorId !== 'string' || !OFFICE_ID_PATTERN.test(raw.floorId)) return null;
  if (raw.roomId === undefined) return { floorId: raw.floorId };
  return typeof raw.roomId === 'string' && ROOM_ID.test(raw.roomId) ? { floorId: raw.floorId, roomId: raw.roomId } : null;
}

/** Lê um prédio gravado. `null` se não for um prédio; partes fora do formato são descartadas. */
export function readBuilding(raw: unknown): BuildingDoc | null {
  if (!isObject(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.floors)) return null;
  const floors: FloorRef[] = [];
  for (const f of raw.floors) {
    if (!isObject(f) || typeof f.officeId !== 'string' || !OFFICE_ID_PATTERN.test(f.officeId)) continue;
    if (floors.some((k) => k.officeId === f.officeId) || floors.length >= FLOOR_MAX) continue;
    const role = isRole(f.role) ? f.role : 'general';
    const projectId = role === 'project' ? text(f.projectId, 200) : '';
    floors.push({ officeId: f.officeId, name: text(f.name, BUILDING_NAME_MAX) || 'Andar', rooms: roomsOf(f), role, ...(projectId ? { projectId } : {}) });
  }
  const pins: Record<string, Place> = {};
  if (isObject(raw.pins)) {
    for (const [agentId, value] of Object.entries(raw.pins).slice(0, PIN_MAX)) {
      const place = readPlace(value);
      if (place && agentId.length <= 200) pins[agentId] = place;
    }
  }
  const characters = readCharacters(raw.characters);
  return { schemaVersion: 1, name: text(raw.name, BUILDING_NAME_MAX) || 'Meu prédio', floors, pins, waitInReception: raw.waitInReception !== false, ...(characters.length ? { characters } : {}) };
}

export const emptyBuilding = (): BuildingDoc => ({ schemaVersion: 1, name: 'Meu prédio', floors: [], pins: {}, waitInReception: true });

/** Troca a lista de personagens; vazia, o campo nem fica gravado. */
export function withCharacters(b: BuildingDoc, characters: readonly Character[]): BuildingDoc {
  if (characters === b.characters) return b;
  const { characters: _old, ...rest } = b;
  return characters.length ? { ...rest, characters: [...characters] } : rest;
}

/** Ajusta o prédio gravado aos escritórios que existem: tira andar que sumiu, põe no topo o que faltava. */
export function reconcile(saved: BuildingDoc | null, offices: readonly { id: string; name: string }[]): BuildingDoc {
  const base = saved ?? emptyBuilding();
  const floors = base.floors.filter((f) => offices.some((o) => o.id === f.officeId)).map((f) => ({ ...f, name: offices.find((o) => o.id === f.officeId)?.name || f.name }));
  for (const o of offices) {
    if (floors.length < FLOOR_MAX && !floors.some((f) => f.officeId === o.id)) floors.push({ officeId: o.id, name: o.name || 'Andar', rooms: [], role: 'general' });
  }
  return prune({ ...base, floors });
}

/** Tira o que aponta para andar ou sala que não existe mais. */
function prune(b: BuildingDoc): BuildingDoc {
  const keys = new Set(spots(b).map(spotKey));
  const pins = Object.fromEntries(Object.entries(b.pins).filter(([, place]) => keys.has(spotKey(place))));
  return { ...b, pins };
}

/** Atualiza (ou acrescenta no topo) o andar deste documento: nome e resumo das salas. */
export function withFloorDoc(b: BuildingDoc, doc: { id: string; name: string; rooms?: unknown }): BuildingDoc {
  if (!OFFICE_ID_PATTERN.test(doc.id)) return b;
  const rooms = roomsOf(doc);
  const name = text(doc.name, BUILDING_NAME_MAX) || 'Andar';
  const at = b.floors.findIndex((f) => f.officeId === doc.id);
  if (at < 0) return b.floors.length >= FLOOR_MAX ? b : { ...b, floors: [...b.floors, { officeId: doc.id, name, rooms, role: 'general' }] };
  const floors = b.floors.map((f, i) => (i === at ? { ...f, name, rooms } : f));
  return prune({ ...b, floors });
}

export function withoutFloor(b: BuildingDoc, floorId: string): BuildingDoc {
  return prune({ ...b, floors: b.floors.filter((f) => f.officeId !== floorId) });
}

/** Sobe (`+1`) ou desce (`-1`) um andar na ordem do prédio. */
export function movedFloor(b: BuildingDoc, floorId: string, delta: 1 | -1): BuildingDoc {
  const from = b.floors.findIndex((f) => f.officeId === floorId), to = from + delta;
  if (from < 0 || to < 0 || to >= b.floors.length) return b;
  const floors = [...b.floors];
  [floors[from], floors[to]] = [floors[to], floors[from]];
  return { ...b, floors };
}

/** Uso do andar inteiro, enquanto ele não tem salas. */
export function withFloorUse(b: BuildingDoc, floorId: string, role: RoomRole, projectId?: string): BuildingDoc {
  const floors = b.floors.map((f): FloorRef => {
    if (f.officeId !== floorId) return f;
    const { projectId: _old, ...rest } = f;
    return role === 'project' && projectId ? { ...rest, role, projectId } : { ...rest, role };
  });
  return { ...b, floors };
}

/** Fixa um agente num lugar; `null` solta (volta para a regra automática). */
export function withPin(b: BuildingDoc, agentId: string, place: Place | null): BuildingDoc {
  const { [agentId]: _old, ...rest } = b.pins;
  if (!place || !spots(b).some((s) => spotKey(s) === spotKey(place))) return { ...b, pins: rest };
  return { ...b, pins: { ...rest, [agentId]: place.roomId ? { floorId: place.floorId, roomId: place.roomId } : { floorId: place.floorId } } };
}

/** Todas as salas do prédio, de baixo para cima. */
export function spots(b: BuildingDoc): Spot[] {
  return b.floors.flatMap((f, floorIndex): Spot[] => (f.rooms.length
    ? f.rooms.map((r) => ({ floorId: f.officeId, roomId: r.id, floorIndex, name: r.name, role: r.role, ...(r.projectId ? { projectId: r.projectId } : {}) }))
    : [{ floorId: f.officeId, floorIndex, name: f.name, role: f.role, ...(f.projectId ? { projectId: f.projectId } : {}) }]));
}

/** "Térreo · Recepção". Em andar sem salas, só o andar. */
export function placeLabel(b: BuildingDoc, place: Place): string {
  const index = b.floors.findIndex((f) => f.officeId === place.floorId);
  if (index < 0) return '';
  const room = b.floors[index].rooms.find((r) => r.id === place.roomId);
  return room ? `${floorLabel(index)} · ${room.name}` : floorLabel(index);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Onde cada agente fica. `claims` guarda qual sala livre cada projeto pegou emprestada;
 * passe o mesmo mapa a cada chamada para os projetos não trocarem de sala à toa.
 *
 * Ordem das regras:
 * 1. Fixado pelo usuário.
 * 2. Espera uma resposta: recepção (se a regra estiver ligada e houver recepção).
 * 3. Sem tarefa ou terminou: copa ou lounge (sempre a mesma para o mesmo agente).
 * 4. Sala do projeto: a que tem dono igual; senão uma sala de projeto livre, emprestada.
 * 5. Sala de uso geral; senão a recepção; senão a primeira sala do prédio.
 */
export function placeAgents(b: BuildingDoc, agents: readonly AgentSnapshot[], claims: Map<string, string>): Map<string, Placement> {
  const out = new Map<string, Placement>();
  const all = spots(b);
  if (!all.length) return out;
  const byKey = new Map(all.map((s) => [spotKey(s), s]));
  const live = agents.filter((a) => a.status !== 'offline').sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const liveProjects = new Set(live.map(projectOf));
  for (const [project, key] of claims) {
    const held = byKey.get(key);
    if (!liveProjects.has(project) || !held || held.role !== 'project' || held.projectId) claims.delete(project);
  }
  const reception = all.find((s) => s.role === 'reception');
  const breaks = all.filter((s) => s.role === 'cafe' || s.role === 'lounge');
  const fallback = all.find((s) => s.role === 'general') ?? reception ?? all[0];
  const put = (id: string, s: Spot, why: PlaceReason): void => { out.set(id, s.roomId ? { floorId: s.floorId, roomId: s.roomId, why } : { floorId: s.floorId, why }); };
  const projectRoom = (project: string): Spot | undefined => {
    const owned = all.find((s) => s.role === 'project' && s.projectId === project);
    if (owned) return owned;
    const held = claims.get(project);
    if (held) return byKey.get(held);
    const taken = new Set(claims.values());
    const free = all.find((s) => s.role === 'project' && !s.projectId && !taken.has(spotKey(s)));
    if (free) claims.set(project, spotKey(free));
    return free;
  };
  for (const a of live) {
    const pin = b.pins[a.id], pinned = pin && byKey.get(spotKey(pin));
    if (pinned) { put(a.id, pinned, 'pin'); continue; }
    if (a.status === 'waiting_user' && b.waitInReception && reception) { put(a.id, reception, 'waiting'); continue; }
    if ((a.status === 'idle' || a.status === 'done') && breaks.length) { put(a.id, breaks[hash(a.id) % breaks.length], 'break'); continue; }
    const project = projectOf(a), room = project ? projectRoom(project) : undefined;
    if (room) put(a.id, room, 'project'); else put(a.id, fallback, project ? 'general' : 'unassigned');
  }
  return out;
}

export interface SpotStat {
  count: number;
  /** Quantos esperam uma resposta do usuário. */
  waiting: number;
  /** Nome do projeto que ocupa a sala (dono ou emprestado). */
  project?: string;
}

/** Contagem por sala, e o projeto que ocupa cada sala de projeto. Chave: `spotKey`. */
export function spotStats(b: BuildingDoc, agents: readonly AgentSnapshot[], placements: ReadonlyMap<string, Placement>, claims: ReadonlyMap<string, string>): Map<string, SpotStat> {
  const stats = new Map<string, SpotStat>(spots(b).map((s) => [spotKey(s), { count: 0, waiting: 0 }]));
  const names = new Map<string, string>();
  for (const a of agents) {
    const project = projectOf(a);
    if (project && !names.has(project)) names.set(project, a.projectName ?? project);
    const place = placements.get(a.id), stat = place && stats.get(spotKey(place));
    if (!stat) continue;
    stat.count += 1;
    if (a.status === 'waiting_user') stat.waiting += 1;
  }
  for (const s of spots(b)) {
    if (s.role !== 'project') continue;
    const project = s.projectId ?? [...claims].find(([, key]) => key === spotKey(s))?.[0];
    const stat = stats.get(spotKey(s));
    const label = project ? names.get(project) ?? (s.projectId ? '' : project) : '';
    if (stat && label) stat.project = label;
  }
  return stats;
}

/** O que mandar escrever nas salas de um andar. */
export function roomTags(b: BuildingDoc, floorId: string, stats: ReadonlyMap<string, SpotStat>): RoomTag[] {
  const floor = b.floors.find((f) => f.officeId === floorId);
  return (floor?.rooms ?? []).map((r): RoomTag => {
    const stat = stats.get(spotKey({ floorId, roomId: r.id }));
    return { roomId: r.id, count: stat?.count ?? 0, waiting: (stat?.waiting ?? 0) > 0, ...(stat?.project ? { project: stat.project } : {}) };
  });
}

/** Agentes num andar inteiro (soma das salas, ou o andar sem salas). */
export function floorCount(floor: FloorRef, stats: ReadonlyMap<string, SpotStat>): SpotStat {
  const keys = floor.rooms.length ? floor.rooms.map((r) => spotKey({ floorId: floor.officeId, roomId: r.id })) : [spotKey({ floorId: floor.officeId })];
  return keys.reduce((sum, key) => {
    const s = stats.get(key);
    return { count: sum.count + (s?.count ?? 0), waiting: sum.waiting + (s?.waiting ?? 0) };
  }, { count: 0, waiting: 0 } as SpotStat);
}

/** Linhas do quadro de andares, do mais alto para o térreo. */
export function directoryLines(b: BuildingDoc, floorId: string, stats: ReadonlyMap<string, SpotStat>): DirectoryLine[] {
  return b.floors.map((f, i): DirectoryLine => ({ label: floorLabel(i), name: f.name, here: f.officeId === floorId, count: floorCount(f, stats).count })).reverse();
}

/** Põe um andar numa posição da ordem do prédio (0 = térreo). */
export function withFloorAt(b: BuildingDoc, floorId: string, index: number): BuildingDoc {
  const from = b.floors.findIndex((f) => f.officeId === floorId);
  const to = Math.max(0, Math.min(b.floors.length - 1, Math.trunc(index)));
  if (from < 0 || from === to) return b;
  const floors = [...b.floors];
  const [moved] = floors.splice(from, 1);
  if (!moved) return b;
  floors.splice(to, 0, moved);
  return { ...b, floors };
}

/** O prédio modelo: de baixo para cima, o modelo de planta e o nome de cada andar. */
export const MODEL_BUILDING: readonly { template: string; name: string }[] = [
  { template: 'terreo', name: 'Recepção e convivência' },
  { template: 'projetos', name: 'Projetos' },
  { template: 'projetos', name: 'Projetos 2' },
];

// ---- Arquivo do prédio inteiro (exportar e importar) ----

export const BUILDING_FILE_KIND = 'aioffice-building';

/** Um andar dentro do arquivo: o documento do editor, mais o uso que o andar tinha no prédio. */
export interface FileFloor {
  id: string;
  role: RoomRole;
  projectId?: string;
  doc: Record<string, unknown>;
}

export interface BuildingFile {
  kind: typeof BUILDING_FILE_KIND;
  version: 1;
  name: string;
  waitInReception: boolean;
  /** De baixo para cima. */
  floors: FileFloor[];
}

/**
 * Monta o arquivo do prédio. `docs` traz o documento de cada andar, por id.
 * Os agentes fixados não entram: são desta máquina e não fazem sentido em outra.
 * `null` se faltar o documento de algum andar.
 */
export function packBuilding(b: BuildingDoc, docs: ReadonlyMap<string, Record<string, unknown>>): BuildingFile | null {
  const floors: FileFloor[] = [];
  for (const f of b.floors) {
    const doc = docs.get(f.officeId);
    if (!doc) return null;
    floors.push({ id: f.officeId, role: f.role, ...(f.projectId ? { projectId: f.projectId } : {}), doc });
  }
  return floors.length ? { kind: BUILDING_FILE_KIND, version: 1, name: b.name, waitInReception: b.waitInReception, floors } : null;
}

/** Lê um arquivo de prédio. `null` se não for um; andar fora do formato é descartado. */
export function readBuildingFile(raw: unknown): BuildingFile | null {
  if (!isObject(raw) || raw.kind !== BUILDING_FILE_KIND || raw.version !== 1 || !Array.isArray(raw.floors)) return null;
  const floors: FileFloor[] = [];
  for (const f of raw.floors.slice(0, FLOOR_MAX)) {
    if (!isObject(f) || !isObject(f.doc) || typeof f.doc.name !== 'string') continue;
    const role = isRole(f.role) ? f.role : 'general';
    const projectId = role === 'project' ? text(f.projectId, 200) : '';
    floors.push({ id: typeof f.id === 'string' ? f.id.slice(0, 64) : '', role, ...(projectId ? { projectId } : {}), doc: f.doc });
  }
  if (!floors.length) return null;
  return { kind: BUILDING_FILE_KIND, version: 1, name: text(raw.name, BUILDING_NAME_MAX) || 'Meu prédio', waitInReception: raw.waitInReception !== false, floors };
}
