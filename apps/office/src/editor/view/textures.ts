// Texturas em pixel art geradas por código (NearestFilter de perto, mipmaps de longe).
import * as THREE from 'three';
import type { FloorPaint, TimeOfDay, WallPaint } from '../model/scene.ts';
import { tileOf } from './tiles.ts';

type RGB = [number, number, number];

function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
/** f > 0 clareia, f < 0 escurece; sombra puxa para o frio e luz para o quente, como no pixel art feito à mão. */
function shade([r, g, b]: RGB, f: number): RGB {
  return f >= 0
    ? [r + (255 - r) * f, g + (250 - g) * f, b + (238 - b) * f]
    : [r * (1 + f), g * (1 + f * 0.95), b * (1 + f * 0.82)];
}
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Px {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  constructor(readonly w: number, readonly h: number) { this.data = new Uint8ClampedArray(w * h * 4); }
  set(x: number, y: number, c: RGB, a = 255): void {
    const i = ((((y % this.h) + this.h) % this.h) * this.w + (((x % this.w) + this.w) % this.w)) * 4;
    this.data[i] = c[0]; this.data[i + 1] = c[1]; this.data[i + 2] = c[2]; this.data[i + 3] = a;
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  canvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    c.getContext('2d')!.putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    return c;
  }
}

