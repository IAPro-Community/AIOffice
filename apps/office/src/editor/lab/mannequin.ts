// Folha de mentira: um manequim desenhado por código no formato de verdade, para testar a cena sem arte pronta.
// Braço laranja é o esquerdo e o azul é o direito: assim dá para ver o espelhamento.
import { ANIMS, CELL_H, CELL_W, DRAWN, FOOT_X, FOOT_Y, SHEET_H, SHEET_W, type AnimName } from '../model/sheet.ts';

/** Lado esquerdo do boneco, frente e altura, em pixels a partir do chão entre os pés. */
type P = [number, number, number];
type RGB = [number, number, number];
interface Bone { a: P; b: P; r: number; c: RGB }

const SKIN: RGB = [236, 190, 156], HAIR: RGB = [70, 48, 60], SHIRT: RGB = [86, 150, 130], LEG: RGB = [58, 66, 98], SHOE: RGB = [40, 36, 48], LEFT: RGB = [236, 140, 60], RIGHT: RGB = [74, 132, 220], EYE: RGB = [28, 26, 40];

function pose(anim: AnimName, f: number): Bone[] {
  const seated = anim === 'sit' || anim === 'type', bob = seated ? 0 : anim === 'walk' ? (f % 2 ? 1 : 0) : f % 2 ? -1 : 0;
  const drop = seated ? -11 : bob, out: Bone[] = [];
  const bone = (a: P, b: P, r: number, c: RGB): void => { out.push({ a, b, r, c }); };
  const breath = anim === 'sit' && f ? -1 : 0, up = (u: number): number => u + drop + breath;
  for (const s of [1, -1]) {
    // Passada: 0 e 2 com os pés afastados, 1 e 3 com um pé passando pelo outro.
    const swing = anim === 'walk' ? [9, 0, -9, 0][f] * s : 0, lift = anim === 'walk' && ((f === 1 && s < 0) || (f === 3 && s > 0)) ? 5 : 0;
    const hip: P = [4.5 * s, 0, up(37)], knee: P = seated ? [5 * s, 14, 24] : [4.5 * s, swing * 0.6 + lift * 0.8, 20 + lift * 0.5 + drop / 2], foot: P = seated ? [5 * s, 14, 3] : [4.5 * s, swing, 3 + lift];
    bone(hip, knee, 4.2, LEG); bone(knee, foot, 3.6, LEG); bone(foot, [foot[0], foot[1] + 4, foot[2]], 3, SHOE);
    const c = s > 0 ? LEFT : RIGHT, sh: P = [11 * s, 0, up(55)];
    let elbow: P = [13 * s, -1 - swing * 0.4, up(45)], hand: P = [13 * s, 1 - swing * 0.9, up(35)];
    if (anim === 'sit') { elbow = [13 * s, 2, up(46)]; hand = [7 * s, 13, up(40)]; }
    if (anim === 'type') { elbow = [13 * s, 4, up(48)]; hand = [6 * s, 18, 39 + ((f + (s > 0 ? 0 : 2)) % 4 === 0 ? 3 : 0)]; }
    if (anim === 'raise' && s < 0) { elbow = [-14, 1, 66 + bob]; hand = [f ? -17 : -12, 2, 80 + bob]; }
    bone(sh, elbow, 3.4, c); bone(elbow, hand, 3, c); bone(hand, hand, 3.4, SKIN);
  }
  bone([3, 0, up(39)], [-3, 0, up(39)], 6.5, SHIRT); bone([4, 0, up(52)], [-4, 0, up(52)], 7.5, SHIRT);
  bone([0, 0, up(58)], [0, 0, up(62)], 3.4, SKIN);
  bone([0, 1, up(69)], [0, 1, up(69)], 9.6, SKIN); bone([0, -1.6, up(70.4)], [0, -1.6, up(70.4)], 9.6, HAIR);
  for (const s of [1, -1]) bone([3.6 * s, 10, up(69)], [3.6 * s, 10, up(67.5)], 1.2, EYE);
  bone([0, 10.6, up(66)], [0, 10.6, up(66)], 1.3, [214, 150, 122]);
  return out;
}

/** Pixels RGBA da folha inteira. */
export function mannequinSheet(): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(SHEET_W * SHEET_H * 4), near = new Float32Array(CELL_W * CELL_H);
  DRAWN.forEach((_, row) => {
    const t = (row * Math.PI) / 4, cos = Math.cos(t), sin = Math.sin(t);
    for (const [name, a] of Object.entries(ANIMS) as [AnimName, (typeof ANIMS)[AnimName]][]) for (let f = 0; f < a.frames; f++) {
      near.fill(-Infinity);
      const ox = (a.from + f) * CELL_W, oy = row * CELL_H;
      const dot = (p: P, r: number, c: RGB): void => {
        const cx = FOOT_X + p[0] * cos + p[1] * sin, cy = FOOT_Y + 1 - p[2], cz = p[1] * cos - p[0] * sin;
        for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(FOOT_Y, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(CELL_W - 1, Math.ceil(cx + r)); x++) {
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d2 = dx * dx + dy * dy;
          if (d2 > r * r) continue;
          const nz = Math.sqrt(r * r - d2), z = cz + nz, i = y * CELL_W + x;
          if (z <= near[i]) continue;
          near[i] = z;
          // Luz de cima e da esquerda, em três tons.
          const l = (-dx * 0.5 - dy * 0.7 + nz * 0.5) / r, k = l > 0.55 ? 1.12 : l > -0.05 ? 1 : 0.74, o = ((oy + y) * SHEET_W + ox + x) * 4;
          for (let q = 0; q < 3; q++) out[o + q] = c[q] * k;
          out[o + 3] = 255;
        }
      };
      for (const b of pose(name, f)) { const n = Math.max(1, Math.ceil(Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1], b.b[2] - b.a[2]) * 2)); for (let i = 0; i <= n; i++) { const k = i / n; dot([b.a[0] + (b.b[0] - b.a[0]) * k, b.a[1] + (b.b[1] - b.a[1]) * k, b.a[2] + (b.b[2] - b.a[2]) * k], b.r, b.c); } }
    }
  });
  return out;
}
