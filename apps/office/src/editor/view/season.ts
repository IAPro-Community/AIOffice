// Desenho dos cenários de época: enfeites no lugar das plantas, festão no alto das paredes, tapete e vista da janela.
// Tudo em código e só na tela. As regras (qual cenário, o que troca de lugar) estão em model/season.ts.
import * as THREE from 'three';
import type { TimeOfDay } from '../model/scene.ts';
import type { Prop, Season } from '../model/season.ts';
import { Kit, type Bucket, type PartOpts } from './kit.ts';
import { mixHex, pixelTexture, rng, skylineCanvas } from './textures.ts';

export type Themed = Exclude<Season, 'none'>;
/** Cores que o cenário empresta à cena. */
export const TINTS: Record<Themed, { wall: string; trim: string; rug: string; light: string; leaf: string }> = {
  christmas: { wall: '#ffe3b4', trim: '#4e7756', rug: '#a93649', light: '#ffd58b', leaf: '#347653' },
  halloween: { wall: '#bc97d1', trim: '#725486', rug: '#60416f', light: '#d8a5ed', leaf: '#584068' },
  garden: { wall: '#d4e7c4', trim: '#4f7951', rug: '#557b53', light: '#f2d080', leaf: '#4e8a5b' },
  aurora: { wall: '#b9d9e2', trim: '#4f8393', rug: '#31596c', light: '#83d8d2', leaf: '#526f9b' },
  sunset: { wall: '#f2c5a5', trim: '#a75749', rug: '#b85c4d', light: '#ffc56e', leaf: '#9c6950' },
  'new-year': { wall: '#c5d2e5', trim: '#9a7544', rug: '#344b70', light: '#ffe39a', leaf: '#b58152' },
  carnival: { wall: '#edc9e4', trim: '#9f4d8b', rug: '#a74379', light: '#ffe383', leaf: '#458460' },
  easter: { wall: '#e2d6ee', trim: '#8272a7', rug: '#b984b8', light: '#ffe39a', leaf: '#70a06e' },
  valentine: { wall: '#f1c8d0', trim: '#a74d67', rug: '#a74761', light: '#ffe1aa', leaf: '#71936b' },
  'festa-junina': { wall: '#f0d6a6', trim: '#9c5942', rug: '#985c43', light: '#ffdc82', leaf: '#688249' },
  independence: { wall: '#cfe2c1', trim: '#3a7650', rug: '#397852', light: '#f4d45f', leaf: '#2f8150' },
};
/** Cores que se repetem em bandeirinhas, flores e ovos. */
const GAY: Record<Themed, readonly string[]> = {
  christmas: ['#d8b14f', '#a93649', '#f4ead2'], halloween: ['#eea24d', '#d8a5ed'], garden: ['#f4a3ad', '#ffe28b', '#f7f3ea'], aurora: ['#83d8d2', '#9c9de0', '#d7f0dc'],
  sunset: ['#ffc56e', '#a75749'], 'new-year': ['#ffe39a', '#fc877e', '#7dd5c0'], carnival: ['#f2cc58', '#6eb89a', '#d9678d'], easter: ['#f3d46f', '#b984b8', '#8fc7b0'],
  valentine: ['#d96c83', '#f7c6cf'], 'festa-junina': ['#e15c4d', '#f1cb59', '#497aa0'], independence: ['#2f8150', '#f4d45f', '#4579a7'],
};

// ------------------------------------------------------------ formas

