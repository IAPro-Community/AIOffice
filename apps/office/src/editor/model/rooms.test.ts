import { describe, expect, it } from 'vitest';
import { assignSeats, entriesOf, isolatedRooms, leisureSpots, seatsOf, WalkMap } from './crew.ts';
import { STARTERS, STYLES } from './presets.ts';
import { addRoom, deleteRoom, findRoomSpot, passagesOf, patchRoom, roomName, ROLES, ROOM_SIZES } from './rooms.ts';
import { addWall, canHang, HALF, parseScene, resize, roomAt, type OfficeScene, type Room, type WallItem } from './scene.ts';

const blank = STARTERS[0].build(STYLES[0]);
const big = resize(blank, 30, 24) as OfficeScene;
const full = STARTERS.find((s) => s.id === 'salas')!.build(STYLES[0]);
const room = (over: Partial<Room> = {}): Room => ({ id: 'a', name: 'Sala', role: 'general', x: 0, z: 0, w: 6, d: 6, ...over });
const made = (r: ReturnType<typeof addRoom>) => { if (typeof r === 'string') throw new Error(r); return r; };
const door = (wallId: string, at: number, catalogId = 'door_standard'): WallItem => ({ id: `p${at}`, catalogId, wallId, side: 1, at, y: 1.1 });

describe('formato das salas', () => {
  const ok = (rooms: unknown) => parseScene({ ...big, rooms }) !== null;
  it('documento sem salas continua valendo', () => { expect(parseScene(big)).toBe(big); expect(big.rooms).toBeUndefined(); expect(ok([])).toBe(true); });
  it('aceita sala boa, com dono e cor', () => { expect(ok([room(), room({ id: 'B-2', x: 6, role: 'project', projectId: 'proj 1', color: '#aabbcc' })])).toBe(true); });
  it('recusa fora do andar, sobreposta, pequena, repetida ou com campo torto', () => {
    for (const bad of [[room({ x: 26 })], [room({ x: -1 })], [room(), room({ id: 'b', x: 5 })], [room({ w: 2 })], [room(), room({ x: 6 })], [room({ id: 'com espaço' })], [room({ id: '' })],
      [room({ name: 'x'.repeat(61) })], [room({ name: '  ' })], [room({ role: 'cozinha' as never })], [room({ x: 0.5 })], [room({ color: 'azul' })], [room({ projectId: 3 as never })], {}, 'x', [null]]) expect(ok(bad), JSON.stringify(bad)).toBe(false);
  });
  it('até 24 salas', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => room({ id: `s${i}`, x: (i % 10) * 3, z: Math.floor(i / 10) * 3, w: 3, d: 3 }));
    expect(ok(many(24))).toBe(true); expect(ok(many(25))).toBe(false);
  });
});

