import { describe, expect, it } from 'vitest';
import { CATALOG, SHOP } from './catalog.ts';
import { breakSpots, entriesOf, isolatedRooms, leisureSpots, seatsOf, standingCells, talkSpots, WalkMap } from './crew.ts';
import { planShapes } from './plan2d.ts';
import { FLOOR_TEMPLATES, floorFrom, STARTERS, STYLES } from './presets.ts';
import { passagesOf } from './rooms.ts';
import { HALF, readOffice, roomAt, type FloorItem, type OfficeScene, type WallItem } from './scene.ts';
import { boardLines, signRows } from './wayfind.ts';

const of = (id: string): OfficeScene => STARTERS.find((s) => s.id === id)!.build(STYLES[0]);
const full = of('salas'), empty = (): OfficeScene => ({ ...STARTERS[0].build(STYLES[0]), size: { w: 20, d: 20 }, walls: [
  { id: 'n', a: [0, 0], b: [20, 0] }, { id: 'e', a: [20, 0], b: [20, 20] }, { id: 's', a: [20, 20], b: [0, 20] }, { id: 'w', a: [0, 20], b: [0, 0] },
].map((w) => ({ ...w, kind: 'solid', shell: true, paint: STYLES[0].walls.n }) as OfficeScene['walls'][number]) });
const item = (id: string, catalogId: string, x: number, z: number, rot: FloorItem['rot'] = 0): FloorItem => ({ id, catalogId, x, z, rot });
const hung = (id: string, catalogId: string, wallId: string, at: number, side: 1 | -1 = 1): WallItem => ({ id, catalogId, wallId, side, at, y: CATALOG[catalogId].hang! });

describe('peças de circulação', () => {
  it('as quatro estão na loja', () => { for (const id of ['stairs_portal', 'floor_directory', 'corridor_sign', 'lobby_turnstile']) expect(SHOP.some((d) => d.id === id), id).toBe(true); });
  it('a catraca deixa passar pelo meio, em pé ou girada, e barra nas colunas', () => {
    for (const rot of [0, 1] as const) {
      // Uma fileira de catracas de parede a parede: só dá para cruzar por dentro delas.
      const row = Array.from({ length: 5 }, (_, i) => (rot ? item(`c${i}`, 'lobby_turnstile', 9, i * 4, rot) : item(`c${i}`, 'lobby_turnstile', i * 4, 9, rot)));
      const map = new WalkMap({ ...empty(), items: row }), a = map.cell(3, 3)!, b = map.cell(17, 17)!;
      expect(map.region(a), `rot ${rot}`).toBe(map.region(b));
      const path = map.path(map.at(a), map.at(b))!, cross = path.filter(([x, z]) => Math.abs((rot ? x : z) / HALF - 10) < 1);
      expect(cross.length).toBeGreaterThan(0);
      for (const [x, z] of cross) expect(((rot ? z : x) / HALF) % 4).toBeCloseTo(2);
      expect(map.cell(rot ? 10 : 4, rot ? 4 : 10)).toBeNull();
    }
  });
  it('entrada: elevador, depois escada, depois porta', () => {
    const doc = { ...empty(), items: [item('esc', 'stairs_portal', 10, 0)], wallItems: [hung('p', 'door_standard', 'w', 3), hung('el', 'elevator_door', 'w', 7)] }, all = entriesOf(doc, new WalkMap(doc));
    expect(all.map((e) => [e.id, e.kind, e.lift])).toEqual([['el', 'elevator', true], ['esc', 'stairs', true], ['p', 'door', false]]);
    const s = all[1];
    expect(s.top!.y).toBeGreaterThan(0.5); expect(s.top!.z).toBeLessThan(s.z); expect(s.top!.x).toBeCloseTo(s.x);
    expect(entriesOf({ ...doc, items: [...doc.items, item('mesa', 'desk_standard', 10, 5)] }, new WalkMap({ ...doc, items: [...doc.items, item('mesa', 'desk_standard', 10, 5)] })).some((e) => e.kind === 'stairs')).toBe(false);
  });
});