const shapeOf = (pts: readonly (readonly [number, number])[]): THREE.Shape => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const star = (r: number, points = 5, inner = 0.45): THREE.Shape => shapeOf(Array.from({ length: points * 2 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / points, k = i % 2 ? r * inner : r; return [Math.cos(a) * k, Math.sin(a) * k] as const; }));
const heart = (r: number): THREE.Shape => shapeOf(Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return [(16 * Math.sin(a) ** 3 * r) / 17, ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * r) / 17] as const; }));
/** Meia silhueta de morcego, espelhada. */
const HALF_BAT: readonly (readonly [number, number])[] = [[0.05, 0.2], [0.13, 0.32], [0.16, 0.14], [0.5, 0.34], [1, 0.2], [0.82, -0.12], [0.6, 0], [0.42, -0.2], [0.22, -0.06], [0, -0.32]];
const bat = (r: number): THREE.Shape => shapeOf([...HALF_BAT, ...HALF_BAT.slice(0, -1).reverse().map(([x, y]) => [-x, y] as const)].map(([x, y]) => [x * r, y * r] as const));
const cut = (s: THREE.Shape, depth = 0.02): THREE.BufferGeometry => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -depth / 2);
const egg = (k: Kit, r: number, x: number, y: number, z: number, color: string, band: string): void => {
  k.add(new THREE.SphereGeometry(r, 10, 7).scale(1, 1.35, 1), x, y, z, color);
  k.add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, r * 0.34, 10), x, y, z, band);
};
const bloom = (k: Kit, r: number, x: number, y: number, z: number, color: string, eye: string, up = 1): void => {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.add(new THREE.SphereGeometry(r * 0.55, 7, 5), x + Math.cos(a) * r * 0.62, y + (up ? 0 : Math.sin(a) * r * 0.62), z + (up ? Math.sin(a) * r * 0.62 : 0), color); }
  k.add(new THREE.SphereGeometry(r * 0.42, 7, 5), x, y + (up ? r * 0.28 : 0), z + (up ? 0 : r * 0.3), eye);
};
const crystal = (k: Kit, r: number, h: number, x: number, y: number, z: number, color: string, o: PartOpts = {}): void => {
  k.add(new THREE.CylinderGeometry(0, r, h * 0.45, 5), x, y + h * 0.775, z, color, { m: 'glow', ...o });
  k.add(new THREE.CylinderGeometry(r, r * 0.7, h * 0.55, 5), x, y + h * 0.275, z, mixHex(color, -0.16), { m: 'glow', ...o });
};
const pumpkin = (k: Kit, r: number, y = 0): void => {
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add(new THREE.SphereGeometry(r * 0.56, 10, 8).scale(1, 1.32, 1), Math.cos(a) * r * 0.5, y + r * 0.74, Math.sin(a) * r * 0.5, i % 2 ? '#e2782c' : '#d2691f'); }
  k.cyl(r * 0.08, r * 0.14, r * 0.42, 0, y + r * 1.38, 0, '#4e6b35', { seg: 6, rz: 0.16 });
  // Cara dos dois lados: vista de qualquer canto da sala.
  for (const s of [1, -1]) {
    const face = (sh: THREE.Shape, x: number, up: number): void => { k.add(cut(sh, 0.03), x, y + r * up, s * r * 1.03, '#ffd878', { m: 'glow', k: 1.5 }); };
    const eye = shapeOf([[-0.15 * r, -0.1 * r], [0.15 * r, -0.1 * r], [0, 0.17 * r]]);
    face(eye, -0.3 * r, 0.95); face(eye, 0.3 * r, 0.95);
    face(shapeOf([[-0.46, 0.1], [-0.28, 0], [-0.14, 0.07], [0, 0], [0.14, 0.07], [0.28, 0], [0.46, 0.1], [0.24, -0.17], [-0.24, -0.17]].map(([a, b]) => [a * r, b * r] as const)), 0, 0.56);
  }
};
const pot = (k: Kit, r: number, h: number, color: string): void => { k.cyl(r, r * 0.78, h, 0, 0, 0, color); k.cyl(r * 0.92, r * 0.92, 0.02, 0, h - 0.012, 0, '#4a3527'); };

// ------------------------------------------------------------ enfeites no lugar das plantas

