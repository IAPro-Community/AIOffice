import { describe, expect, it } from 'vitest';
import { elapsed, HABITS, hourOf, readHabits, timeAt, waitOf, waitShown } from './habits.ts';

describe('jeito da cena', () => {
  it('sem nada gravado, ou com lixo, vale o padrão da 2.4.7', () => {
    for (const raw of [null, 'x', 3, [], { clock: 'sim', bubbles: 'todos', liveliness: 1, names: 0 }]) expect(readHabits(raw)).toEqual(HABITS);
    expect(HABITS).toMatchObject({ clock: true, names: true, bubbles: 'important', liveliness: 'normal', season: 'auto', holidays: true, sound: false });
  });
  it('campo bom fica, campo ruim volta sozinho ao padrão', () => {
    expect(readHabits({ clock: false, names: false, dim: false, bubbles: 'none', liveliness: 'calm', season: 'easter', holidays: false, sound: true, sounds: { volume: 0.2 }, outro: 1 })).toEqual({ ...HABITS, season: 'easter', holidays: false, sound: true, sounds: { ...HABITS.sounds, volume: 0.2 }, clock: false, names: false, dim: false, bubbles: 'none', liveliness: 'calm' });
    expect(readHabits({ bubbles: 'all', liveliness: 'turbo' })).toEqual({ ...HABITS, bubbles: 'all' });
  });
});

describe('relógio', () => {
  it('troca a luz nas mesmas horas da 2.4.7', () => {
    expect([0, 4.99, 5, 6.99, 7, 16.99, 17, 18.99, 19, 23.9].map(timeAt)).toEqual(['night', 'night', 'dusk', 'dusk', 'day', 'day', 'dusk', 'dusk', 'night', 'night']);
  });
  it('aceita a hora do endereço e ignora hora que não existe', () => {
    const now = new Date(2026, 0, 1, 9, 30);
    expect(hourOf(now)).toBe(9.5);
    expect(hourOf(now, '?hora=21:30')).toBe(21.5);
    expect(hourOf(now, '?hora=6')).toBe(6);
    for (const bad of ['?hora=25', '?hora=12:75', '?hora=noite', '?hora=']) expect(hourOf(now, bad)).toBe(9.5);
  });
});

describe('espera de comando', () => {
  const min = 60_000;
  it('passa por pipoca, impaciência, teia e cochilo', () => {
    expect([0, 9_999, 10_000, 3 * min - 1, 3 * min, 10 * min - 1, 10 * min, 25 * min - 1, 25 * min].map(waitOf)).toEqual([null, null, 'popcorn', 'popcorn', 'restless', 'restless', 'cobweb', 'cobweb', 'nap']);
  });
  it('escreve o tempo como na 2.4.7', () => {
    expect([-5, 45_000, 3 * min + 20_000, 65 * min, 600 * min].map(elapsed)).toEqual(['0 s', '45 s', '3 min', '1 h 05', '10 h 00']);
  });
  it('o balão aparece ao começar e volta a cada meio minuto', () => {
    expect([9_000, 10_000, 15_999, 16_000, 39_999, 40_000, 43_999, 44_000].map(waitShown)).toEqual([false, true, true, false, false, true, true, false]);
  });
});
