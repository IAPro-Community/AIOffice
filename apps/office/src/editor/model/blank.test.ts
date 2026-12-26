import { describe, expect, it } from 'vitest';
import { blankFloor, STARTERS, STYLES } from './presets.ts';
import { entriesOf, WalkMap } from './crew.ts';
import { canHang, parseScene } from './scene.ts';

describe('andar novo vazio', () => {
  const from = STARTERS.find((s) => s.id === 'salas')!.build(STYLES[2]);
  it('sai válido, vazio, com id novo e o estilo do andar aberto', () => {
    const f = blankFloor({ ...from, time: 'night' }, '  2º andar ');
    expect(parseScene(JSON.parse(JSON.stringify(f)))).not.toBeNull();
    expect(f.name).toBe('2º andar');
    expect(f.id).not.toBe(from.id);
    expect(f.id).toMatch(/^[a-z0-9_-]+$/);
    expect([f.items.length, f.rooms?.length ?? 0, f.time, f.style.id]).toEqual([0, 0, 'night', from.style.id]);
    expect(f.size).toEqual(from.size);
  });
  it('repete o elevador e dá para entrar; sem elevador, nasce porta', () => {
    for (const src of [from, STARTERS[1].build(STYLES[0])]) {
      const f = blankFloor(src, 'x');
      expect(entriesOf(f, new WalkMap(f)).length).toBeGreaterThan(0);
      for (const i of f.wallItems) expect(canHang({ ...f, wallItems: f.wallItems.filter((o) => o !== i) }, i)).toBe(true);
    }
  });
  it('leva só a marca, não os outros arquivos', () => {
    const img = { name: 'a', dataUrl: 'data:image/png;base64,AAAA', w: 1, h: 1 };
    const f = blankFloor({ ...from, assets: { a: img, b: img }, brandId: 'b' }, 'x');
    expect(Object.keys(f.assets)).toEqual(['b']);
    expect(f.brandId).toBe('b');
  });
});
