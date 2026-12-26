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
export const contrast = (a: string, b: string, gainA = 1): number => {
  const x = luminance(a, gainA), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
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