const props = new Map<string, Map<Bucket, THREE.BufferGeometry>>();
/** Mesmas medidas da planta que sai: grande no chão, pequeno em cima da mesa. */
export function propGeometry(prop: Prop, big: boolean, season: Themed): Map<Bucket, THREE.BufferGeometry> {
  const key = `${prop}|${big}|${season}`, had = props.get(key);
  if (had) return had;
  const k = new Kit(), t = TINTS[season], gay = GAY[season];
  if (prop === 'tree') {
    pot(k, 0.2, 0.22, t.rug); k.cyl(0.05, 0.06, 0.2, 0, 0.2, 0, '#6b4a31', { seg: 8 });
    [[0.47, 0.6, 0.32], [0.4, 0.56, 0.62], [0.31, 0.5, 0.94], [0.21, 0.42, 1.24]].forEach(([r, h, y], i) => k.cyl(0.02, r, h, 0, y, 0, i % 2 ? '#3d8560' : t.leaf, { seg: 10 }));
    const r = rng(4);
    for (let i = 0; i < 26; i++) {
      const y = 0.4 + (i / 26) * 1.05, a = i * 2.4 + r() * 0.5, lvl = y < 0.62 ? [0.47, 0.6, 0.32] : y < 0.94 ? [0.4, 0.56, 0.62] : y < 1.24 ? [0.31, 0.5, 0.94] : [0.21, 0.42, 1.24], d = lvl[0] * (1 - (y - lvl[2]) / lvl[1]) + 0.015;
      if (i % 2) k.add(new THREE.SphereGeometry(0.03, 7, 5), Math.cos(a) * d, y, Math.sin(a) * d, '#ffe7a3', { m: 'glow', k: 1.7 });
      else k.add(new THREE.SphereGeometry(0.045, 9, 7), Math.cos(a) * d, y, Math.sin(a) * d, gay[(i / 2) % 3]);
    }
    k.add(cut(star(0.13), 0.04), 0, 1.72, 0, '#ffdf7a', { m: 'glow', k: 1.5 });
  } else if (prop === 'gift') {
    k.box(0.24, 0.17, 0.24, 0, 0, 0, t.rug, { r: 0.008 }); k.box(0.26, 0.045, 0.26, 0, 0.16, 0, mixHex(t.rug, 0.14), { r: 0.008 });
    k.box(0.045, 0.21, 0.264, 0, 0, 0, '#f4d98f', { r: 0 }); k.box(0.264, 0.21, 0.045, 0, 0, 0, '#f4d98f', { r: 0 });
    for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.04, 0.013, 6, 12), s * 0.045, 0.235, 0, '#f4d98f', { rz: s * 0.5 });
  } else if (prop === 'pumpkin') { pumpkin(k, big ? 0.38 : 0.12); if (big) k.add(new THREE.TorusGeometry(0.4, 0.03, 6, 18).rotateX(Math.PI / 2), 0, 0.03, 0, '#4e6b35'); }
  else if (prop === 'ghost') {
    const c = '#f2eefc', g = { m: 'glow' as const, k: 0.92 };
    k.add(new THREE.SphereGeometry(0.3, 16, 12), 0, 1.12, 0, c, g); k.cyl(0.3, 0.36, 0.72, 0, 0.4, 0, c, g);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.add(new THREE.SphereGeometry(0.13, 9, 7), Math.cos(a) * 0.23, 0.4, Math.sin(a) * 0.23, '#ddd3ee', g); }
    for (const s of [1, -1]) { for (const x of [-0.1, 0.1]) k.add(new THREE.SphereGeometry(0.042, 8, 6).scale(1, 1.5, 0.6), x, 1.16, s * 0.275, '#33234a'); k.add(new THREE.SphereGeometry(0.045, 8, 6).scale(1, 1.3, 0.6), 0, 1.0, s * 0.285, '#33234a'); }
    for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.09, 8, 6).scale(1.5, 0.8, 0.8), s * 0.34, 0.86, 0, c, { ...g, rz: s * 0.5 });
  } else if (prop === 'crystal') {
    const list = big ? [[0.13, 1.35, 0, 0, 0], [0.1, 0.95, 0.19, 0.06, -0.24], [0.09, 0.78, -0.18, 0.08, 0.26], [0.08, 0.6, 0.05, -0.2, 0], [0.07, 0.5, -0.05, 0.22, 0.08]] : [[0.04, 0.3, 0, 0, 0], [0.03, 0.2, 0.06, 0.02, -0.3], [0.028, 0.17, -0.055, 0.02, 0.3]];
    if (big) pot(k, 0.3, 0.2, t.rug); else k.cyl(0.1, 0.09, 0.035, 0, 0, 0, t.rug);
    list.forEach(([r, h, x, z, lean], i) => crystal(k, r, h, x, big ? 0.15 : 0.02, z, gay[i % 3], { rz: lean, k: 1.05 }));
  } else if (prop === 'star') {
    pot(k, big ? 0.22 : 0.08, big ? 0.3 : 0.08, t.rug); k.cyl(big ? 0.02 : 0.009, big ? 0.025 : 0.01, big ? 0.95 : 0.15, 0, big ? 0.28 : 0.07, 0, t.trim, { seg: 6 });
    k.add(cut(star(big ? 0.4 : 0.11, 8, 0.52), big ? 0.08 : 0.03), 0, big ? 1.42 : 0.27, 0, t.light, { m: 'glow', k: 1.35 });
    if (big) for (const s of [-1, 1]) { k.cyl(0.012, 0.012, 0.55, s * 0.1, 0.28, 0, t.trim, { seg: 5, rz: -s * 0.35 }); k.add(cut(star(0.13), 0.05), s * 0.3, 0.86, 0, gay[s > 0 ? 1 : 2], { m: 'glow', k: 1.2 }); }
  } else {
    // Vaso florido nas cores da festa.
    pot(k, big ? 0.24 : 0.1, big ? 0.36 : 0.13, t.rug);
    const r = rng(big ? 12 : 5), n = big ? 11 : 5, base = big ? 0.34 : 0.12;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = (big ? 0.31 : 0.075) * Math.sqrt((i + 0.4) / n), h = (big ? 0.95 : 0.13) * (1 - d * (big ? 1.1 : 2.4)) + r() * (big ? 0.16 : 0.03), x = Math.cos(a) * d, z = Math.sin(a) * d;
      k.cyl(big ? 0.014 : 0.006, big ? 0.018 : 0.007, h, x * 0.8, base, z * 0.8, t.leaf, { seg: 5, rz: -x * 0.5, rx: z * 0.5 });
      k.add(new THREE.SphereGeometry(big ? 0.11 : 0.032, 7, 5).scale(1, 0.45, 1), x * 0.9, base + h * 0.45, z * 0.9, i % 2 ? t.leaf : mixHex(t.leaf, 0.14));
      bloom(k, big ? 0.1 : 0.036, x, base + h, z, gay[i % gay.length], i % gay.length === 1 ? '#fff6dc' : '#ffe28b');
    }
  }
  const made = k.build(); props.set(key, made);
  return made;
}

