/**
 * Plateia: quem está livre na sala para, assiste à partida e vibra. Onde cada um fica e o que faz a cada lance.
 * Puro e com sorteio de fora. Medidas em metros.
 */
import type { Pose } from '@aioffice/client/src/art/index.ts';
import type { Beat, Side } from './rps.ts';

type Rng = () => number;
export interface Point { x: number; z: number }
/** Quantos param para ver, e a chance de cada um que está por perto. */
export const FANS = 3, CURIOUS = 0.7;
export type Match = 'rps' | 'pong' | 'console';

/**
 * Lugares para assistir, do melhor para o pior. No pingue-pongue, dos lados da mesa, fora do passo de quem joga;
 * no videogame, atrás do sofá, olhando a mesma TV; no jokenpô, em volta. `face`: para onde os dois olham (só o videogame usa).
 */
export function standsFor(kind: Match, [p, q]: readonly [Point, Point], face: readonly [number, number], cells: readonly Point[]): (Point & { face: [number, number] })[] {
  const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, l = Math.hypot(q.x - p.x, q.z - p.z) || 1, ux = (q.x - p.x) / l, uz = (q.z - p.z) / l;
  const out: (Point & { face: [number, number]; d: number })[] = [];
  for (const c of cells) {
    const dx = c.x - mx, dz = c.z - mz, d = Math.hypot(dx, dz), along = Math.abs(dx * ux + dz * uz), aside = Math.abs(-dx * uz + dz * ux);
    if (kind === 'console') {
      const back = -(dx * face[0] + dz * face[1]);
      if (back < 0.7 || back > 2.2 || along > 1.6) continue;
      out.push({ ...c, face: [face[0], face[1]], d: back + along * 0.5 });
    } else {
      if (kind === 'pong' ? aside < 1.45 || aside > 3 || along > 1.7 : d < 1.2 || d > 2.6 || (aside < 0.8)) continue;
      out.push({ ...c, face: [-dx / d, -dz / d], d });
    }
  }
  return out.sort((a, b) => a.d - b.d).map(({ x, z, face: f }) => ({ x, z, face: f }));
}

const LINES = {
  mine: ['Boa!', 'Isso!', 'Que ponto!', 'Olha essa!', 'Aê!'],
  other: ['Ihhh…', 'Quase!', 'Reage!', 'Eita!'],
  won: ['Eu sabia!', 'Jogou muito!', 'Merecido!', 'Que partida!'],
  lost: ['Era pra ganhar!', 'Na próxima vai', 'Que azar…'],
} as const;
const pick = (list: readonly string[], rng: Rng): string => list[Math.floor(rng() * list.length) % list.length];
const show = (pose: Pose, say?: string): Side => ({ pose, held: 'none', ...(say ? { say } : {}) });

/** O que cada um da plateia mostra neste lance. `picks`: por quem cada um torce. No meio da partida só um fala por vez. */
export function crowdTurn(beats: readonly Beat[], i: number, picks: readonly (0 | 1)[], rng: Rng): Side[] {
  const won = beats[i].won ?? beats[i - 1]?.rally?.won, end = beats[i].won !== undefined;
  if (won === undefined) return picks.map(() => show('stand'));
  const loud = Math.floor(rng() * picks.length * (end ? 1 : 1.6));
  return picks.map((p, k) => (p === won
    ? show(end || rng() < 0.5 ? 'cheer' : 'laugh', k === loud ? pick(end ? LINES.won : LINES.mine, rng) : undefined)
    : show(end ? 'sulk' : 'stand', k === loud ? pick(end ? LINES.lost : LINES.other, rng) : undefined)));
}
