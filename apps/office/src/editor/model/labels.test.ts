import { mulberry32 } from '@aioffice/shared/hash.ts';
import { expect, it } from 'vitest';
import { KEEP, spread, TAG_GAP, TAG_LIFT, type Tag } from './labels.ts';

const tag = (x: number, y: number, z = 0, w = 60, h = 20): Tag => ({ x, y, w, h, z });
const over = (a: Tag, b: Tag): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y > b.y - b.h && b.y > a.y - a.h;

it('nome sozinho não sai do lugar; dois no mesmo ponto: o mais importante fica e o outro sobe', () => {
  expect(spread([tag(100, 100), tag(300, 100)])).toEqual([0, 0]);
  expect(spread([tag(100, 100, 1), tag(110, 105, 5)])).toEqual([100 - (105 - 20 - TAG_GAP), 0]);
  // Nome escondido não ocupa lugar.
  expect(spread([tag(100, 100), tag(100, 100, 5, 0, 0)])).toEqual([0, 0]);
});
it('uma roda de quatro fica toda legível, e ninguém se afasta demais da própria cabeça', () => {
  const ring = [tag(100, 100), tag(120, 96), tag(90, 108), tag(130, 110)], up = spread(ring), now = ring.map((t, i) => ({ ...t, y: t.y - up[i]! }));
  now.forEach((a, i) => now.forEach((b, k) => { if (i < k) expect(over(a, b)).toBe(false); }));
  const rng = mulberry32(3), crowd = Array.from({ length: 60 }, () => tag(rng() * 200, rng() * 100, rng()));
  const lifts = spread(crowd), shown = crowd.flatMap((t, i) => (lifts[i] === null ? [] : [{ ...t, y: t.y - lifts[i]! }]));
  for (const u of lifts) if (u !== null) { expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThanOrEqual(TAG_LIFT); }
  // O que não cabe some; o que aparece se lê. Quem pede ajuda ou está destacado aparece sempre.
  expect(shown.length).toBeGreaterThan(8); expect(shown.length).toBeLessThan(60);
  shown.forEach((a, i) => shown.forEach((b, k) => { if (i < k) expect(over(a, b)).toBe(false); }));
  expect(spread(crowd.map((t) => ({ ...t, z: KEEP }))).includes(null)).toBe(false);
});
