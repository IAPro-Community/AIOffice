// O andar visto de cima, em formas simples. Serve às miniaturas da aba Planta e ao mapa do prédio.
// Puro: sem DOM nem Three. Medidas em pixels do desenho.
import { CATALOG } from './catalog.ts';
import { roomColor } from './rooms.ts';
import { HALF, rectOf, wallFrame, wallItemSize, type OfficeScene } from './scene.ts';

export interface Box { x: number; y: number; w: number; h: number }
export interface Line { x1: number; y1: number; x2: number; y2: number }
export interface PlanShapes {
  /** Contorno do andar. */
  floor: Box;
  rooms: (Box & { id: string; color: string })[];
  patches: Box[];
  items: (Box & { kind: 'rug' | 'table' | 'seat' | 'plant' | 'lift' | 'other' })[];
  walls: (Line & { kind: 'solid' | 'glass' | 'half'; shell: boolean })[];
  /** Portas e vãos cortam a parede; `lift` é o elevador. */
  gaps: (Line & { lift: boolean })[];
  /** Pixels por meio-tile. */
  k: number;
}

/** Cabe em `width` x `height`, centrado e na proporção do andar. `null` se não sobra espaço. */
export function planShapes(doc: OfficeScene, width: number, height: number, pad = 6): PlanShapes | null {
  const { w, d } = doc.size, k = Math.min((width - pad * 2) / w, (height - pad * 2) / d);
  if (!(k > 0) || !Number.isFinite(k)) return null;
  const ox = (width - w * k) / 2, oy = (height - d * k) / 2, box = (r: { x: number; z: number; w: number; d: number }, inset = 0): Box => ({ x: ox + (r.x + inset) * k, y: oy + (r.z + inset) * k, w: (r.w - 2 * inset) * k, h: (r.d - 2 * inset) * k });
  const line = (a: [number, number], b: [number, number]): Line => ({ x1: ox + a[0] * k, y1: oy + a[1] * k, x2: ox + b[0] * k, y2: oy + b[1] * k });
  const items = doc.items.flatMap((it): PlanShapes['items'] => {
    const def = CATALOG[it.catalogId];
    if (def.mount === 'top') return [];
    return [{ ...box(rectOf(it), 0.12), kind: def.mount === 'rug' ? 'rug' : def.lift ? 'lift' : def.table ? 'table' : def.seat || def.rest ? 'seat' : it.catalogId.startsWith('plant') ? 'plant' : 'other' }];
  });
  const gaps = doc.wallItems.flatMap((it): PlanShapes['gaps'] => {
    const def = CATALOG[it.catalogId], wall = doc.walls.find((q) => q.id === it.wallId);
    if (!wall || !(def.pass || def.lift)) return [];
    const f = wallFrame(wall), half = wallItemSize(doc, it).w / 2, at = (o: number): [number, number] => [(f.ox + f.ux * (it.at + o)) / HALF, (f.oz + f.uz * (it.at + o)) / HALF];
    return [{ ...line(at(-half), at(half)), lift: !!def.lift }];
  });
  return {
    floor: box({ x: 0, z: 0, w, d }), k, gaps,
    rooms: (doc.rooms ?? []).map((r) => ({ ...box(r), id: r.id, color: roomColor(r) })),
    patches: doc.patches.map((p) => box(p)),
    // Tapete por baixo do resto.
    items: items.sort((a, b) => Number(b.kind === 'rug') - Number(a.kind === 'rug')),
    walls: doc.walls.map((q) => ({ ...line(q.a, q.b), kind: q.kind, shell: !!q.shell })),
  };
}