export function pixelTexture(src: HTMLCanvasElement | HTMLImageElement, repeat = false): THREE.Texture {
  const t = new THREE.Texture(src);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** Textura com o tamanho que ela cobre em metros (o UV das malhas está em metros). */
export interface Surface { map: THREE.Texture; emissive?: THREE.Texture; rough: number }
const cache = new Map<string, Surface>();
const LIMIT = 90;

function cached(key: string, build: () => { px: Pick<Px, 'canvas'>; glow?: Px; mw: number; mh: number; rough: number }): Surface {
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const { px, glow, mw, mh, rough } = build();
  const map = pixelTexture(px.canvas(), true);
  map.repeat.set(1 / mw, 1 / mh);
  let emissive: THREE.Texture | undefined;
  if (glow) { emissive = pixelTexture(glow.canvas(), true); emissive.repeat.copy(map.repeat); }
  const s: Surface = { map, rough, ...(emissive ? { emissive } : {}) };
  cache.set(key, s);
  if (cache.size > LIMIT) {
    const [k, old] = cache.entries().next().value!;
    old.map.dispose(); old.emissive?.dispose(); cache.delete(k);
  }
  return s;
}

function speckle(p: Px, base: RGB, seed: number, amp: number, cell = 2): void {
  const r = rng(seed);
  for (let y = 0; y < p.h; y += cell) for (let x = 0; x < p.w; x += cell) p.rect(x, y, cell, cell, shade(base, (r() - 0.5) * amp));
}

/** Textura pronta: 64 px cobrem 2 m. */
function tiled(id: string | undefined, rough: number): Surface | null {
  const t = tileOf(id);
  return t ? cached(`t|${t.id}`, () => ({ px: { canvas: () => t.image }, mw: 2, mh: 2, rough })) : null;
}

export function wallSurface(paint: WallPaint): Surface {
  const { finish, color, color2 } = paint, ready = tiled(paint.tile, 0.9);
  if (ready) return ready;
  return cached(`w|${finish}|${color}|${color2}`, () => {
    const a = rgb(color), b = rgb(color2);
    const r = rng(7);
    if (finish === 'tijolo') {
      const p = new Px(128, 96); // 2 m x 1,5 m
      speckle(p, b, 3, 0.1);
      for (let row = 0; row < 12; row++) for (let col = 0; col < 8; col++) {
        const x = col * 16 + (row % 2) * 8, y = row * 8;
        const c = shade(a, (r() - 0.5) * 0.3);
        p.rect(x, y, 15, 7, c);
        p.rect(x, y, 15, 1, shade(c, 0.16));
        p.rect(x, y + 6, 15, 1, shade(c, -0.24));
        for (let k = 0; k < 6; k++) p.set(x + 1 + Math.floor(r() * 13), y + 1 + Math.floor(r() * 5), shade(c, r() < 0.5 ? -0.14 : 0.12));
      }
      return { px: p, mw: 2, mh: 1.5, rough: 0.92 };
    }
    if (finish === 'ripado') {
      const p = new Px(64, 64); // 1 m
      p.rect(0, 0, 64, 64, shade(b, -0.45));
      for (let i = 0; i < 8; i++) {
        const c = shade(a, (r() - 0.5) * 0.14);
        p.rect(i * 8, 0, 6, 64, c);
        p.rect(i * 8, 0, 1, 64, shade(c, 0.2));
        p.rect(i * 8 + 5, 0, 1, 64, shade(c, -0.22));
        for (let k = 0; k < 5; k++) p.rect(i * 8 + 1 + Math.floor(r() * 4), Math.floor(r() * 64), 1, 4 + Math.floor(r() * 12), shade(c, -0.09));
      }
      return { px: p, mw: 1, mh: 1, rough: 0.75 };
    }
    if (finish === 'concreto') {
      const p = new Px(96, 96); // 3 m
      speckle(p, a, 11, 0.07);
      for (let k = 0; k < 26; k++) {
        const c = shade(a, (r() - 0.55) * 0.12), x = Math.floor(r() * 96), y = Math.floor(r() * 96);
        for (let i = 0; i < 24; i++) p.set(x + Math.floor((r() - 0.5) * 14), y + Math.floor((r() - 0.5) * 9), c);
      }
      for (const s of [0, 48]) { p.rect(s, 0, 1, 96, b); p.rect(s + 1, 0, 1, 96, shade(a, 0.14)); p.rect(0, s, 96, 1, b); }
      for (const x of [8, 40, 56, 88]) for (const y of [8, 40, 56, 88]) { p.rect(x, y, 2, 2, shade(b, -0.25)); }
      return { px: p, mw: 3, mh: 3, rough: 0.9 };
    }
    if (finish === 'azulejo') {
      const p = new Px(64, 64); // 1 m, 4 x 4 peças
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const c = shade(a, (r() - 0.5) * 0.05);
        p.rect(i * 16, j * 16, 16, 16, shade(a, -0.2));
        p.rect(i * 16, j * 16, 15, 15, c);
        p.rect(i * 16, j * 16, 15, 1, shade(c, 0.5));
        const q = Math.floor(r() * 4);
        for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
          const u = q % 2 ? 14 - x : x, v = q > 1 ? 14 - y : y, d = Math.hypot(u, v);
          if ((d > 6 && d < 9) || (d > 11 && d < 12.5)) p.set(i * 16 + x, j * 16 + y, shade(b, (r() - 0.5) * 0.1));
        }
      }
      return { px: p, mw: 1, mh: 1, rough: 0.3 };
    }
    if (finish === 'listras') {
      const p = new Px(32, 32); // 1 m
      speckle(p, a, 5, 0.04);
      for (let x = 0; x < 32; x++) if (Math.floor(x / 8) % 2) for (let y = 0; y < 32; y++) p.set(x, y, shade(b, (r() - 0.5) * 0.04));
      for (const x of [8, 24]) p.rect(x, 0, 1, 32, shade(a, 0.14));
      return { px: p, mw: 1, mh: 1, rough: 0.9 };
    }
    if (finish === 'faixa') {
      const p = new Px(32, 128); // 1 m x 4 m; a faixa de baixo vai até 1,1 m
      speckle(p, a, 9, 0.035);
      for (let y = 128 - 35; y < 128; y++) for (let x = 0; x < 32; x++) p.set(x, y, shade(b, (r() - 0.5) * 0.04));
      for (let x = 0; x < 32; x += 16) { p.rect(x, 128 - 35, 1, 35, shade(b, -0.16)); p.rect(x + 1, 128 - 35, 1, 35, shade(b, 0.12)); }
      p.rect(0, 128 - 38, 32, 3, shade(b, 0.2)); p.rect(0, 128 - 35, 32, 1, shade(b, -0.28));
      return { px: p, mw: 1, mh: 4, rough: 0.88 };
    }
    const p = new Px(64, 64); // lisa, 2 m
    speckle(p, a, 9, 0.035);
    return { px: p, mw: 2, mh: 2, rough: 0.9 };
  });
}

