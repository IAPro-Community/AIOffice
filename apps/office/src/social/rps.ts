/**
 * Jokenpô entre dois agentes livres: quanto vale, quem ganha e o roteiro da cena, gesto a gesto.
 * Puro e com sorteio de fora: a cena só toca o roteiro, e quem paga é a carteira.
 */
import type { HeldItem, IconName, Pose } from '@aioffice/client/src/art/index.ts';
import type { Rally } from './table-games.ts';
import { hasTrait, type Bond, type Persona, type TraitId } from './persona.ts';

export type Gesture = 'rock' | 'paper' | 'scissors';
export const MAX_BET = 50;
const GESTURES: readonly Gesture[] = ['rock', 'paper', 'scissors'];
const NAMES: Record<Gesture, string> = { rock: 'Pedra!', paper: 'Papel!', scissors: 'Tesoura!' };
const ICON = { rock: 'hand_rock', paper: 'hand_paper', scissors: 'hand_scissors' } as const;

const LINES = {
  invite: ['Jokenpô valendo {v}?', 'Aposto {v} no jokenpô!', 'Pedra, papel e tesoura? Valendo {v}!'],
  honor: ['Jokenpô? Só pela honra', 'Jokenpô valendo nada?'],
  accept: ['Fechado!', 'Prepara o bolso', 'Vai perder!', 'Aceito!'],
  broke: ['Tô liso. Só pela honra!', 'Sem moeda… valendo nada?'],
  stingy: ['Aposta? Só um pouquinho', 'Valendo pouco, hein'],
  tie: ['Empate! De novo!', 'Pensamos igual', 'De novo!'],
  stalemate: ['Deixa quieto', 'Empatamos, então.'],
  win: ['Ganhei!', 'Hoje é meu dia!', 'Passa a moeda!', 'Mole demais', 'Sabia!'],
  winHonor: ['Ganhei!', 'Sabia!', 'Hoje é meu dia!'],
  lose: ['Não valeu!', 'Sorte sua…', 'Meu dinheiro…', 'Tá, tá…', 'Era pra ser pedra!'],
  loseHonor: ['Não valeu!', 'Sorte sua…', 'Tá, tá…', 'Era pra ser pedra!'],
  rematch: ['Revanche!', 'Melhor de três!', 'De novo, valendo!'],
} as const;
type Rng = () => number;
const pick = (list: readonly string[], rng: Rng, v = 0): string => list[Math.floor(rng() * list.length) % list.length].replace('{v}', `${v} ${v === 1 ? 'moeda' : 'moedas'}`);

/** Vontade de jogar, pela personalidade: quem é de apostas chama muito mais do que quem é de economia. */
const KEEN: Partial<Record<TraitId, number>> = { competicao: 1.8, apostas: 3.5, timidez: 0.6, economia: 0.4, calma: 0.5 };
export const keenness = (p: Persona): number => p.traits.reduce((w, t) => w * (KEEN[t] ?? 1), 1);
/** Nota de um colega como adversário: rival puxa mais que amigo. */
export const rivalScore = (p: Persona, bond: Bond | null, rng: Rng): number => keenness(p) + p.sociability + (bond === 'rivalidade' ? 1.6 : bond === 'amizade' ? 1.2 : 0) + rng() * 1.2;

/** Moedas em jogo; 0 é só pela honra (alguém está sem nada). */
export function betFor(a: Persona, b: Persona, coinsA: number, coinsB: number): number {
  const cap = Math.min(coinsA, coinsB, MAX_BET);
  if (!(cap >= 1)) return 0;
  let v = hasTrait(a, 'apostas') || hasTrait(b, 'apostas') ? 20 : 10;
  if (hasTrait(a, 'competicao')) v += 5;
  if (hasTrait(a, 'economia') || hasTrait(b, 'economia')) v = 5;
  return Math.max(1, Math.min(Math.floor(cap), v));
}
/** 0 empate, 1 ganha o primeiro, 2 ganha o segundo. */
export function rpsResult(a: Gesture, b: Gesture): 0 | 1 | 2 {
  if (a === b) return 0;
  const beats: Record<Gesture, Gesture> = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
  return beats[a] === b ? 1 : 2;
}
function gesture(rng: Rng, p: Persona): Gesture {
  // Quem é de competição tem uma quedinha pela pedra.
  if (hasTrait(p, 'competicao') && rng() < 0.2) return 'rock';
  return GESTURES[Math.floor(rng() * 3) % 3];
}

/** O que um dos dois mostra num instante. */
export interface Side { pose: Pose; held: HeldItem; say?: string; icon?: IconName }
export interface Beat {
  /** Segundos. */
  for: number;
  who: readonly [Side, Side];
  /** Neste instante a partida está decidida: quem ganhou. */
  won?: 0 | 1;
  /** Um ponto de pingue-pongue: a bola e os pés de cada um saem daqui. */
  rally?: Rally;
}
export interface Script { beats: Beat[]; /** Quem perdeu quer jogar de novo. */ rematch: boolean }

const side = (pose: Pose, say?: string, held: HeldItem = 'none', icon?: IconName): Side => ({ pose, held, ...(say ? { say } : {}), ...(icon ? { icon } : {}) });

/** Uma partida inteira. `again`: é a revanche, sem convite. */
export function playRps(rng: Rng, a: Persona, b: Persona, bet: number, again = false): Script {
  const beats: Beat[] = again ? [] : [
    { for: 1.9, who: [side('talk', pick(bet ? LINES.invite : LINES.honor, rng, bet)), side('stand')] },
    { for: 1.4, who: [side('stand'), side('talk', pick(!bet ? LINES.broke : hasTrait(b, 'economia') ? LINES.stingy : LINES.accept, rng))] },
  ];
  for (let ties = 0; ;) {
    for (const s of ['Jo…', 'Ken…', 'Pô!']) beats.push({ for: 0.54, who: [side('rps', s), side('rps', s)] });
    const ga = gesture(rng, a), gb = gesture(rng, b), res = rpsResult(ga, gb);
    beats.push({ for: 1.6, who: [side('rps', NAMES[ga], ga, ICON[ga]), side('rps', NAMES[gb], gb, ICON[gb])] });
    if (res) {
      const won = res === 1 ? 0 : 1, joy = side('cheer', pick(bet ? LINES.win : LINES.winHonor, rng), 'none', bet ? 'coin' : 'trophy'), sad = side('sulk', pick(bet ? LINES.lose : LINES.loseHonor, rng));
      beats.push({ for: 2.9, who: won === 0 ? [joy, sad] : [sad, joy], won });
      const loser = won === 0 ? b : a, rematch = !again && (hasTrait(loser, 'competicao') || hasTrait(loser, 'apostas')) && rng() < 0.6;
      if (rematch) { const ask = side('talk', pick(LINES.rematch, rng)), ok = side('stand'); beats.push({ for: 1.6, who: won === 0 ? [ok, ask] : [ask, ok] }); }
      return { beats, rematch };
    }
    ties++;
    const end = ties >= 3, say = pick(end ? LINES.stalemate : LINES.tie, rng);
    beats.push({ for: 1.4, who: ties % 2 ? [side('laugh'), side('laugh', say)] : [side('laugh', say), side('laugh')] });
    if (end) return { beats, rematch: false };
  }
}