describe('comportamento por uso da sala', () => {
  it('reunião: cada cadeira da mesa é lugar, virada para ela', () => {
    for (const id of ['salas', 'terreo', 'projetos']) {
      const doc = of(id), room = doc.rooms!.find((r) => r.role === 'meeting')!, spots = leisureSpots(doc, new WalkMap(doc)).filter((s) => s.room === room.id);
      const table = doc.items.find((i) => i.catalogId === 'meeting_table_6')!, cx = (table.x + 3) * HALF, cz = (table.z + 1.5) * HALF;
      expect(spots.length, id).toBe(doc.items.filter((i) => i.catalogId === 'chair_meeting').length);
      for (const s of spots) { expect(s.kind).toBe('meet'); expect(s.face[0] * (cx - s.sit!.x) + s.face[1] * (cz - s.sit!.z), s.id).toBeGreaterThan(0); }
    }
  });
  it('corredor, catraca e frente das saídas não são lugar de ficar parado', () => {
    for (const id of ['salas', 'terreo', 'projetos']) {
      const doc = of(id), map = new WalkMap(doc), cells = standingCells(doc, map), out = entriesOf(doc, map);
      expect(cells.length).toBeGreaterThan(50);
      for (const c of cells) { const p = map.at(c); expect(roomAt(doc, p.x, p.z)?.role).not.toBe('corridor'); expect(out.every((e) => Math.hypot(e.x - p.x, e.z - p.z) >= 1.1)).toBe(true); }
    }
    const hall = { ...empty(), rooms: [{ id: 'c', name: 'Corredor', role: 'corridor' as const, x: 0, z: 0, w: 20, d: 20 }] };
    expect(standingCells(hall, new WalkMap(hall)).length).toBeGreaterThan(0);
  });
  it('copa: fila de três na cafeteira, um atrás do outro, sem encostar', () => {
    for (const id of ['salas', 'terreo']) {
      const doc = of(id), line = breakSpots(doc, new WalkMap(doc)).filter((s) => s.group);
      expect(line.map((s) => s.n), id).toEqual([0, 1, 2]);
      for (let i = 1; i < 3; i++) {
        const a = line[i - 1], b = line[i], l = Math.hypot(a.x - b.x, a.z - b.z);
        expect(l).toBeGreaterThanOrEqual(0.85); expect(l).toBeLessThan(1.5); expect(b.room).toBe(a.room);
        expect(b.face[0] * (a.x - b.x) + b.face[1] * (a.z - b.z)).toBeCloseTo(l);
      }
    }
  });
  it('lounge grande: roda de quatro, todos olhando para o meio, longe dos sofás', () => {
    const doc = of('terreo'), map = new WalkMap(doc), busy = leisureSpots(doc, map), ring = talkSpots(doc, map, busy).filter((s) => s.id.startsWith('roda'));
    expect(ring.map((s) => s.n)).toEqual([0, 1, 2, 3]); expect(new Set(ring.map((s) => s.group)).size).toBe(1);
    const x = ring.reduce((t, s) => t + s.x, 0) / 4, z = ring.reduce((t, s) => t + s.z, 0) / 4;
    for (const s of ring) {
      const l = Math.hypot(x - s.x, z - s.z);
      expect(l).toBeCloseTo(Math.SQRT1_2); expect(s.x + s.face[0] * l).toBeCloseTo(x); expect(s.z + s.face[1] * l).toBeCloseTo(z);
      expect(busy.every((b) => Math.hypot(b.x - s.x, b.z - s.z) >= 1.2)).toBe(true);
    }
  });
  it('TV: só conta para quem senta de frente para ela, na mesma sala', () => {
    const screens = (doc: OfficeScene): string[] => leisureSpots(doc, new WalkMap(doc)).filter((s) => s.screen).map((s) => s.kind);
    for (const id of ['salas', 'terreo']) expect(screens(of(id)), id).toContain('rest');
    const doc = of('terreo');
    expect(screens({ ...doc, wallItems: doc.wallItems.filter((i) => i.catalogId !== 'tv_dashboard') })).toEqual([]);
    // A mesma TV, virada para o outro lado da parede, fica em outra sala.
    expect(screens({ ...doc, wallItems: doc.wallItems.map((i) => (i.catalogId === 'tv_dashboard' && i.wallId === 'd3' ? { ...i, side: 1 as const } : i)) })).toEqual([]);
  });
  it('lounge: duplas frente a frente, longe da porta e dos sofás', () => {
    for (const id of ['salas', 'terreo']) {
      const doc = of(id), map = new WalkMap(doc), busy = leisureSpots(doc, map), pairs = talkSpots(doc, map, busy).filter((s) => s.id.startsWith('conversa')), room = doc.rooms!.find((r) => r.role === 'lounge')!;
      expect(pairs.length, id).toBeGreaterThanOrEqual(2); expect(pairs.length % 2).toBe(0);
      for (let i = 0; i < pairs.length; i += 2) {
        const [a, b] = [pairs[i], pairs[i + 1]];
        expect(a.group).toBe(b.group); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1);
        expect(a.x + a.face[0]).toBeCloseTo(b.x); expect(a.z + a.face[1]).toBeCloseTo(b.z); expect(b.x + b.face[0]).toBeCloseTo(a.x);
        for (const p of [a, b]) { expect(p.room).toBe(room.id); expect(passagesOf(doc, room).every((d) => Math.hypot(d.x - p.x, d.z - p.z) > 0.7)).toBe(true); }
      }
    }
  });
});