export function floorSurface(paint: FloorPaint): Surface {
  const { finish, color, color2 } = paint, ready = tiled(paint.tile, 0.8);
  if (ready) return ready;
  return cached(`f|${finish}|${color}|${color2}`, () => {
    const a = rgb(color), b = rgb(color2), r = rng(21);
    if (finish === 'madeira') {
      const p = new Px(192, 128); // 6 m x 4 m, tábuas de 25 cm
      for (let row = 0; row < 16; row++) {
        let x = Math.floor(r() * 40);
        const end = x + 192;
        while (x < end) {
          const len = Math.min(end - x, 40 + Math.floor(r() * 36));
          const c = shade(r() < 0.22 ? b : a, (r() - 0.5) * 0.2);
          p.rect(x, row * 8, len, 8, c);
          for (let k = 0; k < len / 5; k++) p.rect(x + Math.floor(r() * len), row * 8 + 1 + Math.floor(r() * 6), 3 + Math.floor(r() * 9), 1, shade(c, r() < 0.6 ? -0.07 : 0.06));
          p.rect(x, row * 8, len, 1, shade(c, 0.1));
          p.rect(x, row * 8 + 7, len, 1, shade(b, -0.3));
          p.rect(x, row * 8, 1, 8, shade(b, -0.26));
          x += len;
        }
      }
      return { px: p, mw: 6, mh: 4, rough: 0.62 };
    }
    if (finish === 'porcelanato') {
      const p = new Px(128, 128); // 4 m, placas de 1 m
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const c = shade(a, (r() - 0.5) * 0.06);
        p.rect(i * 32, j * 32, 32, 32, c);
        let vx = r() * 32, vy = 0;
        for (let k = 0; k < 30; k++) { p.set(i * 32 + (Math.floor(vx) % 32), j * 32 + Math.min(30, Math.floor(vy)), shade(c, -0.06)); vx = (vx + r() * 2 + 32) % 32; vy += 1; }
        p.rect(i * 32, j * 32, 32, 1, b); p.rect(i * 32, j * 32, 1, 32, b);
        p.rect(i * 32 + 1, j * 32 + 1, 30, 1, shade(c, 0.3));
      }
      return { px: p, mw: 4, mh: 4, rough: 0.28 };
    }
    if (finish === 'carpete') {
      const p = new Px(64, 64); // 2 m
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) p.set(x, y, shade(r() < 0.14 ? b : a, (r() - 0.5) * 0.12 + ((x + y) % 2 ? 0.03 : -0.03)));
      for (const s of [0, 32]) { p.rect(s, 0, 1, 64, shade(a, -0.14)); p.rect(0, s, 64, 1, shade(a, -0.14)); }
      return { px: p, mw: 2, mh: 2, rough: 1 };
    }
    if (finish === 'xadrez') {
      const p = new Px(64, 64); // 2 m, peças de 50 cm
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const c = shade((i + j) % 2 ? b : a, (r() - 0.5) * 0.06);
        p.rect(i * 16, j * 16, 16, 16, c);
        p.rect(i * 16, j * 16, 16, 1, shade(c, 0.2)); p.rect(i * 16, j * 16 + 15, 16, 1, shade(c, -0.12));
      }
      return { px: p, mw: 2, mh: 2, rough: 0.35 };
    }
    if (finish === 'neon') {
      const p = new Px(64, 64), g = new Px(64, 64); // 2 m
      speckle(p, a, 4, 0.08);
      g.rect(0, 0, 64, 64, [0, 0, 0]);
      for (const s of [0, 32]) { for (const q of [p, g]) { q.rect(s, 0, 1, 64, b); q.rect(0, s, 64, 1, b); } }
      return { px: p, glow: g, mw: 2, mh: 2, rough: 0.32 };
    }
    const p = new Px(128, 128); // cimento queimado, 4 m
    speckle(p, a, 13, 0.05);
    for (let k = 0; k < 60; k++) {
      const c = shade(r() < 0.3 ? b : a, (r() - 0.5) * 0.12), x = r() * 128, y = r() * 128;
      for (let i = 0; i < 30; i++) p.set(Math.floor(x + (r() - 0.5) * 26), Math.floor(y + (r() - 0.5) * 14), c);
    }
    return { px: p, mw: 4, mh: 4, rough: 0.5 };
  });
}

/** Veio claro que multiplica a cor da madeira dos móveis. */
export function grainTexture(): THREE.Texture {
  const p = new Px(32, 32), r = rng(2);
  for (let y = 0; y < 32; y++) { const line = (r() - 0.5) * 0.1; for (let x = 0; x < 32; x++) p.set(x, y, shade([238, 236, 232], -0.03 + line * 0.7)); }
  for (let k = 0; k < 26; k++) p.rect(Math.floor(r() * 32), Math.floor(r() * 32), 4 + Math.floor(r() * 12), 1, shade([238, 236, 232], -0.13));
  return pixelTexture(p.canvas(), true);
}
export function weaveTexture(): THREE.Texture {
  const p = new Px(16, 16), r = rng(6);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, shade([240, 238, 236], ((x + y) % 2 ? -0.02 : -0.09) + (r() - 0.5) * 0.05));
  return pixelTexture(p.canvas(), true);
}

