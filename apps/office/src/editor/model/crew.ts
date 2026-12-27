// Onde cada agente fica no escritório: assentos, caminho livre e lugar na copa. Puro: sem DOM nem Three.
// Posições em metros; as células do chão são meios-tiles, como no documento.
import { CATALOG } from './catalog.ts';
import { FACING, HALF, overlaps, rectOf, roomAt, wallCrosses, wallFrame, type FloorItem, type OfficeScene, type Rect, type Room, type Wall } from './scene.ts';

export type Duty = 'work' | 'help' | 'roam';
/** `offline` não aparece no escritório. */
export function dutyOf(status: string): Duty | null {
  if (status === 'offline') return null;
  if (status === 'working' || status === 'shell') return 'work';
  return status === 'waiting_user' ? 'help' : 'roam';
}

export interface Seat { id: string; x: number; z: number; face: [number, number]; computer: boolean; /** Sala onde o assento está. */ room?: string; /** Mesa com computador em frente. */ desk?: string }
export interface Spot { x: number; z: number; face: [number, number] }

/** Cadeiras viradas para uma mesa. As mesas com computador vêm primeiro. */
export function seatsOf(doc: OfficeScene): Seat[] {
  const seats: Seat[] = [];
  for (const it of doc.items) {
    if (!CATALOG[it.catalogId].seat) continue;
    const r = rectOf(it), f = FACING[it.rot], probe: Rect = { x: r.x + f[0], z: r.z + f[1], w: r.w, d: r.d };
    const table = doc.items.find((o) => CATALOG[o.catalogId].table && overlaps(rectOf(o), probe));
    if (!table) continue;
    const x = (r.x + r.w / 2) * HALF, z = (r.z + r.d / 2) * HALF;
    const computer = table.catalogId.startsWith('desk') && table.variant !== 'clean';
    seats.push({ id: it.id, x, z, face: f, computer, room: roomAt(doc, x, z)?.id, ...(computer ? { desk: table.id } : {}) });
  }
  return seats.sort((a, b) => Number(b.computer) - Number(a.computer));
}

/**
 * Quem já tem lugar continua nele; quem chega pega o primeiro livre. Sem lugar: fica fora do mapa.
 * Com `roomOf`, quem tem sala só usa assento dela, e escolhe antes de quem pode sentar em qualquer canto.
 * Com `parentOf`, o subagente senta o mais perto possível de quem o chamou: ponha o pai antes dele em `ids`.
 */
export function assignSeats(ids: readonly string[], seats: readonly Seat[], held: ReadonlyMap<string, string>, roomOf: (id: string) => string | undefined = () => undefined, parentOf: (id: string) => string | undefined = () => undefined): Map<string, Seat> {
  const out = new Map<string, Seat>(), used = new Set<string>();
  const give = (id: string, ok: (s: Seat) => boolean): void => {
    if (out.has(id)) return;
    const room = roomOf(id), by = out.get(parentOf(id) ?? ''), free = seats.filter((k) => !used.has(k.id) && (!room || k.room === room) && ok(k)), far = (k: Seat): number => Number(!k.computer) * 100 + Math.hypot(k.x - by!.x, k.z - by!.z);
    const s = by ? free.sort((a, b) => far(a) - far(b))[0] : free[0];
    if (s) { out.set(id, s); used.add(s.id); }
  };
  for (const id of ids) give(id, (s) => s.id === held.get(id));
  for (const id of ids) if (roomOf(id)) give(id, () => true);
  for (const id of ids) give(id, () => true);
  return out;
}

/** O trecho reto entre dois pontos (em meios-tiles) atravessa a parede. */
function cuts(w: Wall, ax: number, az: number, bx: number, bz: number): boolean {
  const vertical = w.a[0] === w.b[0], k = vertical ? 0 : 1, line = w.a[k];
  const [p, q, s, t] = vertical ? [ax, bx, az, bz] : [az, bz, ax, bx];
  if ((p - line) * (q - line) >= 0) return false;
  const at = s + ((t - s) * (line - p)) / (q - p), o = 1 - k;
  return at >= Math.min(w.a[o], w.b[o]) && at <= Math.max(w.a[o], w.b[o]);
}

