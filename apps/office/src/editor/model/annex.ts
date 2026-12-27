// Ala automática: sala que nasce para projeto que ficou sem sala neste andar, e jardim quando ele vai embora, como na 2.4.7.
// É só cena. O andar gravado nunca muda: a ala encosta do lado de fora de uma parede externa e some sem deixar rastro.
// Puro: sem DOM nem Three.
import type { RoomInfo, RoomTag } from '../../app/contracts.ts';
import { CATALOG } from './catalog.ts';
import { isolatedRooms, mainRegions, WalkMap } from './crew.ts';
import { canHang, HALF, roomAt, shellCorners, type FloorItem, type FloorPaint, type FloorPatch, type OfficeScene, type Rect, type Room, type Rot, type Wall, type WallItem } from './scene.ts';

/** Onde a cena pode pôr a ala: só em andar como veio do modelo, em qualquer andar com salas, ou nunca. */
export const WINGS = ['new', 'all', 'off'] as const;
export type WingMode = (typeof WINGS)[number];

/** Medidas em meios-tiles: corredor da ala, fundo das salas e menor frente de cada vaga. */
export const AISLE = 4, DEEP = 10, FRONT = 10, MOST = 4;
/** `room`: sala montada. Sem isso, a vaga é jardim. `closing`: o projeto foi embora e a sala espera esvaziar. */
export interface Slot { project: string; name: string; room: boolean; closing?: boolean }
/** Encostada na parede leste ou sul, com a passagem em `at` e quantas vagas cabem. */
export interface Plan { side: 'e' | 's'; at: number; door: 'arch_opening' | 'door_standard'; slots: number }

export const roomId = (i: number): string => `ala-${i + 1}`;
export const isWing = (id: string): boolean => /^ala-\d+$/.test(id);

// ---------------------------------------------------------------- onde cabe

const RANK: Partial<Record<string, number>> = { corridor: 30, general: 10, reception: 8, lounge: 3, cafe: 3 };
/** Melhor parede para a ala. `null`: não há por onde passar sem mexer no que a pessoa pôs. */
export function planOf(doc: OfficeScene): Plan | null {
  if (!doc.rooms?.length) return null;
  const map = new WalkMap(doc), good = mainRegions(doc, map), before = isolatedRooms(doc, map).size, found: { plan: Plan; score: number }[] = [];
  for (const side of ['e', 's'] as const) {
    const L = side === 'e' ? doc.size.d : doc.size.w, slots = Math.min(MOST, Math.floor(L / FRONT));
    // Elevador ou porta de entrada nessa parede: ela continua sendo a rua.
    if (!slots || doc.wallItems.some((i) => i.wallId === side && (CATALOG[i.catalogId].pass || CATALOG[i.catalogId].lift))) continue;
    for (const door of ['arch_opening', 'door_standard'] as const) for (let at = 2; at <= L - 2; at++) {
      const cell = side === 'e' ? map.cell(doc.size.w - 1, at) : map.cell(at, doc.size.d - 1);
      if (cell === null || !good.has(map.region(cell))) continue;
      const room = side === 'e' ? roomAt(doc, (doc.size.w - 1) * HALF, at * HALF) : roomAt(doc, at * HALF, (doc.size.d - 1) * HALF);
      // Ninguém corta caminho por dentro da sala de um projeto ou de uma reunião.
      if (room && RANK[room.role] === undefined) continue;
      found.push({ plan: { side, at, door, slots }, score: slots * 6 + (room ? RANK[room.role]! : 10) + (door === 'arch_opening' ? 2 : 0) - Math.abs(at - L / 2) * 0.1 });
    }
  }
  found.sort((a, b) => b.score - a.score);
  let tries = 0;
  for (const { plan } of found) {
    const all = Array.from({ length: plan.slots }, (_, i): Slot => ({ project: `p${i}`, name: `p${i}`, room: true })), made = withAnnex(doc, plan, all);
    const gate = made.wallItems.find((i) => i.id === 'ala-vao')!;
    if (canHang(made, gate) && isolatedRooms(made).size <= before) return plan;
    if (++tries >= 40) break;
  }
  return null;
}

// ---------------------------------------------------------------- desenho

