import { describe, expect, it } from 'vitest';
import { assignSeats, coffeeSpots, dutyOf, seatsOf, WalkMap, type Seat } from './crew.ts';
import { STARTERS, STYLES } from './presets.ts';
import { HALF, addWall, readOffice, type FloorItem, type OfficeScene } from './scene.ts';

const base = STARTERS[3].build(STYLES[0]);
const empty = (w = 16, d = 12): OfficeScene => ({ ...base, size: { w, d }, items: [], wallItems: [], patches: [], walls: base.walls.filter((k) => k.shell).map((k) => ({ ...k, a: k.a.map((v, i) => (v ? [w, d][i] : 0)) as [number, number], b: k.b.map((v, i) => (v ? [w, d][i] : 0)) as [number, number] })) });
const item = (id: string, catalogId: string, x: number, z: number, extra: Partial<FloorItem> = {}): FloorItem => ({ id, catalogId, x, z, rot: 0, ...extra });
const seat = (id: string): Seat => ({ id, x: 0, z: 0, face: [0, 1], computer: true });

describe('o que cada estado faz', () => {
  it('trabalha, pede ajuda, circula ou some', () => {
    expect(['working', 'shell', 'waiting_user', 'idle', 'done', 'offline'].map(dutyOf)).toEqual(['work', 'work', 'help', 'roam', 'roam', null]);
  });
});

describe('assentos', () => {
  it('todo modelo pronto com mesas tem assento, computador primeiro', () => {
    for (const st of STARTERS) {
      const doc = st.build(STYLES[0]), seats = seatsOf(doc), first = seats.findIndex((s) => !s.computer);
      if (doc.items.some((i) => i.catalogId.startsWith('desk'))) expect(seats.length, st.id).toBeGreaterThan(0);
      if (first >= 0) expect(seats.slice(first).every((s) => !s.computer)).toBe(true);
      expect(new Set(seats.map((s) => s.id)).size).toBe(seats.length);
    }
  });
  it('quem já está sentado não muda quando chega mais gente', () => {
    const seats = [seat('a'), seat('b'), seat('c')], one = assignSeats(['x'], seats, new Map());
    expect(one.get('x')!.id).toBe('a');
    const two = assignSeats(['novo', 'x'], seats, new Map([['x', 'a']]));
    expect(two.get('x')!.id).toBe('a'); expect(two.get('novo')!.id).toBe('b');
  });
  it('sem mesa para todos, sobra gente em pé; cadeira apagada troca de lugar', () => {
    expect(assignSeats(['x', 'y'], [seat('a')], new Map()).has('y')).toBe(false);
    expect(assignSeats(['x'], [seat('b')], new Map([['x', 'a']])).get('x')!.id).toBe('b');
  });
  it('subagente senta ao lado de quem o chamou, de preferência com computador', () => {
    const seats = [0, 1, 2, 3].map((x) => ({ ...seat(`c${x}`), x })), r = assignSeats(['pai', 'filho'], seats, new Map([['pai', 'c3']]), () => undefined, (id) => (id === 'filho' ? 'pai' : undefined));
    expect(r.get('pai')!.id).toBe('c3'); expect(r.get('filho')!.id).toBe('c2');
    expect(assignSeats(['pai', 'filho'], [seats[0], { ...seats[2], computer: false }, seats[3]], new Map([['pai', 'c3']]), () => undefined, (id) => (id === 'filho' ? 'pai' : undefined)).get('filho')!.id).toBe('c0');
  });
  it('dois agentes nunca dividem a mesma cadeira', () => {
    const r = assignSeats(['x', 'y'], [seat('a'), seat('b')], new Map([['x', 'a'], ['y', 'a']]));
    expect(new Set([...r.values()].map((s) => s.id)).size).toBe(2);
  });
});

