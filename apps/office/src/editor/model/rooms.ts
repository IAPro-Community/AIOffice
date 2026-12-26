// Salas dentro do andar: criar com divisórias e porta, apagar, achar lugar e nomear. Puro: sem DOM nem Three.
import type { RoomInfo, RoomRole } from '../../app/contracts.ts';
import { CATALOG } from './catalog.ts';
import { isolatedRooms, mainRegions, WalkMap } from './crew.ts';
import { HALF, ROOM_MAX, ROOM_MIN, ROOM_NAME_MAX, addWall, canHang, contains, heightOf, overlaps, roomAt, uid, wallCrosses, wallFrame, type OfficeScene, type Rect, type Room, type Wall, type WallItem } from './scene.ts';

export const ROLES: { id: RoomRole; name: string; hint: string; color: string }[] = [
  { id: 'reception', name: 'Recepção', hint: 'Quem espera você fica aqui', color: '#e0a53b' },
  { id: 'project', name: 'Sala de projeto', hint: 'Os agentes de um projeto', color: '#5b8def' },
  { id: 'cafe', name: 'Copa', hint: 'Pausa para o café', color: '#d9764f' },
  { id: 'lounge', name: 'Lounge', hint: 'Sofá e jogos', color: '#a66fd6' },
  { id: 'meeting', name: 'Reunião', hint: 'Mesa para conversar', color: '#3fae8f' },
  { id: 'corridor', name: 'Corredor', hint: 'Passagem entre salas', color: '#8d97a5' },
  { id: 'general', name: 'Geral', hint: 'Qualquer agente', color: '#6fb3c9' },
];
export const roleOf = (id: RoomRole) => ROLES.find((r) => r.id === id) ?? ROLES[ROLES.length - 1];
export const roomColor = (r: Room): string => r.color ?? roleOf(r.role).color;

/** Tamanhos prontos, em meios-tiles. */
export const ROOM_SIZES = [{ id: 'P', w: 6, d: 6 }, { id: 'M', w: 10, d: 8 }, { id: 'G', w: 14, d: 12 }] as const;

export type Partition = 'solid' | 'glass' | 'none';
export type RoomProblem = 'limite' | 'fora' | 'sobrepoe' | 'pequena' | 'movel';

/** "Copa", depois "Copa 2", "Copa 3"... */
export function roomName(scene: OfficeScene, role: RoomRole): string {
  const base = roleOf(role).name, used = new Set(scene.rooms?.map((r) => r.name));
  for (let i = 1; ; i++) { const n = i === 1 ? base : `${base} ${i}`; if (!used.has(n)) return n; }
}

interface Side { flat: boolean; line: number; from: number; to: number; out: [number, number] }
/** Os quatro lados da sala; `out` aponta para fora. */
const sidesOf = (r: Rect): Side[] => [
  { flat: true, line: r.z, from: r.x, to: r.x + r.w, out: [0, -1] },
  { flat: true, line: r.z + r.d, from: r.x, to: r.x + r.w, out: [0, 1] },
  { flat: false, line: r.x, from: r.z, to: r.z + r.d, out: [-1, 0] },
  { flat: false, line: r.x + r.w, from: r.z, to: r.z + r.d, out: [1, 0] },
];
const spanOf = (w: Pick<Wall, 'a' | 'b'>): Omit<Side, 'out'> => {
  const flat = w.a[1] === w.b[1], k = flat ? 0 : 1;
  return { flat, line: w.a[1 - k], from: Math.min(w.a[k], w.b[k]), to: Math.max(w.a[k], w.b[k]) };
};
/** Trecho em comum entre um lado e uma parede, ou null. */
function shared(s: Omit<Side, 'out'>, w: Pick<Wall, 'a' | 'b'>): [number, number] | null {
  const k = spanOf(w), from = Math.max(s.from, k.from), to = Math.min(s.to, k.to);
  return k.flat === s.flat && k.line === s.line && to > from ? [from, to] : null;
}
const onShell = (scene: OfficeScene, s: Side): boolean => s.line === 0 || s.line === (s.flat ? scene.size.d : scene.size.w);

/** Trechos da borda que ainda não têm parede. */
function gapsOf(scene: OfficeScene, r: Rect): { a: [number, number]; b: [number, number] }[] {
  const out: { a: [number, number]; b: [number, number] }[] = [];
  for (const s of sidesOf(r)) {
    if (onShell(scene, s)) continue;
    const taken = scene.walls.flatMap((w) => { const t = shared(s, w); return t ? [t] : []; }).sort((p, q) => p[0] - q[0]);
    let at = s.from;
    for (const [from, to] of [...taken, [s.to, s.to]]) {
      if (from > at) out.push(s.flat ? { a: [at, s.line], b: [from, s.line] } : { a: [s.line, at], b: [s.line, from] });
      at = Math.max(at, to);
    }
  }
  return out;
}

