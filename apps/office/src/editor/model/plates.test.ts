// Placas de parede: o que a pessoa escreve tem de ficar, venha projeto, cópia ou releitura.
import { describe, expect, it } from 'vitest';
import { roomTitle } from '../../app/contracts.ts';
import { CATALOG } from './catalog.ts';
import { STARTERS, STYLES } from './presets.ts';
import { patchRoom } from './rooms.ts';
import { canHang, readOffice, signWithText, type OfficeScene, type Room, type WallItem } from './scene.ts';
import { wrapWords } from '../view/signs.ts';
import { autoRows, plateRoom, plateText, signRows } from './wayfind.ts';

const full = STARTERS.find((s) => s.id === 'salas')!.build(STYLES[0]);
const room = (name: string, over: Partial<Room> = {}): Room => ({ id: 'a', name, role: 'project', x: 0, z: 0, w: 6, d: 6, ...over });
const plate = full.wallItems.find((i) => i.catalogId === 'room_nameplate')!;
const withItem = (it: WallItem): OfficeScene => ({ ...full, wallItems: full.wallItems.map((i) => (i.id === it.id ? it : i)) });

describe('nome nas placas', () => {
  it('projeto só escreve por cima de nome automático', () => {
    for (const n of ['Projeto A', 'Sala de projeto', 'Sala de projeto 12', 'Copa']) expect(roomTitle(room(n), 'loja'), n).toBe('loja');
    for (const n of ['Time da Nina', 'Projeto Alfa', 'Copa do time', 'Sala de projetos']) expect(roomTitle(room(n), 'loja'), n).toBe(n);
    expect(roomTitle(room('Projeto A', { named: true }), 'loja')).toBe('Projeto A'); expect(roomTitle(room('Projeto A'))).toBe('Projeto A');
  });
  it('o que foi escrito na placa vence a sala e o projeto; vazio volta ao automático', () => {
    const r = plateRoom(full, plate)!;
    expect(r.role).not.toBe('corridor');
    expect(plateText(plate, r, 'loja')).toBe('loja'); expect(plateText({ ...plate, text: 'Diretoria' }, r, 'loja')).toBe('Diretoria');
    expect(plateText({ ...plate, text: '  ' }, r)).toBe(r.name); expect(plateText({ ...plate, text: 'Banheiro' })).toBe('Banheiro'); expect(plateText(plate)).toBe('Sala');
  });
  it('nome de sala escolhido sobrevive à troca de uso até voltar ao automático', () => {
    const id = full.rooms![0].id, own = patchRoom(full, id, { name: 'Copa', named: true });
    expect(patchRoom(own, id, { color: '#112233' }).rooms![0].named).toBe(true);
    expect('named' in patchRoom(own, id, { name: 'Sala de projeto', named: undefined }).rooms![0]).toBe(false);
  });
  it('grava e lê de volta; recusa campo torto', () => {
    const read = (over: object): OfficeScene | null => readOffice(JSON.parse(JSON.stringify(withItem({ ...plate, ...over }))), 'x');
    expect(read({ text: 'Diretoria' })!.wallItems.find((i) => i.id === plate.id)!.text).toBe('Diretoria');
    expect(read({ rows: [{ text: 'Banheiro', way: 'left' }, {}, { way: 'off' }] })).not.toBeNull();
    for (const bad of [{ text: 3 }, { text: 'x'.repeat(61) }, { rows: 'x' }, { rows: [null] }, { rows: [{ way: 'cima' }] }, { rows: [{}, {}, {}, {}] }]) expect(read(bad), JSON.stringify(bad)).toBeNull();
    expect(readOffice(JSON.parse(JSON.stringify(patchRoom(full, full.rooms![0].id, { name: 'Nina', named: true }))), 'x')!.rooms![0]).toMatchObject({ name: 'Nina', named: true });
  });
});

describe('placa de corredor escrita à mão', () => {
  const it0: WallItem = { id: 'c', catalogId: 'corridor_sign', wallId: 'n', side: 1, at: 2, y: CATALOG.corridor_sign.hang! }, auto = autoRows(full, it0);
  it('troca só a linha mexida', () => {
    expect(auto.length).toBe(3); expect(signRows(full, it0)).toEqual(auto);
    const rows = signRows(full, { ...it0, rows: [{}, { text: 'Banheiro', way: 'none' }] });
    expect(rows[0]).toEqual(auto[0]); expect(rows[1]).toMatchObject({ text: 'Banheiro', way: null }); expect(rows[2]).toEqual(auto[2]);
    expect(signRows(full, { ...it0, rows: [{ way: 'off' }, { way: 'down' }] }).map((r) => r.text)).toEqual([auto[1].text, auto[2].text]);
  });
  it('escreve mesmo em andar sem salas', () => { const { rooms: _, ...none } = full; expect(signRows(none, { ...it0, rows: [{ text: 'Saída', way: 'left' }] })).toEqual([{ way: 'left', text: 'Saída', color: '#8d97a5' }]); });
});

describe('texto do letreiro', () => {
  const wide: WallItem = { id: 'l', catalogId: 'sign', wallId: 'n', side: 1, at: 5, y: 1.9, sign: { finish: 'neon', width: 5, text: 'GREENHUB BRASIL', font: 'forte' } }, doc: OfficeScene = { ...full, wallItems: [wide] };
  it('nome curto em letreiro largo encolhe em vez de sumir', () => {
    expect(canHang(doc, { ...wide, sign: { ...wide.sign!, text: 'NINA' } })).toBe(true); expect(canHang(doc, { ...wide, sign: { ...wide.sign!, text: 'NI' } })).toBe(false);
    for (const t of ['N', 'NI', 'NIN', 'NINA']) { const s = signWithText(doc, wide, t)!; expect(s.sign!.text, t).toBe(t); expect(canHang(doc, s), t).toBe(true); }
    expect(signWithText(doc, wide, 'GREENHUB')!.sign!.width).toBe(5);
  });
});

it('nome comprido quebra em linhas parelhas, sem perder palavra', () => {
  expect(wrapWords(['Diretoria', 'da', 'Nina'], 2)).toEqual(['Diretoria', 'da Nina']);
  expect(wrapWords(['Sala', 'de', 'reunião', 'do', 'time', 'comercial'], 3).join(' ')).toBe('Sala de reunião do time comercial');
  expect(wrapWords(['Copa'], 3)).toEqual(['Copa']);
});
