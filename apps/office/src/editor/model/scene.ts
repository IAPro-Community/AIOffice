// Documento de cena: fonte única do escritório. O Three.js só desenha isto.
// Posições de chão em meios-tiles inteiros (1 tile = 1 m). Itens de parede em metros. Puro: sem DOM nem Three.
import { ROOM_ROLES, type RoomInfo } from '../../app/contracts.ts';
import { CATALOG } from './catalog.ts';

export type Rot = 0 | 1 | 2 | 3;
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type WallFinish = 'lisa' | 'tijolo' | 'ripado' | 'concreto' | 'faixa' | 'azulejo' | 'listras';
export type FloorFinish = 'madeira' | 'porcelanato' | 'carpete' | 'cimento' | 'xadrez' | 'neon';
export type WallKind = 'solid' | 'glass' | 'half';
export type SignFinish = 'adesivo' | 'relevo' | 'placa' | 'neon';

/** `tile`: textura pronta (view/tiles.ts). Se ela faltar, vale o acabamento com as cores daqui. */
export interface WallPaint { finish: WallFinish; color: string; color2: string; led?: string; tile?: string }
export interface FloorPaint { finish: FloorFinish; color: string; color2: string; tile?: string }

export interface Palette { wood: string; fabric: string; metal: string; accent: string }

export interface OfficeStyle {
  id: string;
  name: string;
  palette: Palette;
  /** Pintura por parede externa; `inner` vale para as divisórias. */
  walls: { n: WallPaint; e: WallPaint; s: WallPaint; w: WallPaint; inner: WallPaint };
  floor: FloorPaint;
  /** Pisos das áreas: `soft` veste carpetes, `hard` veste o resto. */
  areas?: { soft: FloorPaint; hard: FloorPaint };
  /** Cor dos letreiros que ainda seguem o estilo. Sem ela, vale o destaque. */
  sign?: string;
  time: TimeOfDay;
  backdrop: string;
}

export interface Wall {
  id: string;
  a: [number, number];
  b: [number, number];
  kind: WallKind;
  paint: WallPaint;
  /** Parede externa: acompanha o tamanho do escritório e não pode ser apagada. */
  shell?: boolean;
}

export interface FloorItem {
  id: string;
  catalogId: string;
  /** Canto de menor x/z da área ocupada (já girada), em meios-tiles. */
  x: number;
  z: number;
  rot: Rot;
  variant?: string;
  color?: string;
}

export interface SignProps {
  finish: SignFinish;
  /** Largura em metros. */
  width: number;
  /** Uma cor só; ausente mantém as cores originais da imagem. */
  tint?: string;
  assetId?: string;
  removeBg?: boolean;
  text?: string;
  font?: 'pixel' | 'forte' | 'cursiva';
}

/** Para onde a seta da placa de corredor aponta; `none` é sem seta e `off` tira a linha. */
export type Way = 'left' | 'right' | 'up' | 'down';
export const ROW_WAYS = ['left', 'right', 'up', 'down', 'none', 'off'] as const;
/** Linha escrita à mão. Sem `text` ou sem `way`, aquela parte continua automática. */
export interface WayLine { text?: string; way?: (typeof ROW_WAYS)[number] }

export interface WallItem {
  id: string;
  catalogId: string;
  wallId: string;
  side: 1 | -1;
  /** Centro do item ao longo da parede, a partir de `a`, em metros. */
  at: number;
  /** Centro do item na altura, em metros. */
  y: number;
  variant?: string;
  color?: string;
  sign?: SignProps;
  /** Nome escrito na placa da sala. Ausente: o nome vem da sala atrás da parede. */
  text?: string;
  /** Linhas da placa de corredor, de cima para baixo. */
  rows?: WayLine[];
}

export interface FloorPatch { id: string; x: number; z: number; w: number; d: number; floor: FloorPaint }
/** Sala: área com nome dentro do andar. A borda vai na linha das paredes, em meios-tiles. */
export interface Room extends RoomInfo { x: number; z: number; w: number; d: number; color?: string; }
export interface Asset { name: string; dataUrl: string; w: number; h: number }