/** Peça com passagem no meio (catraca): as colunas barram, o vão fica livre. */
function laneOf(it: FloorItem): { posts: [Rect, Rect]; gap: Rect } | null {
  const lane = CATALOG[it.catalogId].lane, r = rectOf(it);
  if (!lane) return null;
  return it.rot % 2 === 0
    ? { posts: [{ ...r, w: lane }, { ...r, x: r.x + r.w - lane, w: lane }], gap: { ...r, x: r.x + lane, w: r.w - 2 * lane } }
    : { posts: [{ ...r, d: lane }, { ...r, z: r.z + r.d - lane, d: lane }], gap: { ...r, z: r.z + lane, d: r.d - 2 * lane } };
}

export class WalkMap {
  readonly w: number;
  readonly d: number;
  /** Células onde cabe um boneco em pé. */
  readonly open: number[] = [];
  private readonly free: Uint8Array;
  private readonly inner: Wall[];
  private regions: Int32Array | null = null;

  constructor(doc: OfficeScene) {
    const { w, d } = doc.size;
    this.w = w; this.d = d; this.free = new Uint8Array(w * d);
    this.inner = doc.walls.filter((k) => !k.shell);
    const solid = doc.items.filter((i) => CATALOG[i.catalogId].mount === 'floor').flatMap((i) => { const lane = laneOf(i); return lane ? lane.posts : [rectOf(i)]; });
    // Porta ou vão em divisória é passagem: o boneco inteiro precisa caber no vão.
    const doors = doc.wallItems.flatMap((i) => { const def = CATALOG[i.catalogId]; return def.pass ? [{ wallId: i.wallId, at: i.at / HALF, slack: def.wall![0] / HALF / 2 - 0.5 }] : []; });
    const blocks = (k: Wall, r: Rect, cx: number, cz: number): boolean => {
      if (!wallCrosses(k, r)) return false;
      const along = Math.abs(k.a[0] === k.b[0] ? cz - k.a[1] : cx - k.a[0]);
      return !doors.some((p) => p.wallId === k.id && Math.abs(p.at - along) <= p.slack + 1e-6);
    };
    // O boneco ocupa 2 x 2 meios-tiles: testa a área em volta do centro.
    for (let z = 0; z < d - 1; z++) for (let x = 0; x < w - 1; x++) {
      const r: Rect = { x: x + 0.3, z: z + 0.3, w: 1.4, d: 1.4 };
      if (solid.some((s) => overlaps(s, r)) || this.inner.some((k) => blocks(k, r, x + 1, z + 1))) continue;
      this.free[z * w + x] = 1; this.open.push(z * w + x);
    }
  }

  at(cell: number): { x: number; z: number } { return { x: ((cell % this.w) + 1) * HALF, z: (Math.floor(cell / this.w) + 1) * HALF }; }

