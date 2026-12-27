import { describe, expect, it } from 'vitest';
import type { RoomInfo } from '../../app/contracts.ts';
import { isWing, planOf, roomId, Wing, withAnnex, type Plan, type Slot } from './annex.ts';
import { entriesOf, isolatedRooms, mainRegions, seatsOf, WalkMap } from './crew.ts';
import { STARTERS, STYLES, untouched } from './presets.ts';
import { canHang, canPlace, HALF, wallFrame, type OfficeScene } from './scene.ts';

const build = (id: string): OfficeScene => STARTERS.find((s) => s.id === id)!.build(STYLES[0]);
const room = (project: string): Slot => ({ project, name: project, room: true }), grass = (): Slot => ({ project: '', name: '', room: false });
const at = (d: OfficeScene, id: string): number[] => { const i = d.wallItems.find((k) => k.id === id)!, f = wallFrame(d.walls.find((w) => w.id === i.wallId)!); return [f.ox + f.ux * i.at, f.oz + f.uz * i.at].map((v) => Math.round(v * 100) / 100); };
const withRooms = STARTERS.filter((s) => s.build(STYLES[1]).rooms?.length).map((s) => s.id);

describe('ala automática: onde cabe', () => {
  it('todo modelo com salas tem lugar para a ala; andar sem salas não', () => {
    for (const s of STARTERS) expect(!!planOf(s.build(STYLES[1])), s.id).toBe(withRooms.includes(s.id));
    expect(withRooms).toContain('salas');
  });
  it('parede com elevador continua sendo a rua', () => {
    const doc = build('salas'), plan = planOf(doc)!;
    const blocked: OfficeScene = { ...doc, wallItems: [...doc.wallItems, { id: 'x', catalogId: 'elevator_door', wallId: plan.side, side: 1, at: 2, y: 0 }] };
    expect(planOf(blocked)?.side).not.toBe(plan.side);
  });
});

describe('ala automática: desenho', () => {
  for (const id of withRooms) for (const mix of ['salas', 'jardins', 'misto'] as const) it(`${id}, ${mix}: tudo cabe, ninguém fica preso e o original não muda`, () => {
    const doc = build(id), was = JSON.stringify(doc), plan = planOf(doc)!, before = isolatedRooms(doc).size;
    const made = withAnnex(doc, plan, Array.from({ length: plan.slots }, (_, i) => (mix === 'salas' || (mix === 'misto' && i % 2 === 0) ? room(`p${i}`) : grass())));
    expect(JSON.stringify(doc)).toBe(was);
    for (const i of made.items) if (i.id.startsWith('ala-')) expect(canPlace({ ...made, items: made.items.filter((k) => k.id !== i.id) }, i), i.id).toBe(true);
    for (const i of made.wallItems) if (i.id.startsWith('ala-')) expect(canHang(made, i), i.id).toBe(true);
    expect(isolatedRooms(made).size).toBe(before);
    // Toda cadeira e banco da ala tem caminho até a entrada do andar.
    const map = new WalkMap(made), good = mainRegions(made, map), seats = seatsOf(made).filter((s) => s.id.startsWith('ala-'));
    expect(seats.length).toBeGreaterThan(0);
    for (const s of seats) expect(map.path(entriesOf(made, map)[0], s), s.id).not.toBeNull(); expect(good.size).toBeGreaterThan(0);
    // O que já estava pendurado não sai do lugar no mundo.
    for (const i of doc.wallItems) if (made.wallItems.some((k) => k.id === i.id) || !i.catalogId.startsWith('window_')) expect(at(made, i.id), i.id).toEqual(at(doc, i.id));
    expect(new Set([...made.items, ...made.wallItems, ...made.walls, ...made.patches].map((k) => k.id)).size).toBe(made.items.length + made.wallItems.length + made.walls.length + made.patches.length);
  });
  it('jardim não é sala: não tem placa nem luz apagada', () => {
    const doc = build('salas'), plan = planOf(doc)!, made = withAnnex(doc, plan, Array.from({ length: plan.slots }, grass));
    expect(made.rooms!.length).toBe(doc.rooms!.length); expect(made.items.some((i) => i.catalogId === 'garden_tree')).toBe(true);
    expect(made.size.w * made.size.d).toBeGreaterThan(doc.size.w * doc.size.d); expect(HALF).toBe(0.5);
  });
});

describe('andar sem mudança da pessoa', () => {
  it('os modelos com outros identificadores contam como novos', () => { for (const s of STARTERS) expect(untouched({ ...s.build(STYLES[1]), id: 'outro', name: 'Meu', time: 'night' as OfficeScene['time'] }), s.id).toBe(true); });
  it('qualquer mudança conta como edição', () => {
    const d = build('salas'), i = d.items[0], r = d.rooms![0];
    expect(untouched({ ...d, items: d.items.slice(1) })).toBe(false);
    expect(untouched({ ...d, items: [{ ...i, x: i.x + 1 }, ...d.items.slice(1)] })).toBe(false);
    expect(untouched({ ...d, rooms: [{ ...r, name: 'Minha' }, ...d.rooms!.slice(1)] })).toBe(false);
    expect(untouched({ ...d, floor: { ...d.floor, color: '#123456' } })).toBe(false);
  });
});

