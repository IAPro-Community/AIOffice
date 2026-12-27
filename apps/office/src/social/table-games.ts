/**
 * Jogos de dois que usam um móvel: pingue-pongue na mesa e videogame no sofá.
 * O roteiro tem a mesma forma do jokenpô; no pingue-pongue, cada ponto traz a bola batida a batida.
 * Puro e com sorteio de fora. Medidas em metros: `u` vai do primeiro jogador ao segundo, com a rede no zero; `v` é o lado.
 */
import type { HeldItem, IconName, Pose } from '@aioffice/client/src/art/index.ts';
import { hasTrait, type Persona } from './persona.ts';
import type { Beat, Script, Side } from './rps.ts';

type Rng = () => number;
const pick = (list: readonly string[], rng: Rng): string => list[Math.floor(rng() * list.length) % list.length];
const side = (pose: Pose, held: HeldItem, say?: string, icon?: IconName): Side => ({ pose, held, ...(say ? { say } : {}), ...(icon ? { icon } : {}) });
const coins = (n: number): string => `${n} ${n === 1 ? 'moeda' : 'moedas'}`;

/** Altura do tampo, onde cada um bate na bola, e até onde a mesa vai. */
export const TOP = 0.79, HIT_U = 1.45, HIT_Y = 0.95, NET = 0.9, EDGE = 1.4, POINTS = 5;
/** Uma batida. `end`: chegou no outro, parou na rede, foi para fora, ou passou por quem ia rebater. */
export interface Shot { from: 0 | 1; for: number; v0: number; v1: number; end: 'back' | 'net' | 'out' | 'past' }
export interface Rally { shots: Shot[]; won: 0 | 1 }

const LINES = {
  invite: ['Pingue-pongue?', 'Bora uma partidinha?', 'Vem jogar!'],
  accept: ['Bora!', 'Só se for agora!', 'Vai perder!', 'Demorou!'],
  point: ['Ponto!', 'Toma!', 'Na quina!', 'Essa foi boa!'],
  lose: ['Revanche depois!', 'Foi a raquete…', 'Sorte sua…', 'Quase!'],
  console: ['Bora uma no videogame?', 'Duvido você me ganhar', 'Melhor de três?'],
  trash: ['Vou te passar!', 'Que lag é esse?', 'Combo!', 'Não vale!', 'Tá fácil', 'Olha essa!', 'Ninguém me para!'],
  round: ['Essa é minha!', 'Toma!', 'Uma pra conta!'],
} as const;

/** Força de cada um: treino, esporte e sono. */
const arm = (p: Persona): number => (0.6 + p.skill) * (hasTrait(p, 'esporte') ? 1.35 : 1) * (hasTrait(p, 'sonecas') ? 0.75 : 1);
const thumb = (p: Persona): number => (0.6 + p.skill) * (hasTrait(p, 'games') ? 1.4 : 1);

export function playRally(rng: Rng, server: 0 | 1, won: 0 | 1): Rally {
  const lost = (1 - won) as 0 | 1, past = rng() < 0.45, last = past ? won : lost;
  let n = 1 + Math.floor(rng() * 4) + Math.floor(rng() * 4);
  // Quem dá a última batida é decidido por quem ganhou; o saque nunca termina o ponto sozinho.
  if (((server + n - 1) % 2) !== last) n++;
  if (n < 2) n += 2;
  const shots: Shot[] = [];
  let v = (rng() - 0.5) * 0.5;
  for (let i = 0; i < n; i++) {
    const end = i < n - 1 ? 'back' : past ? 'past' : rng() < 0.5 ? 'net' : 'out', v1 = (end === 'out' ? 0.7 : 0.5) * (rng() * 2 - 1);
    shots.push({ from: ((server + i) % 2) as 0 | 1, for: end === 'back' ? 0.62 + rng() * 0.16 : 0.95, v0: v, v1, end }); v = v1;
  }
  return { shots, won };
}
export const rallyTime = (r: Rally): number => r.shots.reduce((s, k) => s + k.for, 0);

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const arc = (a: number, b: number, h: number, k: number): number => mix(a, b, k) + 4 * h * k * (1 - k);
/** Pedaços do voo: até onde vai (`u`, altura) e em que parte do tempo. O fim de cada um, menos o último, é um quique. */
type Leg = [until: number, u: number, y: number, hop: number];
function flight(s: Shot, serve: boolean): Leg[] {
  if (s.end === 'net') return [[0.5, -0.03, 0.86, 0.14], [0.72, -0.1, TOP, 0], [1, -0.24, TOP, 0.03]];
  if (s.end === 'out') return [[0.72, 2.3, 0.03, 0.8], [1, 2.8, 0.03, 0.12]];
  const bounce: Leg[] = serve ? [[0.24, -0.95, TOP, 0.02], [0.68, 0.7, TOP, 0.25]] : [[0.6, 0.75, TOP, 0.28]];
  return s.end === 'past' ? [...bounce, [0.86, 2.4, 0.03, 0.4], [1, 2.8, 0.03, 0.08]] : [...bounce, [1, HIT_U, HIT_Y, 0.12]];
}
export interface Ball { u: number; y: number; v: number; /** Batidas e quiques até aqui, e se o último foi na mesa: é o que se ouve. */ beat: number; table: boolean; /** Segundos desde a última batida de cada um. */ swing: [number, number]; /** Para que lado cada um está, acompanhando a bola. */ feet: [number, number] }
/** A bola e os pés dos dois, `t` segundos depois do começo do ponto. */
export function ballAt(r: Rally, t: number): Ball {
  let at = 0, beat = 0;
  const feet: [number, number] = [0, 0], swing: [number, number] = [9, 9];
  feet[r.shots[0].from] = r.shots[0].v0;
  for (let i = 0; i < r.shots.length; i++) {
    const s = r.shots[i], to = 1 - s.from, dir = s.from ? -1 : 1, last = i === r.shots.length - 1, k = Math.min(1, Math.max(0, (t - at) / s.for)), legs = flight(s, i === 0);
    // Quem recebe corre para onde a bola vai chegar, mas não alcança a que passa; quem bateu volta para o meio.
    const step = k * k * (3 - 2 * k), aim = s.end === 'back' ? s.v1 : s.end === 'past' ? feet[to] + (s.v1 - feet[to]) * 0.35 : feet[to];
    const now: [number, number] = [0, 0]; now[to] = mix(feet[to], aim, step); now[s.from] = mix(feet[s.from], feet[s.from] * 0.4, step);
    beat++; swing[s.from] = Math.max(0, t - at);
    if (k < 1 || last) {
      let from = 0, u = -HIT_U, y = HIT_Y, table = false;
      for (const [until, u1, y1, hop] of legs) {
        if (k <= until) { const q = until === from ? 1 : (k - from) / (until - from); return { u: mix(u, u1, q) * dir, y: arc(y, y1, hop, q), v: mix(s.v0, s.v1, k), beat, table, swing, feet: now }; }
        from = until; u = u1; y = y1; beat++; table = true;
      }
    }
    beat += legs.length - 1; at += s.for; feet[0] = now[0]; feet[1] = now[1];
  }
  throw new Error('ponto sem batida');
}

