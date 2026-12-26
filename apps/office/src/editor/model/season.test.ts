import { describe, expect, it } from 'vitest';
import { costumeOf, freeRuns, goodSlots, holidayOf, momentOf, propOf, readChoice, readSlots, seasonAt, SEASONS, SLOTS } from './season.ts';

const at = (month: number, day: number, hour = 12, minute = 0, year = 2026): Date => new Date(year, month - 1, day, hour, minute);

describe('cenário de época', () => {
  it('segue as datas da 2.4.7, na hora local', () => {
    const cases: [Date, string | null][] = [
      [at(9, 30, 23), null], [at(10, 1, 0), 'halloween'], [at(10, 31, 23), 'halloween'], [at(11, 1, 0), 'christmas'], [at(12, 26, 23, 59), 'christmas'], [at(12, 27, 0), 'new-year'], [at(1, 2, 23), 'new-year'], [at(1, 3, 0), null],
      [at(6, 14), null], [at(6, 15), 'festa-junina'], [at(6, 30), 'festa-junina'], [at(7, 1), null], [at(6, 12), 'valentine'], [at(2, 14, 12, 0, 2027), 'valentine'], [at(9, 7), 'independence'], [at(9, 8), null],
    ];
    for (const [d, s] of cases) expect([d.toString(), holidayOf(d)]).toEqual([d.toString(), s]);
  });
  it('acha carnaval e Páscoa, que mudam todo ano', () => {
    // Páscoa: 5 de abril de 2026, 28 de março de 2027, 16 de abril de 2028.
    expect([at(4, 2), at(4, 3), at(4, 5), at(4, 6), at(3, 28, 12, 0, 2027), at(4, 16, 12, 0, 2028)].map(holidayOf)).toEqual([null, 'easter', 'easter', null, 'easter', 'easter']);
    // Terça de carnaval: 17 de fevereiro de 2026. O sábado de carnaval ganha do 14 de fevereiro.
    expect([at(2, 13), at(2, 14), at(2, 17), at(2, 18)].map(holidayOf)).toEqual([null, 'carnival', 'carnival', null]);
  });
  it('sem data comemorativa, vale o horário; antes da primeira faixa ainda é a noite de ontem', () => {
    expect([[5, 59], [6, 0], [9, 59], [10, 0], [16, 59], [17, 0], [20, 0], [23, 59]].map(([h, m]) => seasonAt(at(7, 15, h, m), 'auto'))).toEqual(['aurora', 'garden', 'garden', 'none', 'none', 'sunset', 'aurora', 'aurora']);
    expect(seasonAt(at(12, 24, 11), 'auto', false)).toBe('none');
  });
  it('cenário fixo vale o ano todo', () => {
    for (const s of SEASONS) for (const d of [at(12, 24), at(10, 31), at(7, 15, 6)]) expect(seasonAt(d, s)).toBe(s);
  });
  it('horário fora de ordem, repetido ou inventado volta ao padrão', () => {
    const mine = SLOTS.map((s, i) => (i === 1 ? { start: '09:15', season: 'carnival' } : { ...s }));
    expect(readSlots(mine)).toEqual(mine);
    for (const bad of [null, [], SLOTS.slice(0, 3), SLOTS.map((s) => ({ ...s, start: '10:00' })), SLOTS.map((s, i) => (i ? s : { ...s, start: '24:00' })), SLOTS.map((s) => ({ ...s, season: 'verao' })), [null, null, null, null]]) { expect(goodSlots(bad)).toBe(false); expect(readSlots(bad)).toEqual(SLOTS); }
    expect([readChoice('easter'), readChoice('auto'), readChoice('verao'), readChoice(3)]).toEqual(['easter', 'auto', 'auto', 'auto']);
  });
  it('o endereço finge outro dia e outra hora, e data que não existe é ignorada', () => {
    const now = at(7, 15, 9, 30);
    expect(momentOf(now)).toEqual(now);
    expect(momentOf(now, '?data=2026-12-24&hora=20:15')).toEqual(at(12, 24, 20, 15));
    for (const bad of ['?data=2026-02-30', '?data=2026-13-01', '?data=natal', '?hora=25']) expect(momentOf(now, bad)).toEqual(now);
  });
});

describe('o que o cenário muda', () => {
  it('fantasia só no Natal e no Halloween', () => {
    expect(SEASONS.filter((s) => costumeOf(s, 1))).toEqual(['christmas', 'halloween']);
    expect([0, 1, 2, 3].map((n) => costumeOf('halloween', n))).toEqual(['witch', 'pumpkin', 'vampire', 'witch']);
  });
  it('original e pôr do sol deixam as plantas como estão', () => {
    expect(SEASONS.filter((s) => !propOf(s, 'plant_tall') && !propOf(s, 'plant_small'))).toEqual(['none', 'sunset']);
    expect([propOf('christmas', 'plant_tall'), propOf('christmas', 'plant_small'), propOf('halloween', 'plant_tall', 0), propOf('halloween', 'plant_tall', 1)]).toEqual(['tree', 'gift', 'ghost', 'pumpkin']);
  });
  it('o enfeite pula porta, placa e elevador, e não sobra toco', () => {
    expect(freeRuns([[0, 10]], [[2, 3], [9.7, 11]])).toEqual([[0, 2], [3, 9.7]]);
    expect(freeRuns([[0, 1], [2, 6]], [[0.4, 2.5]])).toEqual([[2.5, 6]]);
    expect(freeRuns([[0, 4]], [[-1, 5]])).toEqual([]);
  });
});