  /** Pedaço do andar a que a célula pertence: dá para andar entre duas células do mesmo pedaço. -1 se ocupada. */
  region(cell: number): number {
    if (!this.regions) {
      const lab = this.regions = new Int32Array(this.free.length).fill(-1), { w } = this;
      for (const first of this.open) {
        if (lab[first] >= 0) continue;
        const queue = [first];
        lab[first] = first;
        for (let q = 0; q < queue.length; q++) {
          const c = queue[q], x = c % w;
          for (const k of [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) if (k >= 0 && k < lab.length && this.free[k] && lab[k] < 0) { lab[k] = first; queue.push(k); }
        }
      }
    }
    return this.regions[cell] ?? -1;
  }

  /** Célula do centro (em meios-tiles), se couber um boneco nela. */
  cell(cx: number, cz: number): number | null {
    const x = cx - 1, z = cz - 1;
    return x >= 0 && z >= 0 && x < this.w && z < this.d && this.free[z * this.w + x] ? z * this.w + x : null;
  }

  /** Células em que o boneco fica inteiro dentro da sala, sem pisar no vão da porta. */
  inside(r: Rect): number[] {
    return this.open.filter((c) => { const x = c % this.w, z = Math.floor(c / this.w); return x >= r.x && z >= r.z && x + 2 <= r.x + r.w && z + 2 <= r.z + r.d; });
  }

  /** Célula livre mais perto, sem pular uma divisória; se não houver, a mais perto de todas. */
  nearest(x: number, z: number, ok: (p: { x: number; z: number }) => boolean = () => true): number | null {
    let best: number | null = null, bd = Infinity, any: number | null = null, ad = Infinity;
    for (const c of this.open) {
      const p = this.at(c), dist = Math.hypot(p.x - x, p.z - z);
      if (dist >= bd || !ok(p)) continue;
      if (dist < ad) { ad = dist; any = c; }
      if (!this.inner.some((k) => cuts(k, x / HALF, z / HALF, p.x / HALF, p.z / HALF))) { bd = dist; best = c; }
    }
    return best ?? any;
  }

  /** Célula de um destes pedaços do andar, a um passo do ponto e sem parede no meio. */
  beside(x: number, z: number, regions: ReadonlySet<number>, far = 1.6): number | null {
    const c = this.nearest(x, z, (p) => Math.hypot(p.x - x, p.z - z) <= far && regions.has(this.region(this.cell(p.x / HALF, p.z / HALF)!)));
    if (c === null) return null;
    const p = this.at(c);
    return this.inner.some((k) => cuts(k, x / HALF, z / HALF, p.x / HALF, p.z / HALF)) ? null : c;
  }

  /** O maior pedaço ligado do andar. */
  largest(): number {
    const size = new Map<number, number>();
    for (const c of this.open) size.set(this.region(c), (size.get(this.region(c)) ?? 0) + 1);
    return [...size].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
  }

  /** Caminho em metros até `to`, contando o último passo (sentar). `null` se não dá para chegar. */
  path(from: { x: number; z: number }, to: { x: number; z: number }): [number, number][] | null {
    const { w } = this;
    let start = this.nearest(from.x, from.z), goal = this.nearest(to.x, to.z);
    if (start === null || goal === null) return null;
    // Cadeira encostada na parede: a célula mais perto pode ser um vão fechado atrás dela. Usa a do lado de cá.
    if (this.region(start) !== this.region(goal)) {
      const s = start, g = goal, near = (p: { x: number; z: number }, c: number, k: number): number | null => (this.region(c) === k ? c : this.beside(p.x, p.z, new Set([k])));
      const both = [this.region(s), this.region(g), this.largest()].map((k) => [near(from, s, k), near(to, g, k)] as const).find(([a, b]) => a !== null && b !== null);
      if (!both) return null;
      [start, goal] = both as [number, number];
    }
    const prev = new Int32Array(this.free.length).fill(-1), queue = [start];
    prev[start] = start;
    for (let q = 0; q < queue.length && prev[goal] < 0; q++) {
      const c = queue[q], x = c % w, z = Math.floor(c / w);
      const go = (dx: number, dz: number): boolean => x + dx >= 0 && x + dx < w && z + dz >= 0 && z + dz < this.d && this.free[c + dz * w + dx] === 1;
      const e = go(1, 0), o = go(-1, 0), s = go(0, 1), n = go(0, -1);
      // Diagonal só quando os dois lados estão livres: ninguém corta quina de mesa.
      for (const [ok, dx, dz] of [[e, 1, 0], [o, -1, 0], [s, 0, 1], [n, 0, -1], [e && s && go(1, 1), 1, 1], [e && n && go(1, -1), 1, -1], [o && s && go(-1, 1), -1, 1], [o && n && go(-1, -1), -1, -1]] as [boolean, number, number][]) {
        const k = c + dz * w + dx;
        if (ok && prev[k] < 0) { prev[k] = c; queue.push(k); }
      }
    }
    if (prev[goal] < 0) return null;
    const path: [number, number][] = [[to.x, to.z]];
    for (let c = goal; ; c = prev[c]) { const p = this.at(c); path.push([p.x, p.z]); if (c === start) break; }
    path.reverse();
    // Já está em cima do primeiro ponto, ou do destino.
    return path.filter(([x, z], i) => (i > 0 ? Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) : Math.hypot(x - from.x, z - from.z)) > 1e-6);
  }
}