describe('caminho', () => {
  it('sala vazia: vai de uma ponta à outra', () => {
    const m = new WalkMap(empty()), p = m.path({ x: 0.5, z: 0.5 }, { x: 7, z: 5 })!;
    expect(p.at(-1)).toEqual([7, 5]);
  });
  it('divisória fechada separa; porta abre passagem', () => {
    const closed = addWall(empty(), [8, 0], [8, 12], 'solid')!, wall = closed.walls.find((w) => !w.shell)!;
    const a = { x: 1, z: 3 }, b = { x: 7, z: 3 };
    expect(new WalkMap(closed).path(a, b)).toBeNull();
    const open: OfficeScene = { ...closed, wallItems: [{ id: 'porta', catalogId: 'door_standard', wallId: wall.id, side: 1, at: 2, y: 1.1 }] };
    const p = new WalkMap(open).path(a, b)!;
    expect(p).not.toBeNull();
    // Cruza a linha da parede (x = 4 m) dentro do vão da porta (centro em 2 m).
    const i = p.findIndex(([x]) => x > 4);
    expect(Math.abs(p[i - 1][1] - 2)).toBeLessThanOrEqual(0.5);
  });
  it('o lugar livre mais perto não pula a divisória', () => {
    const m = new WalkMap(addWall(empty(), [8, 0], [8, 12], 'solid')!), c = m.nearest(3.9, 3)!;
    expect(m.at(c).x).toBeLessThan(4);
  });
  it('ninguém pisa em móvel', () => {
    for (const st of STARTERS) {
      const doc = st.build(STYLES[0]), m = new WalkMap(doc);
      expect(m.open.length, st.id).toBeGreaterThan(20);
      for (const c of m.open) { const p = m.at(c); expect(p.x > 0 && p.z > 0 && p.x < doc.size.w * HALF && p.z < doc.size.d * HALF).toBe(true); }
    }
    const one = new WalkMap({ ...empty(), items: [item('m', 'desk_standard', 6, 5)] });
    expect(one.open.length).toBeLessThan(new WalkMap(empty()).open.length);
  });
  it('de toda cadeira de mesa dá para chegar em outra, ou o caminho é nulo sem travar', () => {
    for (const st of STARTERS) { const doc = st.build(STYLES[0]), m = new WalkMap(doc), s = seatsOf(doc); if (s.length > 1) expect(m.path(s[0], s[1]), st.id).not.toBeNull(); }
  });
});

describe('copa', () => {
  it('cada máquina tem um lugar em pé perto e sem sobreposição', () => {
    const doc = { ...empty(), items: [item('g', 'water_cooler', 4, 0), item('f', 'mini_fridge', 10, 0)] }, spots = coffeeSpots(doc, new WalkMap(doc));
    expect(spots).toHaveLength(2);
    expect(Math.hypot(spots[0].x - spots[1].x, spots[0].z - spots[1].z)).toBeGreaterThan(0.9);
  });
});

describe('abrir o que veio da central', () => {
  const ok = { ...base, id: 'escritorio_1', name: 'Sala' };
  it('documento bom volta o mesmo objeto', () => { expect(readOffice(ok, 'novo')).toBe(ok); });
  it('identificador fora do formato e nome longo são ajustados', () => {
    expect(readOffice({ ...ok, id: 'Tem Espaço' }, 'novo')!.id).toBe('novo');
    expect(readOffice({ ...ok, name: `  ${'x'.repeat(200)}` }, 'novo')!.name).toHaveLength(80);
    expect(readOffice({ ...ok, name: '   ' }, 'novo')!.name).toBe('Meu escritório');
  });
  it('recusa lixo e textos que não são texto', () => {
    for (const bad of [null, undefined, 'x', {}, { ...ok, brandId: 3 }, { ...ok, wallItems: [{ id: 'p', catalogId: 'sign', wallId: 'n', side: 1, at: 2, y: 2, sign: { finish: 'neon', width: 2, text: { html: 1 } } }] }]) expect(readOffice(bad, 'novo')).toBeNull();
  });
});
