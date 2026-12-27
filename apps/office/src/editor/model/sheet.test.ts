import { describe, expect, it } from 'vitest';
import { mannequinSheet } from '../lab/mannequin.ts';
import { animOf, AROUND, cellOf, checkSheet, clothesOf, facingOf, FOOT_Y, handsOut, readSheet, SHEET_FORMAT, SHEET_H, SHEET_W } from './sheet.ts';

const ok = { format: SHEET_FORMAT, id: 'piloto-01', name: 'Piloto' };

describe('folha de quadros', () => {
  it('lê a descrição e recusa a que não serve', () => {
    expect(readSheet(ok, SHEET_W, SHEET_H)).toMatchObject({ id: 'piloto-01', ms: { idle: 700, walk: 150 } });
    expect(readSheet({ ...ok, ms: { walk: 90, idle: 1 } }, SHEET_W, SHEET_H)!.ms).toMatchObject({ walk: 90, idle: 700 });
    for (const bad of [null, 'x', { ...ok, format: 'outro' }, { ...ok, id: '../fora' }]) expect(readSheet(bad, SHEET_W, SHEET_H)).toBeNull();
    expect(readSheet(ok, SHEET_W * 2, SHEET_H)).toBeNull();
  });
  it('escolhe a direção pelo ângulo e espelha a esquerda', () => {
    AROUND.forEach((f, i) => { expect(facingOf((i * Math.PI) / 4)).toBe(f); expect(facingOf((i * Math.PI) / 4 - Math.PI * 2)).toBe(f); });
    expect(cellOf('W', 'walk', 0)).toEqual({ ...cellOf('E', 'walk', 0), flip: true });
    expect(cellOf('N', 'raise', 3)).toEqual({ x: 13 * 64, y: 4 * 96, flip: false });
  });
  it('perto da divisa fica na direção em que já estava', () => {
    const edge = Math.PI / 8;
    expect(facingOf(edge + 0.03, 'S')).toBe('S'); expect(facingOf(edge - 0.03, 'SE')).toBe('SE');
    expect(facingOf(edge + 0.2, 'S')).toBe('SE'); expect(facingOf(-edge - 0.2, 'S')).toBe('SW');
  });
  it('traduz a pose da cena', () => {
    expect([animOf('walk', false), animOf('type', true), animOf('read', true), animOf('raise_hand', false), animOf('drink', false)]).toEqual(['walk', 'type', 'sit', 'raise', 'idle']);
  });
  it('confere a arte: o manequim passa, pé fora do chão e quadro vazio não', () => {
    const d = mannequinSheet();
    expect(checkSheet(d, SHEET_W, SHEET_H)).toEqual([]);
    for (let x = 0; x < 64; x++) d[(FOOT_Y * SHEET_W + x) * 4 + 3] = 0;
    for (let y = 0; y < 96; y++) for (let x = 64; x < 128; x++) d[(y * SHEET_W + x) * 4 + 3] = 0;
    expect(checkSheet(d, SHEET_W, SHEET_H)).toEqual([expect.stringContaining('S idle 1: o pé'), 'S idle 2: quadro vazio.']);
    expect(checkSheet(d, 10, 10)).toHaveLength(1);
  });
  it('lê a cor da calça, do sapato, da pele e da manga no próprio desenho, para sentar e lavar as mãos como os outros', () => {
    const d = mannequinSheet(), near = (a: number[], b: number[]): boolean => a.every((v, i) => Math.abs(v - b[i]) <= b[i] * 0.27 + 1), c = clothesOf(d);
    expect(near(c.thigh, [58, 66, 98]) && near(c.shin, [58, 66, 98]) && near(c.shoe, [40, 36, 48]), JSON.stringify(c)).toBe(true);
    expect(near(c.skin, [236, 190, 156]) && near(c.sleeve, [236, 140, 60]), JSON.stringify(c)).toBe(true);
    // Na pia e no fliperama as mãos vão à frente; sentado, quem manda é o quadro de digitar.
    expect([handsOut('use', false), handsOut('use', true), handsOut('stand', false)]).toEqual([true, false, false]);
    // Folha vazia não quebra: a roupa cai numa cor comum.
    expect(clothesOf(new Uint8ClampedArray(SHEET_W * SHEET_H * 4)).shin).toEqual([58, 66, 98]);
  });
});