describe('caminho', () => {
  it('todo lugar de pausa e toda mesa dos modelos se alcança a pé, da entrada e de volta', () => {
    for (const s of STARTERS) {
      const doc = s.build(STYLES[0]), map = new WalkMap(doc), e = entriesOf(doc, map)[0];
      for (const q of [...leisureSpots(doc, map), ...breakSpots(doc, map), ...seatsOf(doc)]) { expect(map.path(e, q), `${s.id} ${q.id}`).not.toBeNull(); expect(map.path(q, e), `${s.id} ${q.id} volta`).not.toBeNull(); }
    }
  });
  it('sala fechada continua fechada', () => {
    const doc = { ...empty(), walls: [...empty().walls, { id: 'd', a: [10, 0], b: [10, 20], kind: 'solid', paint: STYLES[0].walls.n } as OfficeScene['walls'][number]] };
    expect(new WalkMap(doc).path({ x: 4, z: 5 }, { x: 6, z: 5 })).toBeNull();
  });
});

describe('modelos de andar', () => {
  it('lista os modelos, com os dois novos', () => {
    expect(FLOOR_TEMPLATES.map((t) => t.id)).toEqual(expect.arrayContaining(['terreo', 'projetos', 'salas']));
    expect(new Set(FLOOR_TEMPLATES.map((t) => t.id)).size).toBe(FLOOR_TEMPLATES.length); for (const t of FLOOR_TEMPLATES) expect(t.name).toBeTruthy();
  });
  it('todo modelo abre, com elevador ou porta, em qualquer estilo, e ninguém fica preso', () => {
    for (const st of STYLES) for (const t of FLOOR_TEMPLATES) {
      const from = { ...full, style: st }, f = floorFrom(from, '  Segundo  ', t.id), name = `${t.id}/${st.id}`;
      expect(readOffice(JSON.parse(JSON.stringify(f)), 'x'), name).toEqual(f);
      expect(f.name).toBe('Segundo'); expect(f.id).not.toBe(full.id); expect(f.style.id).toBe(st.id);
      expect(entriesOf(f, new WalkMap(f)).length, name).toBeGreaterThan(0); expect(isolatedRooms(f).size, name).toBe(0);
    }
  });
  it('dois andares do mesmo modelo não repetem sala nem andar', () => {
    const a = floorFrom(full, 'A', 'projetos'), b = floorFrom(full, 'B', 'projetos'), ids = [...a.rooms!, ...b.rooms!].map((r) => r.id);
    expect(new Set(ids).size).toBe(12); expect(a.id).not.toBe(b.id);
  });
  it('marca do andar aberto vai junto; modelo desconhecido vira andar vazio', () => {
    const logo = { name: 'x', dataUrl: 'data:image/png;base64,AAAA', w: 10, h: 10 }, from = { ...full, brandId: 'b', assets: { b: logo } };
    expect(floorFrom(from, 'A', 'terreo').assets).toEqual({ b: logo }); expect(floorFrom(from, 'A', 'terreo').brandId).toBe('b');
    for (const id of [undefined, 'nada']) { const f = floorFrom(full, 'A', id); expect(f.items).toHaveLength(0); expect(f.size).toEqual(full.size); }
  });
  it('térreo e andar de projetos têm o que foi pedido', () => {
    const roles = (id: string): string => of(id).rooms!.map((r) => r.role).sort().join(' '), has = (id: string, c: string): boolean => [...of(id).items, ...of(id).wallItems].some((i) => i.catalogId === c);
    expect(roles('terreo')).toBe('cafe lounge meeting reception'); for (const c of ['reception_desk', 'waiting_bench', 'elevator_door']) expect(has('terreo', c), c).toBe(true);
    expect(roles('projetos')).toBe('corridor meeting project project project project'); expect(has('projetos', 'elevator_door')).toBe(true);
    const p = of('projetos'), seats = seatsOf(p); for (const r of p.rooms!.filter((k) => k.role === 'project')) expect(seats.filter((s) => s.room === r.id && s.computer).length, r.id).toBe(5);
  });
  it('mesmo modelo sem elevador ganha um que se alcança', () => { for (const id of ['andar', 'studio', 'home']) expect(entriesOf(floorFrom(full, 'A', id), new WalkMap(floorFrom(full, 'A', id)))[0].kind, id).toBe('elevator'); });
});