/** Por onde os agentes chegam e vão embora: elevador, depois escada, depois porta em parede externa. */
export interface Entry {
  id: string; kind: 'elevator' | 'stairs' | 'door'; x: number; z: number;
  /** Para dentro do andar. */
  face: [number, number]; lift: boolean; cell: number;
  /** Fim da escada: o boneco sobe do pé (x, z) até aqui. */
  top?: { x: number; z: number; y: number };
}
const KINDS: Entry['kind'][] = ['elevator', 'stairs', 'door'];
export function entriesOf(doc: OfficeScene, map: WalkMap): Entry[] {
  const out: Entry[] = [];
  const add = (e: Omit<Entry, 'cell' | 'lift'>): void => {
    const cell = map.nearest(e.x + e.face[0] * 0.3, e.z + e.face[1] * 0.3);
    if (cell === null) return;
    const p = map.at(cell);
    // Móvel encostado na porta: por ali não passa ninguém.
    const side = Math.abs((p.x - e.x) * e.face[1] - (p.z - e.z) * e.face[0]);
    const ahead = (p.x - e.x) * e.face[0] + (p.z - e.z) * e.face[1];
    if (Math.abs(ahead) < 0.8 && side < 0.8) out.push({ ...e, lift: e.kind !== 'door', cell });
  };
  for (const it of doc.wallItems) {
    const def = CATALOG[it.catalogId], wall = doc.walls.find((k) => k.id === it.wallId);
    if (!wall?.shell || !(def.pass || def.lift)) continue;
    // O vão do elevador não fica no centro da peça: ao lado dele está o botão.
    const f = wallFrame(wall), off = def.lift ? 0.16 : 0, at = it.at - off * it.side;
    add({ id: it.id, kind: def.lift ? 'elevator' : 'door', x: f.ox + f.ux * at + f.nx * 0.2, z: f.oz + f.uz * at + f.nz * 0.2, face: [f.nx, f.nz] });
  }
  for (const it of doc.items) {
    if (!CATALOG[it.catalogId].lift) continue;
    const r = rectOf(it), f = FACING[it.rot], x = (r.x + r.w / 2) * HALF, z = (r.z + r.d / 2) * HALF, deep = ((Math.abs(f[0]) * r.w + Math.abs(f[1]) * r.d) * HALF) / 2;
    add({ id: it.id, kind: 'stairs', x: x + f[0] * (deep + 0.2), z: z + f[1] * (deep + 0.2), face: f, top: { x: x - f[0] * (deep - 0.4), z: z - f[1] * (deep - 0.4), y: 1.12 } });
  }
  return out.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

/** Células onde alguém pode ficar parado: fora de corredor, da catraca e da frente das saídas. */
export function standingCells(doc: OfficeScene, map: WalkMap, entries: readonly Entry[] = entriesOf(doc, map)): number[] {
  const halls = (doc.rooms ?? []).filter((r) => r.role === 'corridor'), lanes = doc.items.flatMap((i) => laneOf(i)?.gap ?? []);
  const inHall = (c: number): boolean => { const p = map.at(c); return halls.some((h) => p.x > h.x * HALF - 1e-6 && p.z > h.z * HALF - 1e-6 && p.x < (h.x + h.w) * HALF + 1e-6 && p.z < (h.z + h.d) * HALF + 1e-6); };
  const clear = (c: number): boolean => {
    const p = map.at(c), body: Rect = { x: p.x / HALF - 1, z: p.z / HALF - 1, w: 2, d: 2 };
    return !lanes.some((l) => overlaps(l, body)) && !entries.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < 1.1);
  };
  const good = map.open.filter((c) => !inHall(c));
  const best = good.filter(clear);
  return best.length ? best : good.length ? good : map.open;
}

/** Salas em que ninguém entra: fechadas sem porta, ou sem espaço livre. */
export function isolatedRooms(doc: OfficeScene, map: WalkMap = new WalkMap(doc)): Set<string> {
  const rooms = doc.rooms ?? [], out = new Set<string>();
  if (!rooms.length) return out;
  const good = mainRegions(doc, map);
  for (const r of rooms) if (!map.inside(r).some((c) => good.has(map.region(c)))) out.add(r.id);
  return out;
}

/** Pedaços do andar ligados à entrada; sem entrada nenhuma, vale o maior. */
export function mainRegions(doc: OfficeScene, map: WalkMap): Set<number> {
  const entries = entriesOf(doc, map);
  if (entries.length) return new Set(entries.map((e) => map.region(e.cell)));
  return new Set(map.open.length ? [map.largest()] : []);
}