const GRASS: FloorPaint = { finish: 'carpete', color: '#5b9a4a', color2: '#7dbb5e' }, DECK: FloorPaint = { finish: 'madeira', color: '#b98a58', color2: '#94683f' };
type Look = 'in' | 'out' | 'more' | 'less';

/** O andar com a ala ao lado. `u` corre ao longo da parede antiga; `v` se afasta dela. */
export function withAnnex(doc: OfficeScene, plan: Plan, slots: readonly Slot[]): OfficeScene {
  const east = plan.side === 'e', { w, d } = doc.size, L = east ? d : w, grow = AISLE + DEEP, size = east ? { w: w + grow, d } : { w, d: d + grow };
  const point = (u: number, v: number): [number, number] => (east ? [w + v, u] : [u, d + v]);
  const rect = (u: number, v: number, du: number, dv: number): Rect => (east ? { x: w + v, z: u, w: dv, d: du } : { x: u, z: d + v, w: du, d: dv });
  const turn: Record<Look, Rot> = east ? { in: 3, out: 1, more: 0, less: 2 } : { in: 2, out: 0, more: 1, less: 3 };

  const corners = shellCorners(size.w, size.d), old = doc.walls.find((k) => k.id === plan.side)!, inner = doc.style.walls.inner;
  const walls: Wall[] = [...doc.walls.map((k) => (k.shell ? { ...k, ...corners[k.id as 'n'] } : k)), { id: 'ala-velha', a: old.a, b: old.b, kind: 'solid', paint: old.paint }];
  // A parede oposta ao canto que andou conta a distância do outro lado: a peça fica onde estava.
  const moved = east ? 's' : 'w';
  // Janela da parede antiga daria para dentro: a luz do dia agora entra pela parede nova.
  const wallItems: WallItem[] = doc.wallItems.filter((i) => i.wallId !== plan.side || !i.catalogId.startsWith('window_')).map((i) => (i.wallId === plan.side ? { ...i, wallId: 'ala-velha' } : i.wallId === moved ? { ...i, at: i.at + grow * HALF } : i));
  const items: FloorItem[] = [...doc.items], patches: FloorPatch[] = [...doc.patches], rooms: Room[] = [...doc.rooms ?? []];

  // Comprimento da parede antiga contado a partir do começo dela.
  const along = (wall: Pick<Wall, 'a'>, u: number): number => Math.abs(u - (east ? wall.a[1] : wall.a[0])) * HALF;
  wallItems.push({ id: 'ala-vao', catalogId: plan.door, wallId: 'ala-velha', side: 1, at: along(old, plan.at), y: CATALOG[plan.door].hang! });

  const n = Math.min(plan.slots, slots.length), wide = Math.floor(L / plan.slots), from = (i: number): number => i * wide, front = (i: number): number => (i === plan.slots - 1 ? L - from(i) : wide);
  for (let i = 0; i < n; i++) {
    const s = slots[i], u0 = from(i), W = front(i), id = roomId(i);
    const put = (key: string, catalogId: string, u: number, v: number, look: Look, extra: Partial<FloorItem> = {}): void => {
      const [a, b] = CATALOG[catalogId].size, flat = look === 'in' || look === 'out', r = rect(u0 + u, AISLE + v, flat ? a : b, flat ? b : a);
      items.push({ id: `${id}-${key}`, catalogId, x: r.x, z: r.z, rot: turn[look], ...extra });
    };
    // Divisória entre vagas: só onde uma das duas é sala.
    if (i > 0 && (s.room || slots[i - 1].room)) walls.push({ id: `${id}-lado`, a: point(u0, AISLE), b: point(u0, AISLE + DEEP), kind: 'solid', paint: inner });
    if (!s.room) { garden(put, i, W); patches.push({ id: `${id}-grama`, ...rect(u0, AISLE, W, DEEP), floor: GRASS }, { id: `${id}-deque`, ...rect(u0 + (i % 2 ? W - 6 : 0), AISLE + 4, 6, 6), floor: DECK }); continue; }
    rooms.push({ id, name: s.name.slice(0, 60) || 'Projeto', named: true, role: 'project', projectId: s.project, ...rect(u0, AISLE, W, DEEP) });
    const chair = i % 2 ? 'chair_gamer' : 'chair_ergonomic', right = W - 4;
    for (const [k, u, v, look] of [['a', 0, 8, 'single'], ['b', right, 8, 'dual'], ['c', 0, 2, 'dual'], ['d', right, 2, 'note']] as const) {
      put(`mesa-${k}`, 'desk_standard', u, v, 'in', { variant: look }); put(`cadeira-${k}`, chair, u + 1, v - 2, 'out');
    }
    put('vaso', 'plant_small', 0, 9, 'in'); put('luz', 'desk_lamp', W - 1, 9, 'in');
    if (W >= 12) put('planta', 'plant_tall', Math.floor(W / 2) - 1, 8, 'in');
    // Lado 1 da frente de vidro olha para o corredor.
    const glass: Wall = east ? { id: `${id}-frente`, a: point(u0, AISLE), b: point(u0 + W, AISLE), kind: 'glass', paint: inner } : { id: `${id}-frente`, a: point(u0 + W, AISLE), b: point(u0, AISLE), kind: 'glass', paint: inner };
    const mid = u0 + Math.floor(W / 2);
    walls.push(glass);
    wallItems.push({ id: `${id}-porta`, catalogId: 'door_standard', wallId: glass.id, side: 1, at: along(glass, mid), y: CATALOG.door_standard.hang! }, { id: `${id}-placa`, catalogId: 'room_nameplate', wallId: glass.id, side: 1, at: along(glass, mid + 3), y: CATALOG.room_nameplate.hang! });
    const far: WallItem = { id: `${id}-janela`, catalogId: 'window_large', wallId: plan.side, side: 1, at: along({ a: corners[plan.side].a }, u0 + W / 2), y: CATALOG.window_large.hang! };
    wallItems.push(far);
  }
  return { ...doc, size, walls, wallItems, items, patches, rooms };
}
/** Deque com guarda-sol, banco, árvore, moita e canteiro. A entrada fica livre. Vagas vizinhas saem espelhadas. */
function garden(put: (key: string, id: string, u: number, v: number, look: Look) => void, i: number, W: number): void {
  const flip = i % 2 === 1, at = (u: number, w: number): number => (flip ? W - u - w : u), more: Look = flip ? 'less' : 'more', less: Look = flip ? 'more' : 'less';
  put('sol', 'parasol_table', at(2, 2), 6, 'in'); put('banco-a', 'stool', at(1, 1), 6, more); put('banco-b', 'stool', at(4, 1), 7, less);
  put('arvore', 'garden_tree', at(W - 3, 3), 7, 'in'); put('moita', 'garden_bush', at(0, 2), 0, 'in'); put('banco', 'garden_bench', at(2, 4), 1, 'in');
  put('flores', 'flower_bed', at(W - 1, 1), 2, less);
}

