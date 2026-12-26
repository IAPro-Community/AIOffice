import { describe, expect, it } from 'vitest';
import { contrast, inkOn, neonGain, signBase, wallBehind } from './ink.ts';
import { STARTERS, STYLES } from './presets.ts';
import { signTint, type OfficeScene, type SignFinish, type WallItem } from './scene.ts';

const FINISHES: readonly SignFinish[] = ['neon', 'relevo', 'placa', 'adesivo'];
const metal = '#4a4f5a';
const sign = (wallId: string, y = 1.9): WallItem => ({ id: 's', catalogId: 'sign', wallId, side: 1, at: 3, y, sign: { finish: 'neon', width: 2, text: 'GREENHUB' } });

describe('contraste das placas', () => {
  it('escolhe a tinta que mais se lê no destaque de cada estilo', () => {
    for (const s of STYLES) expect(contrast(inkOn(s.palette.accent), s.palette.accent), s.id).toBeGreaterThanOrEqual(4.5);
    expect(inkOn('#ef5f55')).toBe('#14171f');
  });

  it('todo estilo tem letreiro legível em qualquer parede e acabamento', () => {
    for (const style of STYLES) for (const paint of Object.values(style.walls)) for (const finish of FINISHES) {
      const ink = signTint(style), behind = [paint.color, paint.color2], base = signBase(ink, finish, behind, style.palette.metal);
      for (const c of base ? [base] : behind) expect(contrast(ink, c, finish === 'neon' ? neonGain(ink) : 1), `${style.id} ${finish} ${c}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('só põe base quando a parede não serve', () => {
    expect(signBase('#ffd45c', 'neon', ['#14171f'], metal)).toBeNull();
    expect(signBase('#ffd45c', 'neon', ['#f6ecd6'], metal)).toBe('#1d212b');
    expect(signBase('#2f241d', 'relevo', ['#2b3150'], metal)).toBe('#f4efe2');
    // Vidro não tem cor própria e logo com as próprias cores fica como veio; a placa sempre tem base.
    expect(signBase('#ffd45c', 'neon', [], metal)).toBeNull();
    expect(signBase(undefined, 'adesivo', ['#ffffff'], metal)).toBeNull();
    expect(signBase(undefined, 'placa', ['#ffffff'], metal)).toBe(metal);
  });

  it('o neon não passa do ponto em que o brilho apaga a letra', () => {
    expect(neonGain('#ffffff')).toBeCloseTo(1);
    expect(neonGain('#ffd45c')).toBeLessThan(neonGain('#3f7466'));
    expect(neonGain('#000000')).toBe(2.4);
  });

  it('lê a cor da parede na altura da peça', () => {
    const doc = STARTERS[0]!.build(STYLES[0]!), id = doc.walls[0]!.id;
    const on = (finish: 'lisa' | 'faixa' | 'listras' | 'tijolo', y = 1.9, kind: 'solid' | 'glass' = 'solid'): string[] => {
      const d: OfficeScene = { ...doc, walls: doc.walls.map((w) => (w.id === id ? { ...w, kind, paint: { ...w.paint, finish, color: '#111111', color2: '#eeeeee' } } : w)) };
      return wallBehind(d, sign(id, y));
    };
    expect(on('lisa')).toEqual(['#111111']);
    expect(on('listras')).toEqual(['#111111', '#eeeeee']);
    expect(on('tijolo')).toEqual(['#111111', '#eeeeee']);
    expect(on('faixa')).toEqual(['#111111']);
    expect(on('faixa', 1.1)).toEqual(['#111111', '#eeeeee']);
    expect(on('faixa', 0.6)).toEqual(['#eeeeee']);
    expect(on('lisa', 1.9, 'glass')).toEqual([]);
  });
});