export function roomProblem(scene: OfficeScene, r: Rect, kind: Partition = 'none', ignore = ''): RoomProblem | null {
  if (!ignore && (scene.rooms?.length ?? 0) >= ROOM_MAX) return 'limite';
  if (r.w < ROOM_MIN || r.d < ROOM_MIN) return 'pequena';
  if (!contains({ x: 0, z: 0, ...scene.size }, r)) return 'fora';
  if (scene.rooms?.some((o) => o.id !== ignore && overlaps(o, r))) return 'sobrepoe';
  if (kind !== 'none' && gapsOf(scene, r).some((g) => !addWall(scene, g.a, g.b, kind))) return 'movel';
  return null;
}

/** Cria a sala com as divisórias que faltam e, se ficou fechada, uma porta. */
export function addRoom(scene: OfficeScene, rect: Rect, info: Partial<RoomInfo> & { role: RoomRole }, kind: Partition): { scene: OfficeScene; room: Room } | RoomProblem {
  const problem = roomProblem(scene, rect, kind);
  if (problem) return problem;
  const room: Room = { id: info.id ?? uid('sala'), name: (info.name ?? '').trim().slice(0, ROOM_NAME_MAX) || roomName(scene, info.role), role: info.role, ...(info.projectId ? { projectId: info.projectId } : {}), x: rect.x, z: rect.z, w: rect.w, d: rect.d };
  let next: OfficeScene = scene;
  if (kind !== 'none') for (const g of gapsOf(scene, rect)) next = addWall(next, g.a, g.b, kind) ?? next;
  next = { ...next, rooms: [...(scene.rooms ?? []), room] };
  const door = kind === 'none' ? null : doorFor(next, room);
  return { scene: door ? { ...next, wallItems: [...next.wallItems, door] } : next, room };
}

/** Melhor lugar para a porta de uma sala fechada: dá para o corredor, perto do meio da parede. */
export function doorFor(scene: OfficeScene, room: Room): WallItem | null {
  const map = new WalkMap(scene), mine = map.inside(room);
  const good = mainRegions(scene, map);
  if (!mine.length || mine.some((c) => good.has(map.region(c)))) {
    // Já dá para entrar. Sem entrada no andar, a sala só está ligada se o maior pedaço sai dela.
    const free = new Set(mine.map((c) => map.region(c)));
    const inside = new Set(mine);
    if (!mine.length || map.open.some((c) => !inside.has(c) && free.has(map.region(c)))) return null;
  }
  const own = new Set(mine.map((c) => map.region(c)));
  const rank: Partial<Record<RoomRole, number>> = { corridor: 20, reception: 13, lounge: 9, cafe: 9, general: 8 };
  let best: WallItem | null = null, top = -Infinity;
  for (const s of sidesOf(room)) for (const wall of scene.walls) {
    const t = wall.shell ? null : shared(s, wall);
    if (!t) continue;
    const f = wallFrame(wall), start = s.flat ? wall.a[0] : wall.a[1];
    // Lado 1 é o da normal: a porta fica virada para fora da sala.
    const side = f.nx * s.out[0] + f.nz * s.out[1] > 0 ? 1 : -1;
    for (let p = t[0] + 1; p <= t[1] - 1; p++) {
      const it: WallItem = { id: uid('p'), catalogId: 'door_standard', wallId: wall.id, side, at: Math.abs(p - start) * HALF, y: CATALOG.door_standard.hang! };
      const cell = (k: number) => (s.flat ? map.cell(p, s.line + s.out[1] * k) : map.cell(s.line + s.out[0] * k, p));
      const inn = cell(-1), out = cell(1);
      if (inn === null || out === null || !own.has(map.region(inn)) || own.has(map.region(out)) || !canHang(scene, it)) continue;
      const x = (s.flat ? p : s.line + s.out[0]) * HALF, z = (s.flat ? s.line + s.out[1] : p) * HALF, next = roomAt(scene, x, z);
      const score = (good.has(map.region(out)) ? 100 : 0) + (next ? rank[next.role] ?? 0 : 16) - Math.abs(p - (s.from + s.to) / 2);
      if (score > top) { top = score; best = it; }
    }
  }
  return best;
}