// ------------------------------------------------------------ alto das paredes

/** Quanto do alto da parede o enfeite ocupa. O que passa disso empurra ele para o lado. */
export const TRIM_H = 0.4;
/**
 * Enfeite de um trecho de parede, de `x0` a `x1`. `s`: lado para onde ele sai da parede. `ends`: o trecho chega nos
 * cantos da sala, `mid`: é o trecho do meio (teia e morcego do Halloween aparecem uma vez só).
 */
export function garland(k: Kit, season: Themed, x0: number, x1: number, top: number, z: number, s: number, night: boolean, ends: readonly [boolean, boolean] = [false, false], mid = false): void {
  const t = TINTS[season], gay = GAY[season], L = x1 - x0, y = top - 0.1, zz = z + 0.055 * s, bulb = { m: 'glow' as const, k: night ? 2 : 1.25 };
  if (season === 'sunset') {
    for (const [h, up, c, m] of [[0.07, 0.07, t.trim, 'matte'], [0.035, 0.13, t.light, 'glow'], [0.025, 0.19, '#d97b5c', 'matte']] as const) k.box(L, h, 0.02, x0 + L / 2, top - up - h, z + 0.012 * s, c, { r: 0, m, k: m === 'glow' ? (night ? 1.5 : 1) : 1 });
    return;
  }
  // Vãos iguais: a corda desce no meio de cada um.
  const n = Math.max(1, Math.round(L / 1.25)), w = L / n, sag = 0.14 * Math.min(1, w / 1.1);
  const at = (u: number): [number, number] => { const f = u * n - Math.floor(u * n); return [x0 + L * u, y - sag * 4 * f * (1 - f)]; };
  const rope = (color: string, size: number, per: number): void => { for (let i = 0; i < n * per; i++) { const [ax, ay] = at(i / (n * per)), [bx, by] = at(Math.min(0.99999, (i + 1) / (n * per))), yy = (i + 1) % per ? by : y; k.box(Math.hypot(bx - ax, yy - ay) + size * 0.4, size, size, (ax + bx) / 2, (ay + yy) / 2 - size / 2, zz, color, { r: 0, rz: Math.atan2(yy - ay, bx - ax) }); } };
  const hang = (per: number, f: (x: number, y: number, i: number) => void): void => { for (let i = 0; i < n * per; i++) { const [x, yy] = at((i + 0.5) / (n * per)); f(x, yy, i); } };
  if (season === 'christmas') {
    rope(t.leaf, 0.075, 6);
    hang(7, (x, yy, i) => k.box(0.05, 0.11, 0.09, x, yy - 0.055, zz + 0.012 * s, i % 2 ? '#2c6446' : '#4a9068', { r: 0, rz: i % 2 ? 0.7 : -0.7 }));
    hang(4, (x, yy, i) => k.add(new THREE.SphereGeometry(0.034, 7, 5), x, yy - 0.055, zz + 0.05 * s, i % 2 ? '#fff0be' : '#f5d491', bulb));
    for (let i = 0; i <= n; i++) { const x = x0 + w * i; if (i && i < n) { for (const q of [-1, 1]) k.box(0.1, 0.075, 0.05, x + q * 0.065, y - 0.05, zz + 0.03 * s, t.rug, { r: 0, rz: q * 0.4 }); k.box(0.05, 0.05, 0.06, x, y - 0.045, zz + 0.035 * s, '#f4d98f', { r: 0 }); } }
  } else if (season === 'halloween') {
    rope('#33263d', 0.018, 5);
    hang(3, (x, yy, i) => { k.box(0.03, 0.03, 0.03, x, yy - 0.05, zz, '#33263d', { r: 0 }); k.add(new THREE.SphereGeometry(0.045, 8, 6), x, yy - 0.085, zz, i % 2 ? '#ffd78a' : '#eea24d', bulb); });
    for (const [on, x, q] of [[ends[0], x0, 1], [ends[1], x1, -1]] as const) if (on) web(k, x + 0.02 * q, top - 0.02, z + 0.02 * s, q);
    if (mid) k.add(cut(bat(0.36), 0.03), (x0 + x1) / 2, top - 0.36, z + 0.05 * s, '#3a2a4a');
  } else if (season === 'garden') {
    rope(mixHex(t.leaf, -0.12), 0.03, 6);
    hang(8, (x, yy, i) => k.add(new THREE.SphereGeometry(0.06, 6, 4).scale(1, 0.6, 0.5), x, yy - (i % 3) * 0.02, zz, i % 2 ? t.leaf : '#74a96f', { rz: i % 2 ? 0.6 : -0.6 }));
    hang(2, (x, yy) => bloom(k, 0.055, x, yy - 0.01, zz + 0.045 * s, '#f4a3ad', '#ffe28b', 0));
  } else if (season === 'aurora') {
    rope(t.trim, 0.02, 5);
    hang(4, (x, yy, i) => { const h = [0.2, 0.13, 0.17][i % 3]; k.add(new THREE.CylinderGeometry(0.035, 0, h, 5), x, yy - h / 2, zz, i % 2 ? '#d7f0dc' : '#83d8d2', { m: 'glow', k: night ? 1.4 : 1 }); });
  } else if (season === 'new-year') {
    rope(t.trim, 0.018, 5);
    hang(3, (x, yy, i) => k.add(cut(star(i % 3 ? 0.06 : 0.1)), x, yy - 0.07, zz, i % 3 ? gay[i % 3] : t.light, bulb));
  } else {
    rope(season === 'festa-junina' ? '#f4ead2' : t.trim, 0.016, 5);
    const flag = season === 'festa-junina' ? shapeOf([[-0.075, 0], [0.075, 0], [0.075, -0.19], [0, -0.13], [-0.075, -0.19]]) : season === 'independence' ? shapeOf([[-0.09, 0], [0.09, 0], [0.09, -0.13], [-0.09, -0.13]]) : season === 'carnival' ? shapeOf([[-0.085, 0], [0.085, 0], [0, -0.19]]) : null;
    hang(flag ? 6 : 4, (x, yy, i) => {
      if (flag) { k.add(cut(flag, 0.008), x, yy, zz, gay[i % 3]); if (season === 'independence' && i % 3 === 0) { k.add(cut(shapeOf([[-0.07, 0], [0, 0.048], [0.07, 0], [0, -0.048]]), 0.014), x, yy - 0.065, zz, '#f4d45f'); k.add(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 10).rotateX(Math.PI / 2), x, yy - 0.065, zz, '#4579a7'); } }
      else if (season === 'easter') egg(k, 0.05, x, yy - 0.09, zz, gay[i % 3], i % 3 ? '#f7f0dc' : '#b984b8');
      else k.add(cut(heart(i % 2 ? 0.065 : 0.09)), x, yy - 0.08, zz, gay[i % 2]);
    });
  }
}
/** Teia no canto do teto: fios saindo da quina e três voltas ligando eles. */
function web(k: Kit, x: number, y: number, z: number, q: number): void {
  const R = 0.62, arms = [0.06, 0.55, 1.02, 1.5], p = (a: number, r: number): [number, number] => [x + q * Math.cos(a) * r, y - Math.sin(a) * r];
  const line = ([ax, ay]: [number, number], [bx, by]: [number, number]): void => { k.box(Math.hypot(bx - ax, by - ay), 0.011, 0.008, (ax + bx) / 2, (ay + by) / 2 - 0.0055, z, '#d6bfdd', { r: 0, rz: Math.atan2(by - ay, bx - ax) }); };
  for (const a of arms) line([x, y], p(a, R));
  for (const r of [0.2, 0.36, 0.53]) for (let i = 1; i < arms.length; i++) line(p(arms[i - 1], r), p(arms[i], r));
}