export type ScreenKind = 'code' | 'chart' | 'chat' | 'arcade';
export function screenCanvas(kind: ScreenKind): HTMLCanvasElement {
  const p = new Px(64, 36), r = rng(kind.length * 31 + 5);
  const bg: RGB = kind === 'arcade' ? [18, 10, 40] : [17, 24, 42];
  p.rect(0, 0, 64, 36, bg);
  const cols: RGB[] = [[124, 200, 255], [79, 209, 139], [255, 181, 71], [214, 130, 255], [150, 165, 200]];
  if (kind === 'code') {
    p.rect(0, 0, 64, 3, [36, 48, 78]); p.rect(0, 3, 12, 33, [22, 31, 54]);
    for (let y = 5; y < 35; y += 2) {
      let x = 15 + Math.floor(r() * 4) * 3;
      p.rect(2, y, 4 + Math.floor(r() * 5), 1, [70, 86, 124]);
      while (x < 56 && r() > 0.2) { const l = 3 + Math.floor(r() * 9); p.rect(x, y, l, 1, cols[Math.floor(r() * 5)]); x += l + 2; }
    }
  } else if (kind === 'chart') {
    p.rect(3, 3, 22, 2, [200, 214, 240]);
    for (let i = 0; i < 8; i++) { const h = 5 + Math.floor(r() * 9) + i; p.rect(4 + i * 5, 32 - h, 3, h, cols[i % 3 === 2 ? 1 : 0]); }
    p.rect(3, 32, 40, 1, [80, 98, 140]);
    for (let y = 8; y < 32; y += 5) { p.rect(48, y, 12, 1, [150, 165, 200]); p.rect(48, y + 2, 4 + Math.floor(r() * 8), 1, cols[2]); }
  } else if (kind === 'chat') {
    for (let y = 3, i = 0; y < 31; y += 7, i++) { const w = 22 + Math.floor(r() * 16), x = i % 2 ? 61 - w : 3; p.rect(x, y, w, 5, i % 2 ? [44, 86, 150] : [44, 54, 84]); p.rect(x + 2, y + 2, w - 7, 1, [205, 218, 245]); }
  } else {
    for (let i = 0; i < 26; i++) p.set(Math.floor(r() * 64), Math.floor(r() * 36), [160, 150, 210]);
    const inv = ['0100010', '0011100', '0110110', '1111111', '1010101'];
    for (let k = 0; k < 6; k++) inv.forEach((row, y) => [...row].forEach((c, x) => { if (c === '1') p.set(6 + (k % 3) * 18 + x, 5 + Math.floor(k / 3) * 9 + y, cols[k % 4]); }));
    p.rect(29, 31, 7, 2, [79, 209, 139]); p.rect(32, 29, 1, 2, [79, 209, 139]); p.rect(32, 24, 1, 3, [255, 240, 150]);
  }
  return p.canvas();
}

/** Vista da janela: skyline em pixel art para cada horário. */
export function skylineCanvas(time: TimeOfDay): HTMLCanvasElement {
  const W = 112, H = 60, p = new Px(W, H), r = rng(77);
  const bands: Record<TimeOfDay, RGB[]> = {
    day: [[98, 172, 232], [124, 190, 240], [156, 208, 244], [190, 224, 246], [220, 236, 246]],
    dusk: [[78, 62, 128], [140, 80, 142], [212, 104, 122], [246, 146, 98], [255, 196, 122]],
    night: [[12, 14, 38], [18, 22, 54], [26, 32, 72], [38, 44, 92], [56, 56, 112]],
  };
  const b = bands[time];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = (y / H) * 4.6, i = Math.min(4, Math.floor(f));
    const dither = f - i > 0.72 && (x + y) % 2 === 0 ? 1 : 0;
    p.set(x, y, b[Math.min(4, i + dither)]);
  }
  if (time === 'night') { for (let i = 0; i < 40; i++) p.set(Math.floor(r() * W), Math.floor(r() * 26), [210, 220, 255]); p.rect(88, 7, 6, 6, [240, 240, 214]); p.rect(86, 8, 1, 4, [240, 240, 214]); p.rect(94, 8, 1, 4, [240, 240, 214]); }
  else for (let k = 0; k < 4; k++) { const x = Math.floor(r() * W), y = 6 + Math.floor(r() * 14), c: RGB = time === 'day' ? [246, 250, 252] : [255, 190, 150]; p.rect(x, y, 16, 2, c); p.rect(x + 4, y - 2, 8, 2, c); }
  const far: RGB = time === 'day' ? [142, 180, 210] : time === 'dusk' ? [128, 72, 118] : [30, 34, 72];
  const near: RGB = time === 'day' ? [84, 122, 158] : time === 'dusk' ? [66, 42, 84] : [15, 17, 40];
  const lit: RGB = time === 'day' ? [186, 214, 232] : [255, 208, 110];
  for (const [col, base, step] of [[far, 20, 9], [near, 12, 13]] as [RGB, number, number][]) {
    for (let x = 0; x < W; x += step) {
      const h = base + Math.floor(r() * 18), w = step - 1 + Math.floor(r() * 2);
      p.rect(x, H - h, Math.min(w, W - x), h, col);
      if (col === near) for (let yy = H - h + 2; yy < H; yy += 3) for (let xx = x + 2; xx < Math.min(x + w - 2, W); xx += 3) if (r() < (time === 'day' ? 0.45 : 0.55)) p.set(xx, yy, lit);
    }
  }
  return p.canvas();
}

export const mixHex = (hex: string, f: number): string => {
  const c = shade(rgb(hex), f);
  return `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
};
