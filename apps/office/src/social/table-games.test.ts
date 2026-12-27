import { mulberry32 } from '@aioffice/shared/hash.ts';
import { describe, expect, it } from 'vitest';
import type { Persona } from './persona.ts';
import { ballAt, EDGE, HIT_U, NET, playConsole, playPong, playRally, POINTS, rallyTime, TOP } from './table-games.ts';

const who = (...traits: Persona['traits']): Persona => ({ traits, sociability: 0.5, skill: 0.5, catchphrase: 'Bora!' });

describe('pingue-pongue', () => {
  it('os dois jogam: as batidas se alternam e quem ganha o ponto é quem o roteiro diz', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 400; i++) {
      const server = (i % 2) as 0 | 1, won = (rng() < 0.5 ? 0 : 1) as 0 | 1, { shots } = playRally(rng, server, won), last = shots.at(-1)!;
      expect(shots.length).toBeGreaterThan(1); expect(shots[0].from).toBe(server);
      shots.forEach((s, k) => { expect(s.from).toBe((server + k) % 2); expect(s.end === 'back').toBe(k < shots.length - 1); });
      // Bola que passa é ponto de quem bateu; na rede ou para fora, do outro.
      expect(last.end === 'past' ? last.from : 1 - last.from).toBe(won);
    }
  });
  it('a bola voa sem saltos, passa por cima da rede e quica do outro lado da mesa', () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 60; i++) {
      const r = playRally(rng, 0, (i % 2) as 0 | 1), end = rallyTime(r), step = 1 / 240;
      let b = ballAt(r, 0), beat = 0;
      expect(b.u).toBeCloseTo(-HIT_U, 1);
      for (let t = step; t <= end; t += step) {
        const n = ballAt(r, t);
        expect(Math.hypot(n.u - b.u, n.y - b.y, n.v - b.v)).toBeLessThan(0.12);
        expect(n.beat).toBeGreaterThanOrEqual(beat); beat = n.beat;
        if (Math.abs(n.u) < EDGE && Math.abs(n.v) < 0.7) expect(n.y).toBeGreaterThan(TOP - 0.02);
        if (Math.sign(n.u) !== Math.sign(b.u) && r.shots.at(-1)!.end !== 'net') expect(n.y).toBeGreaterThan(NET);
        for (const f of n.feet) expect(Math.abs(f)).toBeLessThan(0.75);
        b = n;
      }
    }
  });
  it('cada um está no lugar da bola quando bate nela', () => {
    const r = playRally(mulberry32(3), 1, 0);
    let t = 0;
    for (const s of r.shots) { const b = ballAt(r, t + 1e-4); expect(Math.abs(b.feet[s.from] - s.v0)).toBeLessThan(0.02); expect(b.swing[s.from]).toBeLessThan(0.01); t += s.for; }
  });
  it(`vai até ${POINTS} pontos, diz o placar e só paga uma vez`, () => {
    for (let seed = 0; seed < 40; seed++) {
      const { beats } = playPong(mulberry32(seed), who('esporte'), who(), 10), points = beats.filter((b) => b.rally), score = [0, 0];
      for (const b of points) score[b.rally!.won]++;
      const end = beats.filter((b) => b.won !== undefined);
      expect(Math.max(...score)).toBe(POINTS); expect(Math.min(...score)).toBeLessThan(POINTS);
      expect(end).toHaveLength(1); expect(end[0]).toBe(beats.at(-1)); expect(score[end[0].won!]).toBe(POINTS);
      expect(end[0].who[end[0].won!].say).toContain(`de ${POINTS} a ${Math.min(...score)}`);
      const time = beats.reduce((s, b) => s + b.for, 0); expect(time).toBeGreaterThan(15); expect(time).toBeLessThan(120);
    }
  });
});

it('videogame a dois é melhor de três, com um ganhador', () => {
  for (let seed = 0; seed < 40; seed++) {
    const { beats } = playConsole(mulberry32(seed), who('games'), who(), 0);
    expect(beats.filter((b) => b.won !== undefined)).toHaveLength(1);
    expect(beats.at(-1)!.who[beats.at(-1)!.won!].say).toMatch(/de 2 a [01]!/);
    expect(beats.filter((b) => b.who.every((s) => s.pose === 'game')).length).toBeGreaterThan(3);
  }
});