/** Lugar de pausa. Em `rest` o boneco para em (x, z) e senta em `sit`. */
export interface Leisure extends Spot { id: string; kind: 'coffee' | 'play' | 'rest' | 'meet' | 'talk' | 'wash'; /** Lugar na fila da cafeteira, ou lado da dupla de conversa: `group:n`. */ group?: string; n?: number; sit?: { x: number; z: number }; room?: string; /** De frente para uma TV: dá para assistir ou jogar videogame. */ screen?: boolean; /** Só com companhia: ninguém joga pingue-pongue sozinho. */ duo?: boolean; /** Onde o corpo fica de verdade, encostado no móvel: a célula do chão para um pouco antes. */ close?: { x: number; z: number }; /** Bica da torneira. */ tap?: { x: number; z: number } }

/** Até onde se enxerga a TV, em metros, e quanto ela pode ficar de lado (cosseno). */
const TV_FAR = 5.5, TV_AIM = 0.8;
/** Há uma TV na mesma sala, na frente de quem senta aqui. */
function tvAhead(doc: OfficeScene, x: number, z: number, face: [number, number], room: string | undefined): boolean {
  return doc.wallItems.some((it) => {
    if (it.catalogId !== 'tv_dashboard') return false;
    const w = doc.walls.find((k) => k.id === it.wallId);
    if (!w) return false;
    const f = wallFrame(w), nx = f.nx * it.side, nz = f.nz * it.side, tx = f.ox + f.ux * it.at + nx * 0.3, tz = f.oz + f.uz * it.at + nz * 0.3;
    const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz);
    return l > 0.6 && l <= TV_FAR && (dx * face[0] + dz * face[1]) / l >= TV_AIM && dx * nx + dz * nz < 0 && roomAt(doc, tx, tz)?.id === room;
  });
}

/** Sofás, bancos, banquetas de mesa sem computador e jogos. O café fica em `coffeeSpots`. */
export function leisureSpots(doc: OfficeScene, map: WalkMap): Leisure[] {
  const out: Leisure[] = [], good = mainRegions(doc, map);
  // De onde se chega a pé. Vão fechado atrás de um móvel não serve; sala inteira sem porta, sim (lá o boneco aparece).
  const reach = (x: number, z: number, c: number | null): number | null => (c === null || good.has(map.region(c)) ? c : map.beside(x, z, good) ?? (map.open.filter((k) => map.region(k) === map.region(c)).length >= 12 ? c : null));
  const add = (id: string, kind: 'play' | 'rest' | 'meet' | 'wash', x: number, z: number, face: [number, number], want: { x: number; z: number }, sit: boolean, more: Partial<Leisure> = {}): void => {
    const c = map.nearest(want.x, want.z);
    if (c === null) return;
    const p = map.at(c);
    if (Math.hypot(p.x - want.x, p.z - want.z) > 0.8) return;
    const from = reach(want.x, want.z, c);
    const room = roomAt(doc, x, z)?.id;
    if (from !== null) out.push({ id, kind, ...map.at(from), face, ...(sit ? { sit: { x, z } } : {}), room, ...(kind === 'rest' && tvAhead(doc, x, z, face, room) ? { screen: true } : {}), ...more });
  };
  for (const it of doc.items) {
    const def = CATALOG[it.catalogId], r = rectOf(it), f = FACING[it.rot], cx = (r.x + r.w / 2) * HALF, cz = (r.z + r.d / 2) * HALF;
    // Meia medida na direção do olhar e ao longo do móvel, em metros.
    const deep = (Math.abs(f[0]) * r.w + Math.abs(f[1]) * r.d) * HALF / 2, wide = (Math.abs(f[1]) * r.w + Math.abs(f[0]) * r.d) * HALF;
    if (def.rest) {
      const step = (wide - 0.2) / def.rest;
      for (let i = 0; i < def.rest; i++) {
        const o = (i - (def.rest - 1) / 2) * step, x = cx + Math.abs(f[1]) * o, z = cz + Math.abs(f[0]) * o;
        add(`${it.id}:${i}`, 'rest', x, z, f, { x: x + f[0] * (deep + 0.5), z: z + f[1] * (deep + 0.5) }, true);
      }
    } else if (it.catalogId === 'arcade_cabinet') add(it.id, 'play', cx, cz, [-f[0] || 0, -f[1] || 0], { x: cx + f[0] * (deep + 0.5), z: cz + f[1] * (deep + 0.5) }, false, { close: { x: cx + f[0] * 0.66, z: cz + f[1] * 0.66 } });
    else if (it.catalogId === 'kitchen_sink') {
      // A cuba fica um pouco para o lado: é na frente dela que se lava a mão.
      const at = (side: number, front: number): { x: number; z: number } => ({ x: cx + f[1] * side + f[0] * front, z: cz - f[0] * side + f[1] * front });
      add(it.id, 'wash', cx, cz, [-f[0] || 0, -f[1] || 0], at(0.1, deep + 0.5), false, { close: at(0.1, 0.7), tap: at(0.1, -0.1) });
    } else if (it.catalogId === 'pingpong_table') for (const k of [1, -1]) {
      const ux = r.w >= r.d ? k : 0, uz = r.w >= r.d ? 0 : k, half = (Math.max(r.w, r.d) * HALF) / 2 + 0.5;
      add(`${it.id}:${k}`, 'play', cx, cz, [-ux || 0, -uz || 0], { x: cx + ux * half, z: cz + uz * half }, false, { duo: true, close: { x: cx + ux * 1.68, z: cz + uz * 1.68 } });
    }
  }
  const meeting = new Set((doc.rooms ?? []).filter((r) => r.role === 'meeting').map((r) => r.id));
  for (const s of seatsOf(doc)) {
    if (s.computer) continue;
    // Na sala de reunião, toda cadeira em volta da mesa serve; fora dela, só banqueta.
    const meet = !!s.room && meeting.has(s.room), stool = doc.items.find((i) => i.id === s.id)!.catalogId === 'stool', c = meet || stool ? reach(s.x, s.z, map.nearest(s.x, s.z)) : null;
    if (c !== null) out.push({ id: s.id, kind: meet ? 'meet' : 'rest', ...map.at(c), face: s.face, sit: { x: s.x, z: s.z }, room: s.room });
  }
  return out;
}

