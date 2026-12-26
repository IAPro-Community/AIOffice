import { describe, expect, it } from 'vitest';
import { STARTERS, STYLES } from './presets.ts';
import { lighter, Pulse } from './pulse.ts';
import { readOffice } from './scene.ts';

const run = (p: Pulse, dt: number, seconds: number): boolean => { let hit = false; for (let t = 0; t < seconds; t += dt) hit = p.beat(dt) || hit; return hit; };

describe('ritmo do desenho', () => {
  it('avisa só quando a lentidão continua', () => {
    expect(run(new Pulse(), 1 / 60, 20)).toBe(false);
    expect(run(new Pulse(), 1 / 30, 20)).toBe(false);
    expect(run(new Pulse(), 1 / 15, 4)).toBe(false);
    expect(run(new Pulse(), 1 / 15, 7)).toBe(true);
  });
  it('engasgo de abertura e aba escondida não contam', () => {
    const p = new Pulse();
    expect(run(p, 1 / 10, 3.2)).toBe(false); expect(run(p, 1 / 60, 4)).toBe(false); expect(run(p, 1 / 10, 3.2)).toBe(false);
    expect(p.beat(40)).toBe(false);
  });
  it('desce um degrau por vez', () => { expect(lighter('full')).toBe('light'); expect(lighter('light')).toBe('min'); expect(lighter('min')).toBeNull(); });
});

describe('textura pronta no documento', () => {
  const doc = STARTERS[0].build(STYLES[0]);
  it('grava e volta; nome estranho é recusado', () => {
    const back = readOffice(JSON.parse(JSON.stringify({ ...doc, floor: { ...doc.floor, tile: 'piso-madeira' } })), 'x');
    expect(back?.floor.tile).toBe('piso-madeira');
    expect(readOffice({ ...doc, floor: { ...doc.floor, tile: '../segredo' } }, 'x')).toBeNull();
  });
});