describe('quem usa cada vaga', () => {
  const R = (id: string, role: string): RoomInfo => ({ id, name: id, role }) as unknown as RoomInfo, rooms = [R('rec', 'reception'), R('ger', 'general'), R('pa', 'project')], cap: Plan['slots'] = 3;
  const w = (id: string, projectId: string, roomIdIn = 'ger', status = 'coding') => ({ id, projectId, projectName: projectId.toUpperCase(), roomId: roomIdIn, status });
  it('sem projeto de sobra não há ala nenhuma', () => { const g = new Wing(); expect(g.next([w('1', 'a', 'pa')], rooms, () => cap)).toBe(false); expect(g.used).toBe(false); });
  it('projeto novo ganha sala, sai e vira jardim, e volta para a mesma vaga', () => {
    const g = new Wing(), x = w('1', 'x'), y = w('2', 'y');
    expect(g.next([x, y], rooms, () => cap)).toBe(true);
    expect([g.roomOf(x, rooms), g.roomOf(y, rooms)]).toEqual([roomId(0), roomId(1)]); expect(isWing(roomId(1))).toBe(true);
    expect(g.next([y], rooms, () => cap)).toBe(false); expect(g.closing).toEqual([0]);
    g.clear(0); expect(g.slots[0].room).toBe(false);
    g.next([y, w('3', 'z')], rooms, () => cap); expect(g.slots.map((s) => s.project)).toEqual(['x', 'y', 'z']);
    g.next([y, x], rooms, () => cap); expect(g.roomOf(x, rooms)).toBe(roomId(0));
  });
  it('quem descansa ou espera não abre sala, mas segura a que já existe', () => {
    const g = new Wing();
    expect(g.next([w('1', 'x', 'rec', 'waiting_user'), w('2', 'y', 'ger', 'idle')], rooms, () => cap)).toBe(false);
    g.next([w('1', 'x')], rooms, () => cap); g.next([w('1', 'x', 'rec', 'waiting_user')], rooms, () => cap);
    expect(g.closing).toEqual([]); expect(g.roomOf(w('1', 'x', 'rec', 'waiting_user'), rooms)).toBe('rec');
  });
  it('sem vaga continua na sala geral, e projeto que ganhou sala de verdade fecha a da ala', () => {
    const g = new Wing(), all = ['a', 'b', 'c', 'd'].map((p) => w(p, p));
    g.next(all, rooms, () => cap); expect(g.roomOf(all[3], rooms)).toBe('ger');
    g.next([w('a', 'a', 'pa')], rooms, () => cap); expect(g.closing).toEqual([0, 1, 2]);
  });
  it('quem a pessoa fixou fica na sala escolhida, e a ala nem abre nem fecha por causa dele', () => {
    const g = new Wing(), pin = { ...w('1', 'x'), fixed: true }, free = w('2', 'x');
    expect(g.next([pin], rooms, () => cap)).toBe(false); expect(g.used).toBe(false); expect(g.roomOf(pin, rooms)).toBe('ger');
    // O colega de projeto que ninguém fixou ganha a sala; o fixado continua onde estava e conta lá.
    const list = [pin, free]; expect(g.next(list, rooms, () => cap)).toBe(true);
    expect([g.roomOf(pin, rooms), g.roomOf(free, rooms)]).toEqual(['ger', roomId(0)]);
    expect(g.tags([{ roomId: 'ger', count: 2, waiting: false }], list, rooms)).toEqual([{ roomId: 'ger', count: 1, waiting: false }, { roomId: roomId(0), project: 'X', count: 1, waiting: false }]);
    // Fixado na sala de outro projeto não tira a sala dos colegas; sem os colegas, a sala dele fecha.
    const away = { ...w('1', 'x', 'pa'), fixed: true }; g.next([away, free], rooms, () => cap); expect(g.closing).toEqual([]); expect(g.roomOf(away, rooms)).toBe('pa');
    g.next([away], rooms, () => cap); expect(g.closing).toEqual([0]);
    // Soltou: volta a valer a regra de todos.
    g.next([free, w('1', 'x')], rooms, () => cap); expect(g.closing).toEqual([]); expect(g.roomOf(w('1', 'x'), rooms)).toBe(roomId(0));
  });
  it('as placas contam certo e a memória guarda só o projeto de cada vaga', () => {
    const g = new Wing(), list = [w('1', 'x'), w('2', 'x'), w('3', 'q', 'pa')]; g.next(list, rooms, () => cap);
    expect(g.tags([{ roomId: 'ger', count: 2, waiting: false }, { roomId: 'pa', count: 1, waiting: false }], list, rooms)).toEqual([{ roomId: 'ger', count: 0, waiting: false }, { roomId: 'pa', count: 1, waiting: false }, { roomId: roomId(0), project: 'X', count: 2, waiting: false }]);
    const back = Wing.read(JSON.parse(JSON.stringify(g.save())), cap); expect(back.slots.map((s) => [s.project, s.room])).toEqual([['x', false], ['', false], ['', false]]);
    expect(Wing.read('lixo', cap).used).toBe(false); expect(Wing.read([null, 3], cap).slots.length).toBe(cap);
  });
});
