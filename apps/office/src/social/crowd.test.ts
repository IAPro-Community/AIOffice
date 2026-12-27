import { mulberry32 } from '@aioffice/shared/hash.ts';
import { describe, expect, it } from 'vitest';
import { crowdTurn, standsFor, type Point } from './crowd.ts';
import type { Persona } from './persona.ts';
import { playConsole, playPong } from './table-games.ts';
import { playRps } from './rps.ts';

const cells: Point[] = []; for (let x = -4; x <= 4; x += 0.5) for (let z = -4; z <= 4; z += 0.5) cells.push({ x, z });
const p: Persona = { traits: [], sociability: 0.5, skill: 0.5, catchphrase: 'Bora!' };

describe('plateia', () => {
  it('no pingue-pongue fica dos lados da mesa, fora do passo de quem joga e olhando para ela', () => {
    const list = standsFor('pong', [{ x: -1.75, z: 0 }, { x: 1.75, z: 0 }], [1, 0], cells);
    expect(list.length).toBeGreaterThan(6);
    for (const s of list) { expect(Math.abs(s.z)).toBeGreaterThanOrEqual(1.5); expect(s.x * s.face[0] + s.z * s.face[1]).toBeLessThan(0); }
  });
  it('no videogame fica atrás do sofá, olhando a mesma TV; no jokenpô, em volta e não na linha dos dois', () => {
    const sofa = standsFor('console', [{ x: -0.5, z: 0 }, { x: 0.5, z: 0 }], [0, 1], cells);
    expect(sofa.length).toBeGreaterThan(0);
    for (const s of sofa) { expect(s.z).toBeLessThan(0); expect(s.face).toEqual([0, 1]); }
    for (const s of standsFor('rps', [{ x: -0.5, z: 0 }, { x: 0.5, z: 0 }], [1, 0], cells)) { expect(Math.hypot(s.x, s.z)).toBeGreaterThan(1.1); expect(Math.abs(s.z)).toBeGreaterThan(0.7); }
  });
  it('durante o ponto só assiste; no ponto e no fim vibra quem torcia por quem ganhou', () => {
    const rng = mulberry32(5);
    for (const { beats } of [playPong(rng, p, p, 10), playConsole(rng, p, p, 0), playRps(rng, p, p, 5, false)]) beats.forEach((b, i) => {
      const crowd = crowdTurn(beats, i, [0, 1, 0], rng), won = b.won ?? beats[i - 1]?.rally?.won;
      expect(crowd.filter((s) => s.say).length).toBeLessThanOrEqual(1);
      crowd.forEach((s, k) => {
        if (won === undefined) expect(s).toEqual({ pose: 'stand', held: 'none' });
        else if ([0, 1, 0][k] === won) expect(['cheer', 'laugh']).toContain(s.pose); else expect(['stand', 'sulk']).toContain(s.pose);
      });
    });
  });
});