describe('criar e apagar sala', () => {
  it('nasce com divisórias só onde não há parede externa, e com porta', () => {
    const { scene, room: r } = made(addRoom(big, { x: 0, z: 0, w: 10, d: 8 }, { role: 'project' }, 'glass'));
    expect(scene.walls.filter((w) => !w.shell)).toHaveLength(2);
    expect(scene.wallItems.length).toBe(big.wallItems.length + 1);
    expect(canHang(scene, scene.wallItems.at(-1)!)).toBe(true);
    expect(isolatedRooms(scene).size).toBe(0);
    expect(passagesOf(scene, r)).toHaveLength(1);
    expect(parseScene(scene)).toBe(scene);
  });
  it('no meio do andar ganha quatro paredes; vizinha não repete a parede em comum', () => {
    const one = made(addRoom(big, { x: 8, z: 8, w: 6, d: 6 }, { role: 'general' }, 'solid')).scene;
    expect(one.walls.filter((w) => !w.shell)).toHaveLength(4);
    const two = made(addRoom(one, { x: 14, z: 8, w: 6, d: 6 }, { role: 'general' }, 'solid')).scene;
    expect(two.walls.filter((w) => !w.shell)).toHaveLength(7);
    expect(isolatedRooms(two).size).toBe(0);
  });
  it('a porta prefere o corredor', () => {
    const hall = made(addRoom(big, { x: 0, z: 10, w: 30, d: 4 }, { role: 'corridor' }, 'none')).scene;
    const { scene, room: r } = made(addRoom(hall, { x: 10, z: 2, w: 8, d: 8 }, { role: 'project' }, 'solid'));
    expect(passagesOf(scene, r)[0].other?.role).toBe('corridor');
  });
  it('avisa por que não dá', () => {
    expect(addRoom(big, { x: 28, z: 0, w: 6, d: 6 }, { role: 'cafe' }, 'solid')).toBe('fora');
    expect(addRoom(big, { x: 0, z: 0, w: 2, d: 6 }, { role: 'cafe' }, 'solid')).toBe('pequena');
    expect(addRoom({ ...big, rooms: [room()] }, { x: 5, z: 0, w: 6, d: 6 }, { role: 'cafe' }, 'solid')).toBe('sobrepoe');
    expect(addRoom({ ...big, items: [{ id: 'm', catalogId: 'desk_standard', x: 4, z: 1, rot: 0 }] }, { x: 0, z: 0, w: 6, d: 6 }, { role: 'cafe' }, 'solid')).toBe('movel');
  });
  it('apagar devolve o andar como era; a parede da vizinha fica', () => {
    const one = made(addRoom(big, { x: 0, z: 0, w: 6, d: 6 }, { role: 'cafe' }, 'solid')), back = deleteRoom(one.scene, one.room.id, true);
    expect(back).toEqual(big);
    const two = made(addRoom(one.scene, { x: 6, z: 0, w: 6, d: 6 }, { role: 'cafe' }, 'solid')), left = deleteRoom(two.scene, two.room.id, true);
    expect(left.walls.filter((w) => !w.shell)).toHaveLength(2);
    expect(deleteRoom(one.scene, one.room.id, false).walls).toHaveLength(one.scene.walls.length);
  });
  it('dono só em sala de projeto', () => {
    const s = patchRoom({ ...big, rooms: [room({ role: 'project' })] }, 'a', { projectId: 'p1' });
    expect(s.rooms![0].projectId).toBe('p1');
    expect('projectId' in patchRoom(s, 'a', { role: 'cafe' }).rooms![0]).toBe(false);
  });
  it('nomes não repetem', () => { expect(roomName({ ...big, rooms: [room({ name: 'Copa' })] }, 'cafe')).toBe('Copa 2'); expect(ROLES).toHaveLength(7); });
  it('tamanhos prontos cabem, um depois do outro, e ninguém fica trancado', () => {
    let s = big;
    for (const size of [ROOM_SIZES[2], ROOM_SIZES[1], ROOM_SIZES[0], ROOM_SIZES[0]]) {
      const r = findRoomSpot(s, size.w, size.d, { x: 15, z: 12 }, 'solid');
      expect(r, size.id).not.toBeNull();
      s = made(addRoom(s, r!, { role: 'general' }, 'solid')).scene;
      expect(isolatedRooms(s).size, size.id).toBe(0);
    }
    expect(findRoomSpot(blank, 48, 48, { x: 0, z: 0 }, 'solid')).toBeNull();
  });
});

describe('sala sem passagem', () => {
  it('fechada é avisada; qualquer passagem resolve', () => {
    const s = made(addRoom(big, { x: 0, z: 0, w: 8, d: 8 }, { role: 'cafe' }, 'solid')), shut = { ...s.scene, wallItems: big.wallItems };
    expect(isolatedRooms(shut)).toEqual(new Set([s.room.id]));
    const wall = shut.walls.find((w) => !w.shell)!;
    for (const id of ['door_standard', 'door_double_glass', 'arch_opening']) expect(isolatedRooms({ ...shut, wallItems: [...big.wallItems, door(wall.id, 2, id)] }).size, id).toBe(0);
  });
});