/** Apaga a sala. Com `walls`, leva junto as divisórias que só serviam a ela. */
export function deleteRoom(scene: OfficeScene, id: string, walls: boolean): OfficeScene {
  const room = scene.rooms?.find((r) => r.id === id);
  if (!room) return scene;
  const rooms = scene.rooms!.filter((r) => r.id !== id), sides = sidesOf(room);
  const drop = new Set(!walls ? [] : scene.walls.filter((w) => {
    if (w.shell) return false;
    const k = spanOf(w), mine = sides.some((s) => { const t = shared(s, w); return t && t[0] === k.from && t[1] === k.to; });
    return mine && !rooms.some((r) => sidesOf(r).some((s) => shared(s, w)));
  }).map((w) => w.id));
  const { rooms: _, ...rest } = scene;
  return { ...rest, ...(rooms.length ? { rooms } : {}), walls: scene.walls.filter((w) => !drop.has(w.id)), wallItems: scene.wallItems.filter((i) => !drop.has(i.wallId)) };
}

export function patchRoom(scene: OfficeScene, id: string, patch: Partial<Room>): OfficeScene {
  return { ...scene, rooms: scene.rooms?.map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, ...patch };
    if (next.role !== 'project' || !next.projectId) delete next.projectId;
    if (!next.color) delete next.color;
    if (!next.named) delete next.named;
    return next;
  }) };
}

/** Lugar para uma sala de tamanho pronto: perto do ponto pedido, encostada em parede ou em outra sala, sem trancar ninguém. */
export function findRoomSpot(scene: OfficeScene, w: number, d: number, near: { x: number; z: number }, kind: Partition): Rect | null {
  const { w: W, d: D } = scene.size, rooms = scene.rooms ?? [], found: { r: Rect; score: number }[] = [];
  for (const [rw, rd] of w === d ? [[w, d]] : [[w, d], [d, w]]) for (let z = 0; z + rd <= D; z++) for (let x = 0; x + rw <= W; x++) {
    const r: Rect = { x, z, w: rw, d: rd };
    if (rooms.some((o) => overlaps(o, r)) || scene.walls.some((k) => !k.shell && wallCrosses(k, r))) continue;
    // Folga até a parede ou sala vizinha: zero é ótimo; um corredor estreito demais não serve para ninguém.
    const gap = [x, z, W - x - rw, D - z - rd], hug = gap.map((g) => (g === 0 ? 1 : 0));
    const touch = (i: number, g: number, share: number): void => { gap[i] = Math.min(gap[i], g); if (g === 0) hug[i] += share; };
    for (const o of rooms) {
      const alongX = o.z < z + rd && z < o.z + o.d, alongZ = o.x < x + rw && x < o.x + o.w;
      if (alongX) { const s = (Math.min(z + rd, o.z + o.d) - Math.max(z, o.z)) / rd; if (o.x + o.w <= x) touch(0, x - o.x - o.w, s); if (o.x >= x + rw) touch(2, o.x - x - rw, s); }
      if (alongZ) { const s = (Math.min(x + rw, o.x + o.w) - Math.max(x, o.x)) / rw; if (o.z + o.d <= z) touch(1, z - o.z - o.d, s); if (o.z >= z + rd) touch(3, o.z - z - rd, s); }
    }
    const score = gap.reduce((s, g, i) => s + hug[i] * 8 - (g > 0 && g < 3 ? 8 : 0), 0) - Math.hypot(x + rw / 2 - near.x, z + rd / 2 - near.z) * 0.5;
    found.push({ r, score });
  }
  found.sort((p, q) => q.score - p.score);
  const before = isolatedRooms(scene).size;
  let tries = 0, spare: Rect | null = null;
  for (const { r } of found) {
    if (roomProblem(scene, r, kind)) continue;
    spare ??= r;
    const made = addRoom(scene, r, { role: 'general' }, kind);
    if (typeof made !== 'string' && isolatedRooms(made.scene).size <= before) return r;
    if (++tries >= 16) break;
  }
  return spare;
}

/** Passagens na borda da sala: ponto em metros e a sala do outro lado. */
export function passagesOf(scene: OfficeScene, room: Room): { x: number; z: number; top: number; nx: number; nz: number; other?: Room }[] {
  const out: ReturnType<typeof passagesOf> = [];
  for (const it of scene.wallItems) {
    const def = CATALOG[it.catalogId], wall = scene.walls.find((w) => w.id === it.wallId);
    if (!def.pass || !wall) continue;
    const s = sidesOf(room).find((k) => shared(k, wall));
    if (!s) continue;
    const f = wallFrame(wall), x = f.ox + f.ux * it.at, z = f.oz + f.uz * it.at, along = (s.flat ? x : z) / HALF;
    if (along <= s.from || along >= s.to) continue;
    out.push({ x, z, top: Math.min(it.y + def.wall![1] / 2, heightOf(scene, wall)), nx: s.out[0], nz: s.out[1], other: roomAt(scene, x + s.out[0] * 0.4, z + s.out[1] * 0.4) });
  }
  return out;
}