/** Uma partida inteira de pingue-pongue, do convite ao fim. */
export function playPong(rng: Rng, a: Persona, b: Persona, bet: number): Script {
  const P = 'paddle' as const, beats: Beat[] = [
    { for: 1.7, who: [side('talk', P, bet ? `${pick(LINES.invite, rng)} Valendo ${coins(bet)}` : pick(LINES.invite, rng)), side('stand', P)] },
    { for: 1.2, who: [side('stand', P), side('talk', P, pick(LINES.accept, rng))] },
  ];
  const score: [number, number] = [0, 0], pa = arm(a) / (arm(a) + arm(b));
  for (let n = 0; Math.max(...score) < POINTS; n++) {
    const won = rng() < pa ? 0 : 1, rally = playRally(rng, (Math.floor(n / 2) % 2) as 0 | 1, won);
    beats.push({ for: rallyTime(rally), who: [side('play', P), side('play', P)], rally }); score[won]++;
    if (score[won] === POINTS) break;
    const joy = side(rng() < 0.4 ? 'laugh' : 'stand', P, `${pick(LINES.point, rng)} ${score[won]} a ${score[1 - won]}`), sad = side('stand', P);
    beats.push({ for: 1.15, who: won ? [sad, joy] : [joy, sad] });
  }
  const won = score[0] > score[1] ? 0 : 1, joy = side('cheer', 'none', `Ganhei de ${score[won]} a ${score[1 - won]}!`, bet ? 'coin' : 'trophy'), sad = side('sulk', 'none', pick(LINES.lose, rng));
  beats.push({ for: 3, who: won ? [sad, joy] : [joy, sad], won });
  return { beats, rematch: false };
}

/** Dois no sofá, de frente para a TV: melhor de três. */
export function playConsole(rng: Rng, a: Persona, b: Persona, bet: number): Script {
  const C = 'controller' as const, beats: Beat[] = [
    { for: 1.8, who: [side('talk', C, bet ? `${pick(LINES.console, rng)} Valendo ${coins(bet)}` : pick(LINES.console, rng)), side('sit', C)] },
    { for: 1.2, who: [side('sit', C), side('talk', C, pick(LINES.accept, rng))] },
  ];
  const score: [number, number] = [0, 0], pa = thumb(a) / (thumb(a) + thumb(b));
  while (Math.max(...score) < 2) {
    for (let i = 0; i < 2; i++) { const loud = side('game', C, pick(LINES.trash, rng)), busy = side('game', C); beats.push({ for: 2.4, who: rng() < 0.5 ? [loud, busy] : [busy, loud] }, { for: 2, who: [busy, busy] }); }
    const won = rng() < pa ? 0 : 1; score[won]++;
    if (score[won] < 2) { const joy = side('laugh', C, `${pick(LINES.round, rng)} ${score[won]} a ${score[1 - won]}`), sad = side('sit', C); beats.push({ for: 1.8, who: won ? [sad, joy] : [joy, sad] }); }
  }
  const won = score[0] > score[1] ? 0 : 1, joy = side('cheer', 'none', `Ganhei de ${score[won]} a ${score[1 - won]}!`, bet ? 'coin' : 'trophy'), sad = side('sulk', 'none', pick(LINES.lose, rng));
  beats.push({ for: 3, who: won ? [sad, joy] : [joy, sad], won });
  return { beats, rematch: false };
}