describe('quadro de andares e placa', () => {
  const lines = (n: number, here: number) => Array.from({ length: n }, (_, i) => ({ label: `${n - i}`, name: `Andar ${n - i}`, here: i === here, count: i }));
  it('sem lista mostra o andar aberto; lista longa nunca esconde onde você está', () => {
    expect(boardLines([], 'Térreo')).toEqual([{ label: '', name: 'Térreo', here: true, count: 0 }]);
    expect(boardLines(lines(8, 3), 'x')).toHaveLength(8);
    for (let k = 0; k < 20; k++) { const b = boardLines(lines(20, k), 'x'); expect(b).toHaveLength(8); expect(b.filter((l) => l.here), `aberto ${k}`).toHaveLength(1); expect(b[7].name).toBe('mais 13 andares'); }
  });
  it('a seta aponta para o lado de quem lê', () => {
    const rooms = [{ id: 'k', name: 'Copa', role: 'cafe' as const, x: 14, z: 0, w: 6, d: 6 }], doc = { ...empty(), rooms };
    // Parede de cima, lida olhando para o fundo: a copa está à direita. Na de baixo, à esquerda.
    expect(signRows(doc, hung('a', 'corridor_sign', 'n', 2))[0]).toMatchObject({ way: 'right', text: 'Copa' });
    expect(signRows(doc, hung('a', 'corridor_sign', 's', 8))[0].way).toBe('left');
    expect(signRows(empty(), hung('a', 'corridor_sign', 'n', 2))).toEqual([]);
    // Entre as portas dos projetos A e B, a mais perto é a da esquerda.
    const p = of('projetos'), sign = p.wallItems.find((i) => i.catalogId === 'corridor_sign')!;
    expect(signRows(p, sign).map((r) => [r.text, r.way])).toEqual([['Reunião', 'right'], ['Projetos', 'left']]);
  });
});

describe('desenho do andar visto de cima', () => {
  it('cabe na área pedida, na proporção do andar, com tudo dentro do contorno', () => {
    for (const s of STARTERS) for (const [w, h] of [[128, 76], [300, 90], [60, 200]]) {
      const doc = s.build(STYLES[0]), p = planShapes(doc, w, h)!, f = p.floor;
      expect(f.w / f.h).toBeCloseTo(doc.size.w / doc.size.d); expect(f.x).toBeGreaterThanOrEqual(5.99); expect(f.y).toBeGreaterThanOrEqual(5.99); expect(f.x + f.w).toBeLessThanOrEqual(w - 5.99); expect(f.y + f.h).toBeLessThanOrEqual(h - 5.99);
      for (const b of [...p.rooms, ...p.items, ...p.patches]) { expect(b.x).toBeGreaterThanOrEqual(f.x - 0.01); expect(b.y).toBeGreaterThanOrEqual(f.y - 0.01); expect(b.x + b.w).toBeLessThanOrEqual(f.x + f.w + 0.01); expect(b.y + b.h).toBeLessThanOrEqual(f.y + f.h + 0.01); }
    }
  });
  it('salas pela cor do uso, tapete embaixo, porta em cima da parede dela', () => {
    const p = planShapes(full, 300, 220)!;
    expect(p.rooms).toHaveLength(7); expect(p.rooms.find((r) => r.id === 'recepcao')!.color).toBe('#e0a53b');
    expect(p.items.findIndex((i) => i.kind !== 'rug')).toBe(p.items.filter((i) => i.kind === 'rug').length);
    expect(p.gaps.filter((g) => g.lift)).toHaveLength(1);
    const lift = p.gaps.find((g) => g.lift)!; expect(lift.x1).toBeCloseTo(p.floor.x); expect(Math.abs(lift.y1 - lift.y2)).toBeCloseTo((1.8 / HALF) * p.k);
  });
  it('sem espaço para desenhar devolve nulo', () => { for (const [w, h] of [[0, 0], [10, 200], [Number.NaN, 50], [-5, 40]]) expect(planShapes(full, w, h)).toBeNull(); });
});