export interface OfficeScene {
  schemaVersion: 1;
  id: string;
  name: string;
  size: { w: number; d: number };
  wallHeight: number;
  time: TimeOfDay;
  style: OfficeStyle;
  walls: Wall[];
  floor: FloorPaint;
  patches: FloorPatch[];
  items: FloorItem[];
  wallItems: WallItem[];
  /** Ausente: o andar inteiro é uma sala só. */
  rooms?: Room[];
  assets: Record<string, Asset>;
  brandId?: string;
}

export interface Rect { x: number; z: number; w: number; d: number }

export const HALF = 0.5;
export const MIN_SIZE = 8;
export const MAX_SIZE = 48;
export const ROOM_MAX = 24;
export const ROOM_NAME_MAX = 60;
/** Menor lado de uma sala, em meios-tiles. */
export const ROOM_MIN = 3;

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

// ---------------------------------------------------------------- chão

export function footprint(catalogId: string, rot: Rot): { w: number; d: number } {
  const [w, d] = CATALOG[catalogId].size;
  return rot % 2 ? { w: d, d: w } : { w, d };
}

export function rectOf(it: Pick<FloorItem, 'catalogId' | 'rot' | 'x' | 'z'>): Rect {
  return { x: it.x, z: it.z, ...footprint(it.catalogId, it.rot) };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d;
}

export function contains(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.z >= outer.z && inner.x + inner.w <= outer.x + outer.w && inner.z + inner.d <= outer.z + outer.d;
}

/** A parede passa por dentro do retângulo (encostar na borda não conta). */
export function wallCrosses(w: Wall, r: Rect): boolean {
  const x0 = Math.min(w.a[0], w.b[0]), x1 = Math.max(w.a[0], w.b[0]);
  const z0 = Math.min(w.a[1], w.b[1]), z1 = Math.max(w.a[1], w.b[1]);
  return x0 === x1
    ? x0 > r.x && x0 < r.x + r.w && z0 < r.z + r.d && z1 > r.z
    : z0 > r.z && z0 < r.z + r.d && x0 < r.x + r.w && x1 > r.x;
}

/** Móvel com tampo que sustenta o item inteiro. */
export function supportOf(items: readonly FloorItem[], it: FloorItem): FloorItem | undefined {
  const r = rectOf(it);
  return items.find((o) => o.id !== it.id && CATALOG[o.catalogId].surface !== undefined && contains(rectOf(o), r));
}

export function childrenOf(items: readonly FloorItem[], parent: FloorItem): FloorItem[] {
  if (CATALOG[parent.catalogId].surface === undefined) return [];
  const r = rectOf(parent);
  return items.filter((o) => o.id !== parent.id && CATALOG[o.catalogId].mount === 'top' && contains(r, rectOf(o)));
}

export function canPlace(scene: OfficeScene, it: FloorItem, ignore: ReadonlySet<string> = new Set()): boolean {
  const def = CATALOG[it.catalogId];
  const r = rectOf(it);
  if (!contains({ x: 0, z: 0, w: scene.size.w, d: scene.size.d }, r)) return false;
  if (def.mount === 'rug') return true;
  const others = scene.items.filter((o) => o.id !== it.id && !ignore.has(o.id));
  if (def.mount === 'top') {
    return !!supportOf(others, it) && !others.some((o) => CATALOG[o.catalogId].mount === 'top' && overlaps(rectOf(o), r));
  }
  if (scene.walls.some((w) => !w.shell && wallCrosses(w, r))) return false;
  return !others.some((o) => CATALOG[o.catalogId].mount === 'floor' && overlaps(rectOf(o), r));
}

/** Gira 90° em torno do móvel e leva junto o que está no tampo. */
export function rotateWithChildren(parent: FloorItem, children: readonly FloorItem[]): FloorItem[] {
  const r = rectOf(parent);
  const rot = ((parent.rot + 1) % 4) as Rot;
  const moved: FloorItem = { ...parent, rot, x: parent.x + Math.trunc((r.w - r.d) / 2), z: parent.z + Math.trunc((r.d - r.w) / 2) };
  // rot cresce no sentido anti-horário visto de cima (eixo Y do Three.js): (x, z) local vira (z, w - x).
  const kids = children.map((c) => {
    const cr = rectOf(c);
    const lx = c.x - r.x, lz = c.z - r.z;
    return { ...c, rot: ((c.rot + 1) % 4) as Rot, x: moved.x + lz, z: moved.z + (r.w - lx - cr.w) };
  });
  return [moved, ...kids];
}

