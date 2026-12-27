import { describe, expect, it } from 'vitest';
import { contrast, inkOn, ledCuts, ledLevel, ledRuns, ledShades, litContrast, neonGain, signBase, wallBehind } from './ink.ts';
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

describe('letreiro em parede com fita de LED', () => {
  const lit = STYLES.filter((s) => s.walls.n.led);
  const doc = (id: string): OfficeScene => STARTERS.find((s) => s.id === 'salas')!.build(STYLES.find((s) => s.id === id)!);
  const signs = (d: OfficeScene): WallItem[] => d.wallItems.filter((i) => i.sign);
  it('Cyberpunk e Fliperama: a letra se lê com a fita acesa, de dia e de noite', () => {
    expect(lit.map((s) => s.id)).toEqual(['cyber', 'arcade']);
    for (const s of lit) for (const day of [true, false]) for (const finish of ['neon', 'relevo', 'adesivo'] as const) for (const wall of [s.walls.n.color, s.walls.n.color2]) {
      const level = ledLevel([{ from: 2, to: 5, low: 1.8, high: 2.3 }], 3, 2.2);
      expect(litContrast(signTint(s), finish, wall, s.walls.n.led!, level, day), `${s.id} ${finish} ${wall} ${day}`).toBeGreaterThanOrEqual(3);
    }
    // Abrir espaço vale a pena: à noite o contraste cresce bem.
    for (const s of lit) { const at = (level: number): number => litContrast(signTint(s), 'neon', s.walls.n.color, s.walls.n.led!, level); expect(at(0.06) / at(1), s.id).toBeGreaterThan(1.5); }
  });
  it('o brilho some atrás e abaixo da letra e volta aos poucos em volta', () => {
    const k = [{ from: 2, to: 5, low: 1.8, high: 2.3 }], at = (u: number, y: number): number => ledLevel(k, u, y);
    expect(at(3, 2)).toBeLessThan(0.1); expect(at(3, 0.5)).toBeLessThan(0.1); expect(at(3, 2.9)).toBe(1); expect(at(0.5, 2)).toBe(1); expect(at(6.5, 2)).toBe(1);
    expect(at(1.7, 2)).toBeGreaterThan(0.3); expect(at(1.7, 2)).toBeLessThan(0.9); expect(ledLevel([], 3, 2)).toBe(1);
    expect(ledCuts(k, 0, 4, false)).toEqual([0, 1.45, 2, 4]); expect(ledCuts([], 0, 4, false)).toEqual([0, 4]);
  });
  it('só letreiro sem base própria abre espaço, e só do lado em que está', () => {
    const d = doc('cyber'), s = signs(d)[0]!;
    expect(ledShades(d, s.wallId, s.side).length).toBe(1); expect(ledShades(d, s.wallId, s.side === 1 ? -1 : 1)).toEqual([]);
    expect(ledShades({ ...d, wallItems: d.wallItems.map((i) => (i.sign ? { ...i, sign: { ...i.sign, finish: 'placa' as const } } : i)) }, s.wallId, s.side)).toEqual([]);
  });
  it('a fita não passa por trás das letras penduradas na altura dela', () => {
    expect(ledRuns([], 10, 2.86)).toEqual([[0.05, 9.95]]);
    expect(ledRuns([{ from: 2, to: 5, low: 1.8, high: 2.3 }], 10, 2.86)).toEqual([[0.05, 9.95]]);
    expect(ledRuns([{ from: 2, to: 5, low: 2.5, high: 3 }], 10, 2.86).map((r) => r.map((v) => Math.round(v * 100) / 100))).toEqual([[0.05, 1.92], [5.08, 9.95]]);
  });
});