const crowns = new Map<string, Map<Bucket, THREE.BufferGeometry>>();
/** Enfeite em cima do elevador, com o centro na origem e uns 32 cm de altura. */
export function crownGeometry(season: Themed): Map<Bucket, THREE.BufferGeometry> {
  const had = crowns.get(season);
  if (had) return had;
  const k = new Kit(), t = TINTS[season], gay = GAY[season];
  if (season === 'christmas') {
    k.add(new THREE.TorusGeometry(0.12, 0.042, 7, 18), 0, 0, 0.05, t.leaf);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.add(new THREE.SphereGeometry(0.02, 6, 5), Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.092, i % 2 ? '#ffe7a3' : '#d3525f', { m: 'glow', k: 1.3 }); }
    for (const q of [-1, 1]) k.box(0.1, 0.07, 0.04, q * 0.06, -0.16, 0.09, t.rug, { r: 0, rz: q * 0.4 });
  } else if (season === 'halloween') k.add(cut(bat(0.34), 0.04), 0, 0, 0.05, '#3a2a4a');
  else if (season === 'aurora') for (const [x, h] of [[-0.12, 0.2], [0, 0.32], [0.12, 0.2]]) crystal(k, 0.045, h, x, -0.15, 0.05, x ? '#9c9de0' : '#83d8d2');
  else if (season === 'new-year') k.add(cut(star(0.17, 8, 0.52), 0.04), 0, 0, 0.05, t.light, { m: 'glow', k: 1.3 });
  else if (season === 'sunset') { k.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24).rotateX(Math.PI / 2), 0, 0, 0.04, t.light, { m: 'glow' }); for (const [y, w] of [[-0.03, 0.31], [-0.08, 0.28]]) k.box(w, 0.018, 0.04, 0, y, 0.045, t.trim, { r: 0 }); }
  else if (season === 'easter') for (const [x, c] of [[-0.15, 1], [0, 0], [0.15, 2]]) egg(k, x ? 0.055 : 0.075, x, 0, 0.06, gay[c], x ? '#f7f0dc' : '#b984b8');
  else if (season === 'valentine') k.add(cut(heart(0.17), 0.05), 0, 0, 0.05, gay[0]);
  else { for (const [x, i] of [[-0.18, 1], [0.18, 2], [0, 0]]) bloom(k, x ? 0.07 : 0.1, x, 0, 0.06, gay[i % gay.length], i === 1 ? '#fff6dc' : '#ffe28b', 0); for (const q of [-1, 1]) k.add(new THREE.SphereGeometry(0.08, 7, 5).scale(1.5, 0.6, 0.4), q * 0.3, -0.02, 0.04, t.leaf, { rz: q * 0.4 }); }
  const made = k.build(); crowns.set(season, made);
  return made;
}