/** Procura o lugar livre mais perto de (x, z). */
export function nearestFree(scene: OfficeScene, it: FloorItem): FloorItem | null {
  const max = Math.max(scene.size.w, scene.size.d);
  for (let radius = 0; radius <= max; radius++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
        const cand = { ...it, x: it.x + dx, z: it.z + dz };
        if (canPlace(scene, cand)) return cand;
      }
    }
  }
  return null;
}

/** Direção para onde o item olha: rot 0 = +z, 1 = +x, 2 = -z, 3 = -x. */
export const FACING: readonly [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** Assento olha para a mesa vizinha; móvel encostado na parede vira as costas para ela. */
export function smartRot(scene: OfficeScene, it: FloorItem): Rot {
  const def = CATALOG[it.catalogId];
  const r = rectOf(it);
  if (def.seat && def.size[0] === def.size[1]) {
    for (let rot = 0; rot < 4; rot++) {
      const [fx, fz] = FACING[rot];
      const probe: Rect = { x: r.x + fx, z: r.z + fz, w: r.w, d: r.d };
      if (scene.items.some((o) => o.id !== it.id && CATALOG[o.catalogId].table && overlaps(rectOf(o), probe) && !overlaps(rectOf(o), r))) return rot as Rot;
    }
    return it.rot;
  }
  if (def.mount !== 'floor' || def.free) return it.rot;
  const near: Rot[] = [];
  if (r.z <= 0) near.push(0);
  if (r.x <= 0) near.push(1);
  if (r.z + r.d >= scene.size.d) near.push(2);
  if (r.x + r.w >= scene.size.w) near.push(3);
  return near.length && !near.includes(it.rot) ? near[0] : it.rot;
}

// ---------------------------------------------------------------- paredes

export interface WallFrame { ox: number; oz: number; ux: number; uz: number; nx: number; nz: number; length: number }

/** Eixos da parede em metros. A normal aponta para dentro nas paredes externas. */
export function wallFrame(w: Pick<Wall, 'a' | 'b'>): WallFrame {
  const dx = (w.b[0] - w.a[0]) * HALF, dz = (w.b[1] - w.a[1]) * HALF;
  const length = Math.hypot(dx, dz) || 1e-6;
  const ux = dx / length, uz = dz / length;
  return { ox: w.a[0] * HALF, oz: w.a[1] * HALF, ux, uz, nx: -uz || 0, nz: ux, length };
}

export const WALL_T = 0.2;
export const INNER_T = 0.12;

export function shellCorners(w: number, d: number): Record<'n' | 'e' | 's' | 'w', { a: [number, number]; b: [number, number] }> {
  return {
    n: { a: [0, 0], b: [w, 0] },
    e: { a: [w, 0], b: [w, d] },
    s: { a: [w, d], b: [0, d] },
    w: { a: [0, d], b: [0, 0] },
  };
}

export function heightOf(scene: OfficeScene, w: Wall): number {
  return w.kind === 'half' ? 1.2 : scene.wallHeight;
}

export function wallItemSize(scene: OfficeScene, it: WallItem): { w: number; h: number } {
  const def = CATALOG[it.catalogId];
  if (!it.sign) return { w: def.wall![0], h: def.wall![1] };
  return { w: it.sign.width, h: it.sign.width * signAspect(scene, it.sign) };
}

export function signAspect(scene: OfficeScene, s: SignProps): number {
  if (s.assetId) {
    const a = scene.assets[s.assetId];
    return a ? a.h / a.w : 0.4;
  }
  const n = Math.max(2, [...(s.text ?? '')].length);
  return Math.min(1, 1.5 / n);
}

export function canHang(scene: OfficeScene, it: WallItem): boolean {
  const wall = scene.walls.find((w) => w.id === it.wallId);
  const def = CATALOG[it.catalogId];
  if (!wall || (wall.kind === 'glass' && !it.sign && !def.onGlass)) return false;
  if (def.only && (def.only === 'shell') !== !!wall.shell) return false;
  const { w, h } = wallItemSize(scene, it);
  const L = wallFrame(wall).length, H = heightOf(scene, wall), e = 1e-6;
  if (it.at - w / 2 < -e || it.at + w / 2 > L + e || it.y - h / 2 < -e || it.y + h / 2 > H + e) return false;
  return !scene.wallItems.some((o) => {
    if (o.id === it.id || o.wallId !== it.wallId) return false;
    // Passagem em divisória é um vão: ocupa os dois lados.
    if (o.side !== it.side && (wall.shell || !(def.pass || CATALOG[o.catalogId].pass))) return false;
    const s = wallItemSize(scene, o);
    return Math.abs(o.at - it.at) < (s.w + w) / 2 - e && Math.abs(o.y - it.y) < (s.h + h) / 2 - e;
  });
}

/** Traz o item para dentro dos limites da parede. */
export function fitOnWall(scene: OfficeScene, it: WallItem): WallItem | null {
  const wall = scene.walls.find((w) => w.id === it.wallId);
  if (!wall) return null;
  const s = wallItemSize(scene, it), L = wallFrame(wall).length, H = heightOf(scene, wall);
  if (s.w > L || s.h > H) return null;
  return { ...it, at: Math.min(L - s.w / 2, Math.max(s.w / 2, it.at)), y: Math.min(H - s.h / 2, Math.max(s.h / 2, it.y)) };
}

/** O letreiro com outro texto. Menos letras deixam ele mais alto: se não couber no lugar, encolhe até caber. */
export function signWithText(scene: OfficeScene, it: WallItem, text: string): WallItem | null {
  const width = it.sign!.width;
  for (let w = width; w > 0.55; w = Math.round((w - 0.1) * 10) / 10) {
    const next = fitOnWall(scene, { ...it, sign: { ...it.sign!, text, width: w } });
    if (next && canHang(scene, next)) return next;
  }
  return null;
}

/** Lugar livre para um item de parede: tenta a parede pedida e depois as outras. */
export function nearestHang(scene: OfficeScene, it: WallItem): WallItem | null {
  // Mesma altura primeiro, em qualquer parede; só depois sobe ou desce. Divisórias ficam por último.
  const rank = (w: Wall): number => (w.id === it.wallId ? 0 : w.shell ? 1 : 2);
  const order = [...scene.walls].sort((a, b) => rank(a) - rank(b));
  for (const y of [it.y, it.y + 0.4, it.y - 0.4]) {
    for (const wall of order) {
      const L = wallFrame(wall).length;
      const start = wall.id === it.wallId ? it.at : L / 2;
      for (let k = 0; k <= Math.ceil(L / 0.25); k++) {
        for (const s of [1, -1]) {
          const cand: WallItem = { ...it, wallId: wall.id, side: wall.id === it.wallId ? it.side : 1, y, at: start + s * k * 0.25 };
          if (canHang(scene, cand)) return cand;
        }
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- salas

/** Sala que contém o ponto, em metros. */
export function roomAt(scene: OfficeScene, x: number, z: number): Room | undefined {
  const hx = x / HALF, hz = z / HALF;
  return scene.rooms?.find((r) => hx >= r.x && hx < r.x + r.w && hz >= r.z && hz < r.z + r.d);
}

// ---------------------------------------------------------------- operações

export type SizeProblem = 'limite' | 'item' | 'parede' | 'quadro' | 'sala';

export function resize(scene: OfficeScene, w: number, d: number): OfficeScene | SizeProblem {
  if (w < MIN_SIZE || d < MIN_SIZE || w > MAX_SIZE || d > MAX_SIZE) return 'limite';
  const room: Rect = { x: 0, z: 0, w, d };
  if (scene.items.some((i) => !contains(room, rectOf(i)))) return 'item';
  const old = scene.size;
  // Divisória e sala encostadas na parede que se move vão junto com ela.
  const moved = ([x, z]: [number, number], flat: boolean): [number, number] => [flat && x === old.w ? w : x, !flat && z === old.d ? d : z];
  const inner = new Map(scene.walls.filter((k) => !k.shell).map((k) => {
    const flat = k.a[1] === k.b[1];
    return [k.id, { a: moved(k.a, flat), b: moved(k.b, flat) }] as const;
  }));
  for (const k of scene.walls) {
    const n = inner.get(k.id);
    if (!n) continue;
    if ([n.a, n.b].some(([x, z]) => x > w || z > d) || Math.sign(n.b[0] - n.a[0]) !== Math.sign(k.b[0] - k.a[0]) || Math.sign(n.b[1] - n.a[1]) !== Math.sign(k.b[1] - k.a[1])) return 'parede';
  }
  const rooms = scene.rooms?.map((r) => ({
    ...r,
    w: r.x + r.w === old.w ? w - r.x : Math.min(r.w, w - r.x),
    d: r.z + r.d === old.d ? d - r.z : Math.min(r.d, d - r.z),
  }));
  if (rooms?.some((r) => r.w < ROOM_MIN || r.d < ROOM_MIN)) return 'sala';
  const c = shellCorners(w, d);
  // As paredes sul e oeste começam no canto que se move: mantém o item no mesmo ponto do escritório.
  const shift = { n: 0, e: 0, s: (w - scene.size.w) * HALF, w: (d - scene.size.d) * HALF } as Record<string, number>;
  for (const k of scene.walls) {
    const n = inner.get(k.id);
    if (n && (n.a[0] !== k.a[0] || n.a[1] !== k.a[1])) shift[k.id] = (n.a[0] - k.a[0] + n.a[1] - k.a[1]) * HALF;
  }
  const next: OfficeScene = {
    ...scene,
    size: { w, d },
    walls: scene.walls.map((k) => ({ ...k, ...(k.shell ? c[k.id as 'n'] : inner.get(k.id)!) })),
    ...(rooms ? { rooms } : {}),
    wallItems: scene.wallItems.map((i) => (shift[i.wallId] ? { ...i, at: i.at + shift[i.wallId] } : i)),
    patches: scene.patches
      .map((p) => ({ ...p, w: Math.min(p.w, w - p.x), d: Math.min(p.d, d - p.z) }))
      .filter((p) => p.w > 0 && p.d > 0),
  };
  return next.wallItems.every((i) => canHang(next, i)) ? next : 'quadro';
}

export const signTint = (s: OfficeStyle): string => s.sign ?? s.palette.accent;

export function applyStyle(scene: OfficeScene, style: OfficeStyle): OfficeScene {
  const areas = style.areas, was = signTint(scene.style);
  return {
    ...scene,
    style,
    time: style.time,
    floor: style.floor,
    patches: areas ? scene.patches.map((p) => ({ ...p, floor: p.floor.finish === 'carpete' ? areas.soft : areas.hard })) : scene.patches,
    // Letreiro com a cor do estilo anterior acompanha a troca; cor escolhida à mão fica.
    wallItems: scene.wallItems.map((i) => (i.sign?.tint === was ? { ...i, sign: { ...i.sign, tint: signTint(style) } } : i)),
    walls: scene.walls.map((w) => ({ ...w, paint: w.shell ? style.walls[w.id as 'n'] : style.walls.inner })),
  };
}

/** Transforma o que está na tela em um estilo reaproveitável em qualquer planta. */
export function captureStyle(scene: OfficeScene, name: string): OfficeStyle {
  const paint = (id: string) => scene.walls.find((w) => w.id === id)!.paint;
  return {
    id: uid('estilo'),
    name,
    palette: scene.style.palette,
    walls: { n: paint('n'), e: paint('e'), s: paint('s'), w: paint('w'), inner: scene.walls.find((w) => !w.shell)?.paint ?? scene.style.walls.inner },
    floor: scene.floor,
    ...(scene.style.areas ? { areas: { soft: scene.patches.find((p) => p.floor.finish === 'carpete')?.floor ?? scene.style.areas.soft, hard: scene.patches.find((p) => p.floor.finish !== 'carpete')?.floor ?? scene.style.areas.hard } } : {}),
    ...(scene.style.sign ? { sign: scene.style.sign } : {}),
    time: scene.time,
    backdrop: scene.style.backdrop,
  };
}

export function addWall(scene: OfficeScene, a: [number, number], b: [number, number], kind: WallKind): OfficeScene | null {
  if (a[0] === b[0] && a[1] === b[1]) return null;
  const wall: Wall = { id: uid('w'), a, b, kind, paint: scene.style.walls.inner };
  if (scene.items.some((i) => CATALOG[i.catalogId].mount === 'floor' && wallCrosses(wall, rectOf(i)))) return null;
  return { ...scene, walls: [...scene.walls, wall] };
}

export function removeById(scene: OfficeScene, id: string): OfficeScene {
  const it = scene.items.find((i) => i.id === id);
  if (it) {
    const drop = new Set([id, ...childrenOf(scene.items, it).map((c) => c.id)]);
    return { ...scene, items: scene.items.filter((i) => !drop.has(i.id)) };
  }
  const wall = scene.walls.find((w) => w.id === id);
  if (wall?.shell) return scene;
  return {
    ...scene,
    walls: scene.walls.filter((w) => w.id !== id),
    wallItems: scene.wallItems.filter((i) => i.id !== id && i.wallId !== id),
    patches: scene.patches.filter((p) => p.id !== id),
  };
}

// ---------------------------------------------------------------- arquivo

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const optColor = (v: unknown) => v === undefined || isColor(v);
const optText = (v: unknown) => v === undefined || typeof v === 'string';
const oneOf = (v: unknown, list: readonly string[]) => typeof v === 'string' && list.includes(v);
const isPaint = (p: unknown, finishes: readonly string[]) => isObj(p) && oneOf(p.finish, finishes) && isColor(p.color) && isColor(p.color2) && optColor(p.led) && (p.tile === undefined || (typeof p.tile === 'string' && /^[a-z0-9-]{1,48}$/.test(p.tile)));

export const WALL_FINISHES: readonly WallFinish[] = ['lisa', 'faixa', 'tijolo', 'ripado', 'concreto', 'azulejo', 'listras'];
export const FLOOR_FINISHES: readonly FloorFinish[] = ['madeira', 'porcelanato', 'cimento', 'carpete', 'xadrez', 'neon'];
const TIMES = ['day', 'dusk', 'night'];

export function isStyle(s: unknown): s is OfficeStyle {
  if (!isObj(s) || typeof s.id !== 'string' || typeof s.name !== 'string' || !isObj(s.palette) || !isObj(s.walls)) return false;
  const pal = s.palette, walls = s.walls;
  return ['wood', 'fabric', 'metal', 'accent'].every((k) => isColor(pal[k]))
    && ['n', 'e', 's', 'w', 'inner'].every((k) => isPaint(walls[k], WALL_FINISHES))
    && isPaint(s.floor, FLOOR_FINISHES) && oneOf(s.time, TIMES) && isColor(s.backdrop)
    && (s.sign === undefined || isColor(s.sign))
    && (s.areas === undefined || (isObj(s.areas) && isPaint(s.areas.soft, FLOOR_FINISHES) && isPaint(s.areas.hard, FLOOR_FINISHES)));
}

const ROOM_ID = /^[A-Za-z0-9_-]{1,64}$/;
function okRooms(rooms: unknown, size: { w: number; d: number }): boolean {
  if (rooms === undefined) return true;
  if (!Array.isArray(rooms) || rooms.length > ROOM_MAX) return false;
  const floor: Rect = { x: 0, z: 0, ...size };
  return rooms.every((r, i) => isObj(r) && typeof r.id === 'string' && ROOM_ID.test(r.id)
    && typeof r.name === 'string' && r.name.trim() !== '' && r.name.length <= ROOM_NAME_MAX && oneOf(r.role, ROOM_ROLES)
    && optText(r.projectId) && optColor(r.color) && (r.named === undefined || typeof r.named === 'boolean') && [r.x, r.z, r.w, r.d].every(Number.isInteger)
    && (r.w as number) >= ROOM_MIN && (r.d as number) >= ROOM_MIN && contains(floor, r as unknown as Rect)
    && rooms.slice(0, i).every((o) => o.id !== r.id && !overlaps(o, r as unknown as Rect)));
}

/** Lê uma cena salva ou importada. Devolve null se algo estiver fora do formato. */
export function parseScene(raw: unknown): OfficeScene | null {
  if (!isObj(raw) || raw.schemaVersion !== 1 || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  const s = raw as unknown as OfficeScene;
  if (!isObj(s.size) || !Number.isInteger(s.size.w) || !Number.isInteger(s.size.d)) return null;
  if ([s.size.w, s.size.d].some((v) => v < MIN_SIZE || v > MAX_SIZE)) return null;
  if (!isNum(s.wallHeight) || s.wallHeight < 2.4 || s.wallHeight > 4 || !oneOf(s.time, TIMES) || !isStyle(s.style)) return null;
  if (!isPaint(s.floor, FLOOR_FINISHES)) return null;
  if (!optText(s.brandId)) return null;
  if (![s.walls, s.patches, s.items, s.wallItems].every(Array.isArray) || !isObj(s.assets)) return null;
  const corner = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger);
  const okWalls = s.walls.every((w) => isObj(w) && typeof w.id === 'string' && corner(w.a) && corner(w.b)
    && (w.a[0] === w.b[0]) !== (w.a[1] === w.b[1]) && oneOf(w.kind, ['solid', 'glass', 'half']) && isPaint(w.paint, WALL_FINISHES));
  if (!okWalls || !['n', 'e', 's', 'w'].every((id) => s.walls.some((w) => w.id === id && w.shell))) return null;
  const okPatches = s.patches.every((p) => isObj(p) && typeof p.id === 'string' && [p.x, p.z, p.w, p.d].every(Number.isInteger) && isPaint(p.floor, FLOOR_FINISHES));
  const okItems = s.items.every((i) => isObj(i) && typeof i.id === 'string' && Object.hasOwn(CATALOG, i.catalogId) && CATALOG[i.catalogId].mount !== 'wall'
    && Number.isInteger(i.x) && Number.isInteger(i.z) && [0, 1, 2, 3].includes(i.rot) && optColor(i.color) && optText(i.variant));
  const okAssets = Object.values(s.assets).every((a) => isObj(a) && typeof a.name === 'string' && typeof a.dataUrl === 'string'
    && /^data:image\/(png|jpeg|webp);base64,/.test(a.dataUrl) && isNum(a.w) && isNum(a.h) && a.w > 0 && a.h > 0);
  const okSign = (g: unknown) => g === undefined || (isObj(g) && oneOf(g.finish, ['adesivo', 'relevo', 'placa', 'neon']) && isNum(g.width) && g.width > 0 && optColor(g.tint)
    && optText(g.text) && optText(g.assetId) && (g.font === undefined || oneOf(g.font, ['pixel', 'forte', 'cursiva'])));
  const okText = (t: unknown) => t === undefined || (typeof t === 'string' && t.length <= ROOM_NAME_MAX);
  const okRows = (l: unknown) => l === undefined || (Array.isArray(l) && l.length <= 3 && l.every((r) => isObj(r) && okText(r.text) && (r.way === undefined || oneOf(r.way, ROW_WAYS))));
  const okWallItems = s.wallItems.every((i) => isObj(i) && typeof i.id === 'string' && Object.hasOwn(CATALOG, i.catalogId) && CATALOG[i.catalogId].mount === 'wall'
    && (i.side === 1 || i.side === -1) && isNum(i.at) && isNum(i.y) && s.walls.some((w) => w.id === i.wallId) && optColor(i.color) && optText(i.variant) && okSign(i.sign) && okText(i.text) && okRows(i.rows)
    && (!!i.sign || !!CATALOG[i.catalogId].wall));
  return okPatches && okItems && okAssets && okWallItems && okRooms(s.rooms, s.size) ? s : null;
}

/** Mesmas regras da central (OFFICE_ID_PATTERN e OFFICE_NAME_MAX). */
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const NAME_MAX = 80;
/** Lê um escritório gravado. Identificador fora do formato da central vira `id`, e o nome é aparado. */
export function readOffice(raw: unknown, id: string): OfficeScene | null {
  const s = parseScene(raw);
  if (!s) return null;
  const name = s.name.trim().slice(0, NAME_MAX) || 'Meu escritório', okId = ID.test(s.id);
  return okId && name === s.name ? s : { ...s, name, id: okId ? s.id : id };
}