describe('mudar o tamanho do andar', () => {
  it('sala e divisória encostadas acompanham, e a porta não sai do lugar', () => {
    const s = made(addRoom(big, { x: 20, z: 0, w: 10, d: 24 }, { role: 'cafe' }, 'solid')).scene, t = made(addRoom(s, { x: 0, z: 16, w: 20, d: 8 }, { role: 'cafe' }, 'solid')).scene;
    const wider = resize(t, 34, 26) as OfficeScene;
    expect(typeof wider).toBe('object');
    expect(wider.rooms!.map((r) => [r.x + r.w, r.z + r.d])).toEqual([[34, 26], [20, 26]]);
    expect(parseScene(wider)).toBe(wider); expect(isolatedRooms(wider).size).toBe(0);
    expect(resize(t, 22, 24)).toBe('sala');
  });
  it('divisória que começa na borda móvel leva a porta junto sem deslocar', () => {
    const w = addWall(big, [30, 10], [10, 10], 'solid')!, id = w.walls.at(-1)!.id, s = { ...w, wallItems: [...w.wallItems, door(id, 3)] }, t = resize(s, 34, 24) as OfficeScene;
    expect(t.walls.at(-1)!.a).toEqual([34, 10]);
    expect(34 * HALF - t.wallItems.at(-1)!.at).toBeCloseTo(30 * HALF - 3);
  });
});

describe('agentes por sala', () => {
  it('cada um só senta na própria sala', () => {
    const seats = seatsOf(full), where: Record<string, string | undefined> = { a: 'projeto-a', b: 'projeto-b', c: undefined };
    const got = assignSeats(['c', 'a', 'b'], seats, new Map(), (id) => where[id]);
    expect(got.get('a')!.room).toBe('projeto-a'); expect(got.get('b')!.room).toBe('projeto-b'); expect(got.has('c')).toBe(true);
    const many = Array.from({ length: 9 }, (_, i) => `x${i}`), fit = assignSeats(many, seats, new Map(), () => 'projeto-a');
    expect(fit.size).toBe(5); expect([...fit.values()].every((s) => s.room === 'projeto-a')).toBe(true);
  });
  it('quem troca de sala perde o assento antigo', () => {
    const seats = seatsOf(full), old = seats.find((s) => s.room === 'projeto-a')!;
    expect(assignSeats(['a'], seats, new Map([['a', old.id]]), () => 'projeto-b').get('a')!.room).toBe('projeto-b');
  });
  it('andar completo: elevador primeiro, e toda sala se alcança a pé pelas portas', () => {
    const map = new WalkMap(full), entries = entriesOf(full, map);
    expect(entries.map((e) => e.lift)).toEqual([true, false]);
    expect(isolatedRooms(full, map).size).toBe(0);
    for (const r of full.rooms!) {
      const cells = map.inside(r);
      expect(cells.length, r.id).toBeGreaterThan(6);
      const path = map.path(entries[0], map.at(cells[cells.length >> 1]))!;
      expect(path, r.id).not.toBeNull();
      // Só troca de sala em uma passagem.
      for (let i = 1; i < path.length; i++) {
        const p = path[i - 1], q = path[i], ra = roomAt(full, p[0], p[1]), rb = roomAt(full, q[0], q[1]);
        if (ra?.id !== rb?.id) expect(passagesOf(full, ra!).some((d) => Math.hypot(d.x - q[0], d.z - q[1]) <= 1.6), `${ra?.id} para ${rb?.id}`).toBe(true);
      }
    }
  });
  it('sofás, bancos e jogos têm lugar alcançável dentro da própria sala', () => {
    const spots = leisureSpots(full, new WalkMap(full));
    expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
    for (const s of spots) expect(roomAt(full, s.x, s.z)?.id, s.id).toBe(s.room);
    const by = (room: string, kind: string) => spots.filter((s) => s.room === room && s.kind === kind).length;
    expect(by('recepcao', 'rest')).toBe(6); expect(by('lounge', 'rest')).toBe(4); expect(by('lounge', 'play')).toBe(3); expect(by('copa', 'rest')).toBe(4);
  });
});
