import { expect, it } from 'vitest';
import { CATALOG } from './catalog.ts';
import { leisureSpots, WalkMap } from './crew.ts';
import type { FloorItem, OfficeScene } from './scene.ts';
import { PERCH, SETTLE, settleAt } from './seating.ts';

it('todo móvel de sentar tem a altura do assento, com o joelho à frente do quadril', () => {
  for (const c of Object.values(CATALOG)) if (c.seat || c.rest) { const p = PERCH[c.id]; expect(p, c.id).toBeTruthy(); expect(p.h).toBeGreaterThan(0.4); expect(p.h).toBeLessThan(0.6); expect(p.knee - p.hip).toBeGreaterThan(0.2); }
});
it('senta e levanta num pulinho que começa e termina no lugar', () => {
  expect(settleAt(0, true)).toEqual({ k: 0, seated: false, rise: 0 }); expect(settleAt(SETTLE, true)).toEqual({ k: 1, seated: true, rise: 0 });
  expect(settleAt(0, false)).toEqual({ k: 0, seated: true, rise: 0 }); expect(settleAt(SETTLE, false)).toEqual({ k: 1, seated: false, rise: 0 });
  for (let t = 0; t <= SETTLE; t += 0.01) expect(settleAt(t, true).rise).toBeLessThan(0.13);
});

const item = (id: string, catalogId: string, x: number, z: number, rot: 0 | 1 | 2 | 3): FloorItem => ({ id, catalogId, x, z, rot, variant: '' }) as unknown as FloorItem;
it('pia e mesa de pingue-pongue: lugar alcançável, corpo perto do móvel e a mesa só para dois', () => {
  for (const rot of [0, 1, 2, 3] as const) {
    const doc = { id: 'x', size: { w: 40, d: 40 }, items: [item('pia', 'kitchen_sink', 6, 6, rot), item('mesa', 'pingpong_table', 20, 20, rot)], walls: [], wallItems: [], rooms: [] } as unknown as OfficeScene;
    const spots = leisureSpots(doc, new WalkMap(doc)), tap = spots.find((s) => s.kind === 'wash')!, pong = spots.filter((s) => s.kind === 'play');
    expect(tap.tap && tap.close, String(rot)).toBeTruthy();
    // Olha para a torneira e chega ao alcance do braço.
    const dx = tap.tap!.x - tap.close!.x, dz = tap.tap!.z - tap.close!.z; expect(Math.hypot(dx, dz)).toBeCloseTo(0.8); expect(dx * tap.face[0] + dz * tap.face[1]).toBeCloseTo(0.8);
    expect(Math.hypot(tap.x - tap.close!.x, tap.z - tap.close!.z)).toBeLessThan(0.6);
    expect(pong).toHaveLength(2); expect(pong.every((s) => s.duo && s.close)).toBe(true);
    expect(Math.hypot(pong[0].close!.x - pong[1].close!.x, pong[0].close!.z - pong[1].close!.z)).toBeCloseTo(3.36);
  }
});
