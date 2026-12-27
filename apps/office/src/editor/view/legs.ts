// Pernas de quem senta: coxas em cima do assento, canelas até o chão. O desenho do boneco é uma placa e só mostra do quadril para cima.
import * as THREE from 'three';
import { characterSprite, type Appearance } from '@aioffice/client/src/art/index.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Costume } from '../model/season.ts';
import type { Perch } from '../model/seating.ts';
import type { Cloth } from '../model/sheet.ts';

/** Metros por ponto do desenho herdado. */
export const SCALE = 0.86 / 16;
/** Linhas do desenho sentado que as pernas de verdade substituem: do quadril ao pé. */
export const LAP = 3;
const EDGE = new THREE.Color('#0b0d1c'), LIGHT = new THREE.Color('#ffffff');
interface Dye { lt: THREE.Color; base: THREE.Color; dk: THREE.Color }

/** Calça, canela (pele, de saia ou bermuda) e sapato, lidos do próprio desenho: a roupa bate sempre. */
function dyes(look: Appearance, costume?: Costume): { thigh: Dye; shin: Dye; shoe: Dye } {
  const s = characterSprite({ appearance: look, dir: 'left', pose: 'sit', frame: 0, held: 'none', seated: true, ...(costume ? { costume } : {}) }), { width, height } = s.canvas, d = s.canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  // A linha 27 já pode ser a barra da camisa: a cor da calça sai da 28, e a luz e a sombra saem dela.
  const at = (x: number, y: number): Dye => { const i = ((s.ay - 31 + y) * width + s.ax - 12 + x) * 4, base = new THREE.Color().setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); return { lt: base.clone().multiplyScalar(1.3).lerp(LIGHT, 0.025), base, dk: base.clone().multiplyScalar(0.6) }; };
  return { thigh: at(9, 28), shin: at(7, 29), shoe: at(6, 30) };
}

/** Cores de quem tem folha própria. */
export type Wear = Readonly<Record<Cloth, THREE.Color>>;
const shades = (c: string | THREE.Color): Dye => { const base = new THREE.Color(c); return { lt: base.clone().multiplyScalar(1.2).lerp(LIGHT, 0.025), base, dk: base.clone().multiplyScalar(0.6) }; };
type Box = (w: number, h: number, d: number, x: number, y: number, z: number, c: Dye, tilt?: number) => void;
/** Caixas pintadas com contorno, no traço do desenho herdado. */
function carve(build: (box: Box) => void): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  build((w, h, d, x, y, z, c, tilt = 0) => {
    for (const rim of [0, 0.02]) {
      const g = new THREE.BoxGeometry(w + rim * 2, h + rim * 2, d + rim * 2).rotateX(tilt).translate(x, y + h / 2, z), n = g.attributes.normal, col = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) (rim ? EDGE : n.getY(i) > 0.5 ? c.lt : n.getZ(i) > 0.5 ? c.base : c.dk).toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
      // O contorno é a mesma caixa, um pouco maior e do avesso: só aparece a borda.
      if (rim) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } }
      parts.push(g);
    }
  });
  const out = mergeGeometries(parts)!; for (const g of parts) g.dispose();
  return out;
}

/** Frente = +z, com o quadril no zero e o chão em y = 0. */
export function legsOf(look: Appearance, p: Perch, costume?: Costume, wear?: Wear): THREE.BufferGeometry {
  const { thigh, shin, shoe } = wear ? { thigh: shades(wear.thigh), shin: shades(wear.shin), shoe: shades(wear.shoe) } : dyes(look, costume), reach = p.knee - p.hip;
  return carve((box) => {
    box(0.42, 0.13, 0.2, 0, p.h, -0.02, thigh);
    for (const x of [-0.125, 0.125]) {
      box(0.17, 0.13, reach + 0.06, x, p.h, reach / 2 + 0.03, thigh);
      box(0.14, p.h - 0.06, 0.13, x, 0.07, reach, shin);
      box(0.16, 0.08, 0.25, x, 0.02, reach + 0.06, shoe);
    }
  });
}

/** Ombro (à frente da placa do corpo, para não atravessar as costas), borda da pia e altura das mãos debaixo da água, em metros. */
const SHOULDER = 0.78, FRONT = 0.15, RIM = 0.21, HANDS = 0.98;
/** Braços por cima da pia, com as mãos juntas a `reach` metros do corpo. */
export function armsOf(look: Appearance, reach: number, wear?: Wear): THREE.BufferGeometry {
  const skin = shades(wear?.skin ?? look.skin), top = shades(wear?.sleeve ?? look.top), rise = HANDS - SHOULDER, up = Math.hypot(rise, RIM - FRONT), cuff = RIM + (reach - RIM) * 0.45;
  return carve((box) => {
    for (const s of [-1, 1]) {
      box(0.09, 0.09, up, s * 0.17, SHOULDER + rise / 2, (FRONT + RIM) / 2, top, -Math.atan2(rise, RIM - FRONT));
      box(0.09, 0.09, cuff - RIM + 0.06, s * 0.15, HANDS, (RIM + cuff) / 2 - 0.01, top);
      box(0.08, 0.08, reach - cuff - 0.02, s * 0.11, HANDS + 0.01, (cuff + reach) / 2 - 0.02, skin);
      box(0.1, 0.07, 0.12, s * 0.055, HANDS + 0.015, reach - 0.02, skin);
    }
  });
}