// ---------------------------------------------------------------- quem usa cada vaga

/** `fixed`: a pessoa escolheu a sala dele. A ala não o leva, não abre por causa dele e não o conta. */
export interface Guest { id: string; status?: string; projectId?: string; projectName?: string; roomId?: string; fixed?: boolean }
const projectOf = (a: Guest): string => a.projectId ?? a.projectName ?? '';
/** Sala em que cai quem não tem sala de projeto: a mesma escolha do prédio, contando só este andar. */
export const spareRoom = (rooms: readonly RoomInfo[]): RoomInfo | undefined => rooms.find((r) => r.role === 'general') ?? rooms.find((r) => r.role === 'reception') ?? rooms[0];

/**
 * Vagas de um andar. Projeto novo pega a mesma vaga de antes ou o primeiro jardim; fica com ela enquanto
 * tiver alguém no escritório. Sem vaga, ele continua na sala geral, como sempre foi.
 */
export class Wing {
  slots: Slot[] = [];
  /** O que muda na tela: vaga, sala ou jardim, e nome. */
  get key(): string { return this.slots.map((s) => (s.room ? `${s.project}\n${s.name}` : '')).join('\t'); }
  get used(): boolean { return this.slots.length > 0; }

  /** `cap`: quantas vagas cabem; só é perguntado quando falta sala. `true` se alguma sala nasceu ou mudou de nome. Sala de quem foi embora só fecha em `clear`. */
  next(list: readonly Guest[], rooms: readonly RoomInfo[], cap: () => number): boolean {
    const was = this.key, spare = spareRoom(rooms), here = new Map<string, string>(), housed = new Set<string>(), need = new Set<string>();
    const kinds = new Map(rooms.map((r) => [r.id, r.role]));
    for (const a of list) {
      const p = projectOf(a);
      if (!p || a.fixed || a.status === 'offline') continue;
      if (!here.has(p) || a.projectName) here.set(p, a.projectName ?? here.get(p) ?? p);
      if (a.roomId !== undefined && kinds.get(a.roomId) === 'project') housed.add(p);
      else if (this.lost(a, spare) && a.status !== 'waiting_user' && a.status !== 'idle' && a.status !== 'done') need.add(p);
    }
    for (const s of this.slots) if (s.room) { s.closing = !here.has(s.project) || housed.has(s.project); if (!s.closing) s.name = here.get(s.project)!; }
    for (const p of need) {
      if (housed.has(p) || this.slots.some((s) => s.room && s.project === p)) continue;
      if (this.slots.length === 0) this.slots = Array.from({ length: cap() }, () => ({ project: '', name: '', room: false }));
      const spot = this.slots.find((s) => !s.room && s.project === p) ?? this.slots.find((s) => !s.room && !s.project) ?? this.slots.find((s) => !s.room);
      if (!spot) continue;
      Object.assign(spot, { project: p, name: here.get(p)!, room: true, closing: false });
    }
    return this.key !== was;
  }
  /** Está na sala de sobra porque o projeto não tem sala. Quem espera você na recepção está onde devia. */
  private lost(a: Guest, spare: RoomInfo | undefined): boolean { return !!spare && !a.fixed && a.roomId === spare.id && !(a.status === 'waiting_user' && spare.role === 'reception'); }
  /** Sala da ala para este agente, ou a que ele já tinha. */
  roomOf(a: Guest, rooms: readonly RoomInfo[]): string | undefined {
    const i = this.lost(a, spareRoom(rooms)) ? this.slots.findIndex((s) => s.room && s.project === projectOf(a)) : -1;
    return i < 0 ? a.roomId : roomId(i);
  }
  /** Vagas esperando esvaziar. */
  get closing(): number[] { return this.slots.flatMap((s, i) => (s.room && s.closing ? [i] : [])); }
  /** Desmonta a sala: a vaga vira jardim e lembra do projeto, que volta para ela se voltar. */
  clear(i: number): void { const s = this.slots[i]; if (s) { s.room = false; s.closing = false; } }
  /** Placas com a ala dentro: quem mudou para lá sai da conta da sala de sobra. */
  tags(base: readonly RoomTag[], list: readonly Guest[], rooms: readonly RoomInfo[]): readonly RoomTag[] {
    const mine = this.slots.flatMap((s, i): RoomTag[] => (s.room ? [{ roomId: roomId(i), project: s.name, count: 0, waiting: false }] : [])), out = new Map<string, number>();
    if (!mine.length) return base;
    for (const a of list) {
      const id = a.status === 'offline' ? undefined : this.roomOf(a, rooms), tag = mine.find((t) => t.roomId === id);
      if (!tag || a.roomId === undefined) continue;
      tag.count++; tag.waiting ||= a.status === 'waiting_user'; out.set(a.roomId, (out.get(a.roomId) ?? 0) + 1);
    }
    return [...base.map((t) => (out.has(t.roomId) ? { ...t, count: Math.max(0, t.count - out.get(t.roomId)!) } : t)), ...mine];
  }
  /** O que o navegador guarda: qual projeto usou cada vaga. Nada disso vai para o andar gravado. */
  save(): { project: string; name: string }[] { return this.slots.map(({ project, name }) => ({ project, name })); }
  /** Volta do navegador só com jardins: quem estiver trabalhando reabre a sala na próxima lista. */
  static read(raw: unknown, cap: number): Wing {
    const w = new Wing(), text = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 200) : '');
    if (Array.isArray(raw) && raw.length) w.slots = Array.from({ length: cap }, (_, i) => ({ project: text(raw[i]?.project), name: text(raw[i]?.name), room: false }));
    return w;
  }
}