/** Lugares em pé de frente para a cafeteira, a geladeira, o bebedouro ou a máquina de snacks. */
export function coffeeSpots(doc: OfficeScene, map: WalkMap): Spot[] { return machines(doc, map).map((m) => m.spot); }
function machines(doc: OfficeScene, map: WalkMap): { id: string; coffee: boolean; spot: Spot }[] {
  const out: { id: string; coffee: boolean; spot: Spot }[] = [], good = mainRegions(doc, map);
  for (const it of doc.items) {
    if (!['coffee_machine', 'water_cooler', 'mini_fridge', 'vending_machine'].includes(it.catalogId)) continue;
    const r = rectOf(it), cx = (r.x + r.w / 2) * HALF, cz = (r.z + r.d / 2) * HALF;
    const apart = (p: { x: number; z: number }): boolean => !out.some((o) => Math.hypot(o.spot.x - p.x, o.spot.z - p.z) < 0.9);
    const c = map.nearest(cx, cz, (p) => Math.hypot(p.x - cx, p.z - cz) < 1.8 && good.has(map.region(map.cell(p.x / HALF, p.z / HALF)!)) && apart(p)) ?? map.nearest(cx, cz, apart);
    if (c === null) continue;
    const p = map.at(c), dx = cx - p.x, dz = cz - p.z, l = Math.hypot(dx, dz);
    if (l > 0.01 && l < 1.8) out.push({ id: it.id, coffee: it.catalogId === 'coffee_machine', spot: { ...p, face: [dx / l, dz / l] } });
  }
  return out;
}