// ------------------------------------------------------------ tapete

/** Desenhos em grade: L cor clara, e as letras de cada um abaixo. */
const MOTIF: Record<Themed, { rows: readonly string[]; more?: Record<string, string> }> = {
  christmas: { rows: ['....L....', '.L..L..L.', '..L.L.L..', '...LLL...', 'LLLLLLLLL', '...LLL...', '..L.L.L..', '.L..L..L.', '....L....'] },
  halloween: { rows: ['...g...', '...g...', '.LLLLL.', 'LLxLxLL', 'LLLLLLL', 'LxLxLxL', '.LLLLL.'], more: { L: '#eea24d', g: '#7f9a5b', x: '#60416f' } },
  garden: { rows: ['...L...', '..LLL..', '.L.L.L.', 'LLLyLLL', '.L.L.L.', '..LLL..', '...L...'], more: { L: '#a8cf8f', y: '#f2d080' } },
  aurora: { rows: ['....L....', '....L....', '...LLL...', '..L.L.L..', 'LLLLLLLLL', '..L.L.L..', '...LLL...', '....L....', '....L....'] },
  sunset: { rows: ['....L....', '.L.....L.', '...LLL...', '..LLLLL..', '.LLLLLLL.', 'xxxxxxxxx', '..LLLLL..', '.........', '.xxxxxxx.'], more: { x: '#7d3b33' } },
  'new-year': { rows: ['.....L.....', '.a...L...a.', '..a..L..a..', '...a...a...', '...........', 'LLL..L..LLL', '...........', '...a...a...', '..a..L..a..', '.a...L...a.', '.....L.....'], more: { a: '#fc877e' } },
  carnival: { rows: ['L...a...b', '.........', '..b...L..', 'a........', '....L...a', '.b.......', '......b..', 'L..a.....', '.......L.'], more: { a: '#6eb89a', b: '#f7f0dc' } },
  easter: { rows: ['..LLL..', '.LLLLL.', '.LLLLL.', 'xLxLxLx', 'LxLxLxL', 'LLLLLLL', 'LLLLLLL', '.LLLLL.', '..LLL..'], more: { x: '#7d4f7e' } },
  valentine: { rows: ['.LL...LL.', 'LLLL.LLLL', 'LLLLLLLLL', 'LLLLLLLLL', '.LLLLLLL.', '..LLLLL..', '...LLL...', '....L....'] },
  'festa-junina': { rows: ['LLLLLLL', 'LaaaaaL', 'LaaaaaL', 'LaaaaaL', 'LaaLaaL', 'LaL.LaL', 'LL...LL'], more: { a: '#e15c4d' } },
  independence: { rows: ['ggggggggggg', 'gggggLggggg', 'gggLLLLLggg', 'gLLLbbbLLLg', 'gggLLLLLggg', 'gggggLggggg', 'ggggggggggg'], more: { g: '#7fc08c', b: '#4579a7' } },
};
const motifs = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material }>();
/** Desenho do cenário por cima do tapete: repetido no comprido, um só e grande no redondo. */
export function rugMotif(season: Themed, round: boolean): THREE.Mesh {
  const key = `${season}|${round}`;
  let e = motifs.get(key);
  if (!e) {
    const { rows, more = {} } = MOTIF[season], c = document.createElement('canvas'), W = round ? 27 : 98, H = round ? 27 : 62, g = c.getContext('2d')!;
    c.width = W; c.height = H;
    const draw = (cx: number, cy: number, k: number): void => { const x0 = Math.round(cx - (rows[0].length * k) / 2), y0 = Math.round(cy - (rows.length * k) / 2); rows.forEach((r, j) => [...r].forEach((q, i) => { if (q !== '.') { g.fillStyle = more[q] ?? TINTS[season].light; g.fillRect(x0 + i * k, y0 + j * k, k, k); } })); };
    if (round) draw(13.5, 13.5, 2); else for (let i = 0; i < 5; i++) draw(W * (i + 0.5) / 5, H / 2, i % 2 ? 1 : 2);
    e = { geo: (round ? new THREE.PlaneGeometry(1.35, 1.35) : new THREE.PlaneGeometry(2.94, 1.86)).rotateX(-Math.PI / 2), mat: new THREE.MeshStandardMaterial({ map: pixelTexture(c), transparent: true, alphaTest: 0.4, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }) };
    motifs.set(key, e);
  }
  const m = new THREE.Mesh(e.geo, e.mat); m.position.y = 0.027; m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------ vista da janela

const PARTY: Partial<Record<Themed, readonly string[]>> = { 'new-year': ['#ffe39a', '#fc877e', '#7dd5c0'], valentine: ['#f27d96', '#ffe0ad'], independence: ['#3d9a62', '#f4d45f', '#4e84ad'], 'festa-junina': ['#e15c4d', '#f1cb59', '#497aa0'], carnival: ['#f2cc58', '#6eb89a', '#d9678d'] };
/** Lá fora no cenário: neve, aurora, fogos, confete. `paint` redesenha no mesmo canvas. */
export class SkyView {
  readonly canvas: HTMLCanvasElement;
  readonly moves: boolean;
  private readonly base: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  constructor(readonly time: TimeOfDay, readonly season: Season) {
    this.base = skylineCanvas(time); this.canvas = document.createElement('canvas');
    this.canvas.width = this.base.width; this.canvas.height = this.base.height; this.g = this.canvas.getContext('2d')!;
    this.moves = season === 'christmas' || season === 'aurora' || (season !== 'none' && season in PARTY);
    this.paint(0);
  }
  paint(t: number): void {
    const { g, season, time } = this, W = this.canvas.width, H = this.canvas.height, r = rng(31), dot = (x: number, y: number, c: string, s = 1, h = s): void => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), s, h); };
    g.globalAlpha = 1; g.drawImage(this.base, 0, 0);
    if (season === 'christmas') {
      for (let i = 0; i < 70; i++) { const v = 5 + r() * 7, x = r() * W + Math.sin(t * 0.8 + i) * 2, y = (r() * H + t * v) % H; dot(((x % W) + W) % W, y, i % 3 ? '#ffffff' : '#dcebf7', i % 5 ? 1 : 2); }
      for (let x = 0; x < W; x++) dot(x, H - 3 - Math.round(1.5 + Math.sin(x * 0.21) * 1.5), '#f3f8fd', 1, 6);
    } else if (season === 'aurora') {
      if (time !== 'night') { g.globalAlpha = time === 'day' ? 0.45 : 0.6; g.fillStyle = '#1b2a56'; g.fillRect(0, 0, W, H); }
      g.globalAlpha = 0.85; for (let i = 0; i < 26; i++) dot(r() * W, r() * 26, '#eaf4ff');
      ['#71c8bc', '#9c9de0', '#c5e7c5'].forEach((c, k) => { for (let x = 0; x < W; x += 2) { const y = 7 + k * 6 + Math.sin(x * 0.07 + t * 0.35 + k * 1.7) * 4, h = 8 + Math.sin(x * 0.19 - t * 0.5 + k) * 3; g.globalAlpha = 0.5; dot(x, y, c, 2, h); g.globalAlpha = 0.22; dot(x, y + h, c, 2, h * 0.8); } });
      g.globalAlpha = 1;
    } else if (season === 'sunset') {
      for (let y = -11; y <= 11; y++) { const w = Math.round(Math.sqrt(132 - y * y)); if (y < 3 || y % 3) dot(56 - w, 25 + y, y < 0 ? '#ffe08a' : '#ffbe62', w * 2, 1); }
      const s = rng(3); for (let i = 0; i < 5; i++) dot(s() * W, 12 + s() * 20, '#f08a5c', 14, 1);
    } else if (season === 'easter') {
      for (let i = 0; i < 6; i++) { const x = 6 + i * 18 + r() * 6, y = H - 9 - r() * 4, c = ['#f3d46f', '#b984b8', '#8fc7b0'][i % 3]; dot(x + 1, y - 2, c, 4, 1); dot(x, y - 1, c, 6, 6); dot(x + 1, y + 5, c, 4, 1); dot(x, y + 1, '#fff6e2', 6, 1); }
      for (let x = 0; x < W; x += 3) dot(x, H - 4 - Math.round(r() * 2), '#7fb072', 3, 6);
    } else if (season !== 'none') {
      const colors = PARTY[season as Themed];
      if (!colors) return;
      if (season === 'new-year' || season === 'independence') for (let k = 0; k < 4; k++) {
        // Cada fogo abre, cresce e apaga, em lugar diferente a cada vez.
        const life = 2.6, p = t / life + k * 0.27, f = p % 1, s = rng(Math.floor(p) * 13 + k * 7 + 1), cx = 10 + s() * (W - 20), cy = 7 + s() * 17, c = colors[Math.floor(s() * colors.length)];
        g.globalAlpha = f > 0.7 ? (1 - f) / 0.3 : 1;
        for (let a = 0; a < 12; a++) for (const q of [1, 0.6]) { const an = (a / 12) * Math.PI * 2, d = 10 * Math.sqrt(f) * q; dot(cx + Math.cos(an) * d, cy + Math.sin(an) * d + f * f * 3, q === 1 ? c : '#fff6dc'); }
      }
      g.globalAlpha = 1;
      if (season !== 'independence') for (let i = 0; i < 46; i++) { const v = 3 + r() * 5, x = r() * W + Math.sin(t + i) * 2, y = (r() * H + t * v) % H; dot(((x % W) + W) % W, y, colors[i % colors.length], i % 2 ? 1 : 2, i % 2 ? 2 : 1); }
      if (season === 'festa-junina') for (let row = 0; row < 2; row++) for (let i = 0; i < 14; i++) { const x = i * 8 + row * 4, y = 4 + row * 12 + Math.round(Math.sin((i / 13) * Math.PI) * 4); dot(x, y, '#f4ead2', 8, 1); dot(x + 1, y + 1, colors[(i + row) % 3], 5, 4); dot(x + 1, y + 5, colors[(i + row) % 3], 2, 2); dot(x + 4, y + 5, colors[(i + row) % 3], 2, 2); }
    }
  }
}
