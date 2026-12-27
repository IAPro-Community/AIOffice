// Contraste de placas e letreiros: a letra precisa se ler no fundo que ela tem de verdade.
import { wallItemSize, type OfficeScene, type SignFinish, type WallItem } from './scene.ts';

const DARK = '#14171f', LIGHT = '#ffffff', BOARD_DARK = '#1d212b', BOARD_LIGHT = '#f4efe2';
/** O mínimo de texto grande é 3; a folga é para a luz e a sombra da sala, que comem parte do contraste. */
const ENOUGH = 4.5;

const luminance = (hex: string, gain = 1): number => {
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return Math.min(1, (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * gain); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Razão de contraste da WCAG, de 1 a 21. */
const ratio = (x: number, y: number): number => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
export const contrast = (a: string, b: string, gainA = 1): number => ratio(luminance(a, gainA), luminance(b));
/**
 * Brilho do tubo de neon em relação à cor escolhida: o mais aceso que dá sem estourar.
 * Acima disso o brilho de fim de tarde e noite se espalha e apaga a letra.
 */
export const neonGain = (ink: string | undefined): number => (ink ? Math.min(2.4, Math.max(1, 1 / luminance(ink))) : 1.4);
const best = (hex: string, a: string, b: string, gain = 1): string => (contrast(hex, a, gain) >= contrast(hex, b, gain) ? a : b);

/** Texto escuro ou claro, o que se ler melhor em cima da cor. */
export const inkOn = (hex: string): string => best(hex, DARK, LIGHT);

/** Cores da parede que ficam atrás da peça. Vidro não tem cor própria. */
export function wallBehind(scene: OfficeScene, it: WallItem): string[] {
  const wall = scene.walls.find((w) => w.id === it.wallId);
  if (!wall || wall.kind === 'glass') return [];
  const { finish, color, color2 } = wall.paint, half = wallItemSize(scene, it).h / 2;
  // No tijolo a segunda cor é a do rejunte, que passa por trás de toda letra.
  if (finish === 'listras' || finish === 'tijolo') return [color, color2];
  // A pintura em faixa tem a segunda cor até 1,1 m do chão.
  if (finish === 'faixa') return [...(it.y + half > 1.1 ? [color] : []), ...(it.y - half < 1.1 ? [color2] : [])];
  return [color];
}

/**
 * Cor da base que vai atrás das letras, ou null quando a parede já serve.
 * `metal` é a cor normal do acabamento em placa, que sempre tem base.
 */
export function signBase(ink: string | undefined, finish: SignFinish, behind: readonly string[], metal: string): string | null {
  const own = finish === 'placa' ? metal : null, gain = finish === 'neon' ? neonGain(ink) : 1;
  if (!ink || (own ? [own] : behind).every((c) => contrast(ink, c, gain) >= ENOUGH)) return own;
  return best(ink, BOARD_DARK, BOARD_LIGHT, gain);
}

// ---------------------------------------------------------------- fita de LED no topo da parede

/** Quanto do brilho da fita sobra atrás das letras, e em quantos metros ele volta: para os lados e para cima. */
const LEFT = 0.06, ASIDE = 0.55, ABOVE = 0.4;
/** Força do brilho que a fita espalha pela parede. */
export const ledGlow = (day: boolean): number => (day ? 0.16 : 0.5);
/** Letreiro pendurado nesta face, em metros ao longo da parede e de altura. */
export interface Shade { from: number; to: number; low: number; high: number }
/** Onde a fita abre espaço para o letreiro. A placa já tem base própria, que tapa o brilho. */
export function ledShades(scene: OfficeScene, wallId: string, side: 1 | -1): Shade[] {
  return scene.wallItems.filter((i) => i.sign && i.sign.finish !== 'placa' && i.wallId === wallId && i.side === side).map((i) => {
    const { w, h } = wallItemSize(scene, i);
    return { from: i.at - w / 2, to: i.at + w / 2, low: i.y - h / 2, high: i.y + h / 2 };
  });
}
/** Brilho da fita neste ponto da parede, de quase nada (atrás e abaixo do letreiro) a 1. */
export function ledLevel(shades: readonly Shade[], u: number, y: number): number {
  let k = 1;
  for (const s of shades) k = Math.min(k, Math.max(0, (s.from - u) / ASIDE, (u - s.to) / ASIDE, (y - s.high) / ABOVE));
  return LEFT + (1 - LEFT) * k;
}
/** Linhas em que o brilho muda entre `a` e `b`, para a malha da parede. */
export const ledCuts = (shades: readonly Shade[], a: number, b: number, up: boolean): number[] =>
  [...new Set([a, b, ...shades.flatMap((s) => (up ? [s.high, s.high + ABOVE] : [s.from - ASIDE, s.from, s.to, s.to + ASIDE]))])].filter((v) => v >= a && v <= b).sort((x, y) => x - y);
/** Pedaços da fita que ficam: ela não passa por trás das letras de um letreiro pendurado lá em cima. */
export function ledRuns(shades: readonly Shade[], length: number, y: number): [number, number][] {
  const out: [number, number][] = []; let from = 0.05;
  for (const s of shades.filter((k) => k.low < y + 0.05 && k.high > y - 0.05).sort((a, b) => a.from - b.from)) { if (s.from - 0.08 > from) out.push([from, s.from - 0.08]); from = Math.max(from, s.to + 0.08); }
  if (length - 0.05 > from) out.push([from, length - 0.05]);
  return out;
}
/** Contraste da letra com a parede iluminada pela fita, no pior ponto: logo abaixo dela. */
export function litContrast(ink: string, finish: SignFinish, wall: string, led: string, level: number, day = false): number {
  return ratio(luminance(ink, finish === 'neon' ? neonGain(ink) : 1), Math.min(1, luminance(wall) + luminance(led) * ledGlow(day) * level));
}