/** Quem está na frente da cafeteira e até dois esperando atrás. As outras máquinas não fazem fila. */
export function breakSpots(doc: OfficeScene, map: WalkMap): Leisure[] {
  const all = machines(doc, map), out: Leisure[] = [];
  const free = (x: number, z: number): boolean => [...all.map((m) => m.spot), ...out].every((o) => Math.hypot(o.x - x, o.z - z) >= 0.85);
  for (const { id, coffee, spot } of all) {
    const room = roomAt(doc, spot.x, spot.z)?.id, group = `fila:${id}`;
    out.push({ id: `${group}:0`, kind: 'coffee', ...spot, room, ...(coffee ? { group, n: 0 } : {}) });
    if (!coffee) continue;
    // A fila sai para trás de quem é atendido; sem espaço, para um dos lados.
    const [fx, fz] = Math.abs(spot.face[0]) > Math.abs(spot.face[1]) ? [Math.sign(spot.face[0]), 0] : [0, Math.sign(spot.face[1])];
    let last: Spot = spot;
    for (let n = 1; n <= 2; n++) {
      const next = [[-fx, -fz], [fz, fx], [-fz, -fx]].map(([dx, dz]) => ({ x: last.x + dx, z: last.z + dz })).find((p) => map.cell(Math.round(p.x / HALF), Math.round(p.z / HALF)) !== null && roomAt(doc, p.x, p.z)?.id === room && free(p.x, p.z));
      if (!next) break;
      const l = Math.hypot(last.x - next.x, last.z - next.z), here: Spot = { ...next, face: [(last.x - next.x) / l, (last.z - next.z) / l] };
      out.push({ id: `${group}:${n}`, kind: 'coffee', ...here, room, group, n }); last = here;
    }
  }
  return out;
}

/** Duplas em pé, frente a frente, no lounge: longe da porta e de quem está sentado. */
export function talkSpots(doc: OfficeScene, map: WalkMap, busy: readonly Spot[], standing: ReadonlySet<number> = new Set(standingCells(doc, map))): Leisure[] {
  const out: Leisure[] = [];
  for (const r of doc.rooms ?? []) {
    if (r.role !== 'lounge') continue;
    const cells = new Set(map.inside(r).filter((c) => standing.has(c))), most = Math.max(1, Math.min(3, Math.floor((r.w * r.d) / 70)));
    const far = (x: number, z: number, l: number, list: readonly Spot[]): boolean => list.every((s) => Math.hypot(s.x - x, s.z - z) >= l);
    const mine: Leisure[] = [];
    // Sala grande tem uma roda de quatro, um em cada canto de um metro, todos olhando para o meio.
    if (most > 1) for (const c of cells) {
      const p = map.at(c), x = Math.round(p.x / HALF), z = Math.round(p.z / HALF), four = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([dx, dz]) => map.cell(x + dx, z + dz)), hub = map.cell(x + 1, z + 1);
      if (hub === null || !four.every((k): k is number => k !== null && cells.has(k)) || !four.every((k) => { const o = map.at(k); return far(o.x, o.z, 1.2, busy); })) continue;
      const mid = map.at(hub), group = `roda:${r.id}`;
      four.forEach((k, n) => { const o = map.at(k), l = Math.hypot(mid.x - o.x, mid.z - o.z); mine.push({ id: `${group}:${n}`, kind: 'talk', ...o, face: [(mid.x - o.x) / l, (mid.z - o.z) / l], room: r.id, group, n }); });
      break;
    }
    const ring = mine.length;
    // Primeiro com folga de todo mundo; numa sala cheia, mais perto.
    for (const room of [1.2, 0.8]) for (const c of cells) {
      if (mine.length >= Math.max(ring, most * 2)) break;
      const p = map.at(c);
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const q = map.cell(Math.round(p.x / HALF) + 2 * dx, Math.round(p.z / HALF) + 2 * dz), m = map.cell(Math.round(p.x / HALF) + dx, Math.round(p.z / HALF) + dz);
        if (q === null || m === null || !cells.has(q)) continue;
        const o = map.at(q), group = `conversa:${r.id}:${mine.length / 2}`;
        if (![p, o].every((k) => far(k.x, k.z, room, busy) && far(k.x, k.z, 1.8, mine))) continue;
        mine.push({ id: `${group}:0`, kind: 'talk', ...p, face: [dx, dz], room: r.id, group, n: 0 }, { id: `${group}:1`, kind: 'talk', ...o, face: [-dx || 0, -dz || 0], room: r.id, group, n: 1 });
        break;
      }
    }
    out.push(...mine);
  }
  return out;
}
