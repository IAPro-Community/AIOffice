// Modelos dos móveis, feitos por código. Frente = +z, centro da área em (0, 0), chão em y = 0.
import type { Palette } from '../model/scene.ts';
import type { Bucket } from './kit.ts';
import { Kit } from './kit.ts';
import { mixHex, rng } from './textures.ts';
import type { BufferGeometry } from 'three';

type Build = (k: Kit, p: Palette, variant: string) => void;
const DARK = '#23252c', STEEL = '#9aa0ab', WHITE = '#f3f1ea', LEAF = '#4f9a4c', LEAF2 = '#3c7f45', LEAF3 = '#74b85a', SOIL = '#4b3527';

function legs(k: Kit, w: number, d: number, h: number, c: string, t = 0.06): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(t, h, t, x * (w / 2 - t), 0, z * (d / 2 - t), c, { m: 'metal', r: 0.01 });
}
function monitor(k: Kit, x: number, y: number, z: number, screen: 'code' | 'chart' | 'chat', ry = 0, w = 0.72): void {
  const h = w * 0.58;
  k.box(0.26, 0.02, 0.18, x, y, z, DARK, { m: 'metal', r: 0.008 });
  k.box(0.05, 0.18, 0.04, x, y, z - 0.03, DARK, { m: 'metal', r: 0 });
  k.box(w, h, 0.045, x, y + 0.13, z, DARK, { r: 0.015, ry });
  k.pane(w - 0.05, h - 0.05, x + Math.sin(ry) * 0.025, y + 0.13 + h / 2, z + Math.cos(ry) * 0.025, '#ffffff', { m: `screen:${screen}`, ry, k: 1.25 });
}
function computer(k: Kit, v: string, y: number, z: number): void {
  if (v === 'clean') return;
  if (v === 'note') {
    k.box(0.5, 0.025, 0.34, 0, y, z + 0.32, STEEL, { m: 'metal', r: 0.008 });
    k.box(0.42, 0.006, 0.15, 0, y + 0.025, z + 0.27, DARK, { r: 0 });
    k.box(0.5, 0.33, 0.02, 0, y + 0.02, z + 0.1, STEEL, { m: 'metal', r: 0.008, rx: -0.22 });
    k.pane(0.46, 0.28, 0, y + 0.188, z + 0.113, '#ffffff', { m: 'screen:chat', rx: -0.22, k: 1.25 });
    return;
  }
  if (v === 'dual') { monitor(k, -0.38, y, z + 0.03, 'code', 0.14); monitor(k, 0.38, y, z + 0.03, 'chart', -0.14); }
  else monitor(k, 0, y, z, 'code', 0, 0.86);
  k.box(0.5, 0.025, 0.17, 0, y, z + 0.44, '#dfe2e8', { r: 0.008 });
  k.box(0.46, 0.008, 0.13, 0, y + 0.024, z + 0.44, '#b9becb', { r: 0 });
  k.box(0.07, 0.03, 0.11, 0.38, y, z + 0.44, '#dfe2e8', { r: 0.012 });
}
function desk(k: Kit, p: Palette, v: string, h: number): void {
  k.box(1.94, 0.06, 0.94, 0, h - 0.06, 0, p.wood, { m: 'wood' });
  for (const x of [-0.86, 0.86]) {
    k.box(0.07, h - 0.06, 0.07, x, 0, -0.36, p.metal, { m: 'metal', r: 0.01 });
    k.box(0.07, h - 0.06, 0.07, x, 0, 0.36, p.metal, { m: 'metal', r: 0.01 });
    k.box(0.07, 0.05, 0.72, x, 0.04, 0, p.metal, { m: 'metal', r: 0.01 });
  }
  k.box(1.66, 0.3, 0.03, 0, h - 0.4, -0.36, mixHex(p.metal, 0.06), { r: 0.005 });
  computer(k, v, h, -0.22);
}
function sofa(k: Kit, p: Palette, seats: number, w: number): void {
  const c = p.fabric, soft = mixHex(c, 0.09), deep = mixHex(c, -0.16), inner = w - 0.44;
  k.box(w - 0.04, 0.22, 0.84, 0, 0.1, -0.03, deep, { m: 'fabric', r: 0.05 });
  k.box(w - 0.04, 0.56, 0.24, 0, 0.26, -0.33, c, { m: 'fabric', r: 0.09 });
  for (const x of [-1, 1]) k.box(0.22, 0.42, 0.86, x * (w / 2 - 0.13), 0.14, -0.02, c, { m: 'fabric', r: 0.08 });
  for (let i = 0; i < seats; i++) {
    const cw = inner / seats, x = -inner / 2 + cw * (i + 0.5);
    k.box(cw - 0.02, 0.18, 0.62, x, 0.3, 0.08, soft, { m: 'fabric', r: 0.07 });
    k.box(cw - 0.05, 0.34, 0.16, x, 0.46, -0.17, soft, { m: 'fabric', r: 0.07, rx: -0.14 });
  }
  k.box(0.32, 0.3, 0.13, -inner / 2 + 0.2, 0.48, 0.02, p.accent, { m: 'fabric', r: 0.06, rx: -0.35, ry: 0.35 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.025, 0.02, 0.11, x * (w / 2 - 0.15), 0, z * 0.32, p.wood, { m: 'wood', seg: 8 });
}
function leafBlade(k: Kit, x: number, y: number, z: number, yaw: number, tilt: number, len: number, wid: number, c: string): void {
  const dx = Math.sin(yaw) * Math.sin(tilt), dz = Math.cos(yaw) * Math.sin(tilt), dy = Math.cos(tilt);
  k.box(wid, len, 0.025, x + dx * len / 2, y + dy * len / 2 - len / 2, z + dz * len / 2, c, { r: 0.012, rx: tilt, ry: yaw });
}
const YXZ = (k: Kit, n: number, seed: number, y: number, len: number, wid: number, tilt: [number, number]): void => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) leafBlade(k, 0, y, 0, (i / n) * Math.PI * 2 + r() * 0.5, tilt[0] + r() * (tilt[1] - tilt[0]), len * (0.75 + r() * 0.4), wid, [LEAF, LEAF2, LEAF3][i % 3]);
};
function pot(k: Kit, r: number, h: number, c: string): void {
  k.cyl(r, r * 0.78, h, 0, 0, 0, c, { seg: 20 });
  k.cyl(r * 0.88, r * 0.88, 0.015, 0, h - 0.008, 0, SOIL, { seg: 20 });
}
function officeChair(k: Kit, p: Palette): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.box(0.05, 0.04, 0.28, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, DARK, { ry: a, r: 0.01 });
    k.ball(0.035, Math.sin(a) * 0.28, 0.035, Math.cos(a) * 0.28, '#14151a');
  }
  k.cyl(0.03, 0.03, 0.36, 0, 0.07, 0, STEEL, { m: 'metal', seg: 10 });
  k.box(0.54, 0.1, 0.52, 0, 0.42, 0.02, p.fabric, { m: 'fabric', r: 0.05 });
  k.box(0.08, 0.34, 0.05, 0, 0.4, -0.27, DARK, { r: 0.01 });
  k.box(0.5, 0.56, 0.08, 0, 0.62, -0.25, p.fabric, { m: 'fabric', r: 0.045, rx: -0.08 });
  for (const x of [-0.29, 0.29]) { k.box(0.04, 0.2, 0.05, x, 0.47, 0, DARK, { r: 0.01 }); k.box(0.07, 0.035, 0.26, x, 0.66, 0.02, DARK, { r: 0.012 }); }
}
function frame(k: Kit, w: number, h: number, c: string, t = 0.06, depth = 0.08, m: Bucket = 'metal'): void {
  k.box(w, t, depth, 0, h / 2 - t, depth / 2, c, { m, r: 0.01 });
  k.box(w, t, depth, 0, -h / 2, depth / 2, c, { m, r: 0.01 });
  for (const x of [-1, 1]) k.box(t, h, depth, x * (w / 2 - t / 2), -h / 2, depth / 2, c, { m, r: 0.01 });
}
function windowModel(k: Kit, p: Palette, w: number, h: number, bars: number): void {
  k.pane(w - 0.06, h - 0.06, 0, 0, 0.012, '#ffffff', { m: 'sky' });
  frame(k, w, h, p.metal, 0.07, 0.07);
  for (let i = 1; i < bars; i++) k.box(0.05, h, 0.06, -w / 2 + (w / bars) * i, -h / 2, 0.03, p.metal, { m: 'metal', r: 0.008 });
  k.box(w + 0.1, 0.05, 0.18, 0, -h / 2 - 0.05, 0.09, mixHex(p.metal, 0.1), { m: 'metal', r: 0.012 });
}
function counter(k: Kit, p: Palette): void {
  k.box(1.98, 0.08, 0.86, 0, 0, -0.03, DARK, { r: 0 });
  k.box(1.98, 0.76, 0.92, 0, 0.08, -0.02, p.wood, { m: 'wood', r: 0.015 });
  for (const x of [-0.66, 0, 0.66]) { k.box(0.63, 0.7, 0.02, x, 0.11, 0.445, mixHex(p.wood, 0.07), { m: 'wood', r: 0.008 }); k.box(0.2, 0.02, 0.03, x, 0.72, 0.465, STEEL, { m: 'metal', r: 0 }); }
  k.box(2, 0.07, 1, 0, 0.85, 0, WHITE, { r: 0.012 });
}

const B: Record<string, Build> = {
  desk_standard: (k, p, v) => desk(k, p, v, 0.75),
  desk_standing: (k, p, v) => desk(k, p, v, 1.05),
  desk_l: (k, p, v) => {
    k.box(1.94, 0.06, 0.94, 0, 0.69, -0.5, p.wood, { m: 'wood' });
    k.box(0.9, 0.06, 1.0, -0.52, 0.69, 0.47, p.wood, { m: 'wood' });
    for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [0.9, -0.1], [-0.9, 0.9], [-0.14, 0.9]]) k.box(0.07, 0.69, 0.07, x, 0, z, p.metal, { m: 'metal', r: 0.01 });
    k.box(0.4, 0.55, 0.5, -0.62, 0.1, 0.62, mixHex(p.metal, 0.1), { m: 'metal' });
    computer(k, v, 0.75, -0.72);
  },
  chair_ergonomic: officeChair,
  chair_gamer: (k, p) => {
    officeChair(k, { ...p, fabric: '#26272f' });
    k.box(0.12, 0.62, 0.03, 0, 0.64, -0.2, p.accent, { m: 'fabric', r: 0.012, rx: -0.08 });
    for (const x of [-1, 1]) k.box(0.1, 0.46, 0.14, x * 0.24, 0.68, -0.2, p.accent, { m: 'fabric', r: 0.03, ry: -x * 0.35 });
    k.box(0.3, 0.16, 0.09, 0, 1.16, -0.29, '#26272f', { m: 'fabric', r: 0.04 });
  },
  drawer_pedestal: (k, p) => {
    k.box(0.44, 0.58, 0.9, 0, 0.04, -0.01, p.metal, { m: 'metal', r: 0.02 });
    for (let i = 0; i < 3; i++) { k.box(0.4, 0.165, 0.02, 0, 0.07 + i * 0.18, 0.445, mixHex(p.metal, 0.12), { m: 'metal', r: 0.006 }); k.box(0.14, 0.02, 0.03, 0, 0.17 + i * 0.18, 0.46, p.accent, { r: 0 }); }
  },
  reception_desk: (k, p) => {
    k.box(2.94, 0.95, 0.5, 0, 0.05, 0.2, p.wood, { m: 'wood', r: 0.03 });
    for (let i = 0; i < 18; i++) k.box(0.09, 0.86, 0.03, -1.36 + i * 0.16, 0.1, 0.455, mixHex(p.wood, -0.1), { m: 'wood', r: 0.008 });
    k.box(2.98, 0.06, 0.62, 0, 0.99, 0.18, WHITE, { r: 0.012 });
    k.box(2.8, 0.05, 0.42, 0, 0.7, -0.24, p.wood, { m: 'wood' });
    k.box(2.9, 0.03, 0.04, 0, 0.05, 0.47, p.accent, { m: 'glow', k: 1.8, r: 0 });
  },
  meeting_table_4: (k, p) => {
    k.cyl(0.72, 0.72, 0.06, 0, 0.69, 0, p.wood, { m: 'wood', seg: 40 });
    k.cyl(0.07, 0.07, 0.66, 0, 0.03, 0, p.metal, { m: 'metal' }); k.cyl(0.36, 0.4, 0.04, 0, 0, 0, p.metal, { m: 'metal', seg: 28 });
  },
  meeting_table_6: (k, p) => {
    k.box(2.92, 0.07, 1.4, 0, 0.68, 0, p.wood, { m: 'wood', r: 0.03 });
    for (const x of [-1, 1]) { k.box(0.1, 0.68, 0.9, x * 1.05, 0, 0, p.metal, { m: 'metal' }); }
    k.box(2.0, 0.06, 0.1, 0, 0.3, 0, p.metal, { m: 'metal' });
    k.box(0.5, 0.012, 0.24, 0, 0.75, 0, DARK, { r: 0 });
  },
  chair_meeting: (k, p) => {
    k.box(0.52, 0.08, 0.5, 0, 0.42, 0.02, p.fabric, { m: 'fabric', r: 0.04 });
    k.box(0.52, 0.42, 0.07, 0, 0.5, -0.24, p.fabric, { m: 'fabric', r: 0.035, rx: -0.14 });
    for (const x of [-1, 1]) { k.box(0.06, 0.22, 0.34, x * 0.26, 0.46, -0.08, p.fabric, { m: 'fabric', r: 0.028 }); for (const z of [-1, 1]) k.cyl(0.022, 0.016, 0.44, x * 0.2, 0, z * 0.19, p.wood, { m: 'wood', seg: 8, rx: z * 0.1, rz: -x * 0.1 }); }
  },
  sofa_2: (k, p) => sofa(k, p, 2, 1.96),
  sofa_3: (k, p) => sofa(k, p, 3, 2.96),
  armchair: (k, p) => {
    const c = p.accent;
    k.box(0.8, 0.2, 0.74, 0, 0.18, 0, mixHex(c, -0.14), { m: 'fabric', r: 0.06 });
    k.box(0.8, 0.62, 0.2, 0, 0.3, -0.3, c, { m: 'fabric', r: 0.09, rx: -0.1 });
    for (const x of [-1, 1]) k.box(0.17, 0.3, 0.68, x * 0.34, 0.3, 0.02, c, { m: 'fabric', r: 0.075 });
    k.box(0.52, 0.16, 0.54, 0, 0.34, 0.08, mixHex(c, 0.1), { m: 'fabric', r: 0.06 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.025, 0.018, 0.2, x * 0.3, 0, z * 0.28, p.wood, { m: 'wood', seg: 8 });
  },
  waiting_bench: (k, p) => {
    k.box(1.92, 0.05, 0.42, 0, 0.36, 0, p.metal, { m: 'metal', r: 0.01 });
    for (const x of [-1, 0, 1]) k.box(0.6, 0.09, 0.42, x * 0.635, 0.4, 0.01, p.fabric, { m: 'fabric' });
    for (const x of [-0.78, 0.78]) { k.box(0.05, 0.36, 0.05, x, 0, -0.14, p.metal, { m: 'metal', r: 0.008 }); k.box(0.05, 0.36, 0.05, x, 0, 0.14, p.metal, { m: 'metal', r: 0.008 }); k.box(0.05, 0.04, 0.36, x, 0.04, 0, p.metal, { m: 'metal', r: 0 }); }
  },
  beanbag: (k, p) => { k.ball(0.45, 0, 0.27, 0.04, p.accent, { m: 'fabric', sy: 0.62 }); k.ball(0.3, 0, 0.46, -0.16, mixHex(p.accent, 0.06), { m: 'fabric', sy: 0.85 }); },
  coffee_table: (k, p) => {
    k.box(1.34, 0.05, 0.8, 0, 0.35, 0, p.wood, { m: 'wood', r: 0.02 }); k.box(1.2, 0.03, 0.66, 0, 0.14, 0, mixHex(p.wood, -0.1), { m: 'wood' }); legs(k, 1.3, 0.76, 0.35, p.metal, 0.045);
    k.box(0.28, 0.03, 0.2, -0.3, 0.17, 0.05, p.accent, { r: 0 }); k.box(0.24, 0.03, 0.18, -0.29, 0.2, 0.05, WHITE, { r: 0, ry: 0.2 });
  },
  arcade_cabinet: (k, p) => {
    const c = p.accent;
    for (const x of [-1, 1]) { k.box(0.05, 0.95, 0.78, x * 0.36, 0, -0.03, c, { r: 0.02 }); k.box(0.05, 0.85, 0.52, x * 0.36, 0.93, -0.16, c, { r: 0.02 }); }
    k.box(0.68, 0.86, 0.6, 0, 0.04, -0.06, DARK); k.box(0.68, 0.08, 0.42, 0, 0.88, 0.12, '#3a3d49', { rx: 0.14 });
    k.box(0.68, 0.8, 0.3, 0, 0.95, -0.24, DARK);
    k.pane(0.58, 0.46, 0, 1.25, -0.065, '#ffffff', { m: 'screen:arcade', rx: -0.12, k: 1.4 });
    k.box(0.68, 0.2, 0.36, 0, 1.56, -0.14, p.fabric, { m: 'glow', k: 1.5 });
    k.ball(0.035, -0.18, 1.04, 0.14, '#ff5252'); k.cyl(0.012, 0.012, 0.1, -0.18, 0.94, 0.14, STEEL, { seg: 6 });
    for (let i = 0; i < 3; i++) k.cyl(0.028, 0.028, 0.03, 0.04 + i * 0.09, 0.955, 0.14, ['#ffd23f', '#4fd18b', '#7cc8ff'][i], { seg: 10 });
  },
  pingpong_table: (k, p) => {
    k.box(2.8, 0.05, 1.42, 0, 0.71, 0, p.accent, { r: 0.008 });
    for (const z of [-0.69, 0.69]) k.box(2.8, 0.006, 0.03, 0, 0.758, z, WHITE, { r: 0 });
    for (const x of [-1.38, 1.38]) k.box(0.03, 0.006, 1.42, x, 0.758, 0, WHITE, { r: 0 });
    k.box(2.8, 0.006, 0.02, 0, 0.758, 0, WHITE, { r: 0 });
    k.box(0.015, 0.14, 1.56, 0, 0.76, 0, '#e8ecf5', { r: 0 }); legs(k, 2.3, 1.2, 0.71, p.metal);
  },
  kitchen_counter: (k, p) => counter(k, p),
  kitchen_sink: (k, p) => {
    counter(k, p);
    k.box(0.68, 0.02, 0.5, 0.1, 0.915, 0.02, STEEL, { m: 'metal', r: 0.008 }); k.box(0.58, 0.012, 0.4, 0.1, 0.93, 0.02, '#5c626e', { m: 'metal', r: 0 });
    k.cyl(0.02, 0.02, 0.32, 0.1, 0.92, -0.32, STEEL, { m: 'metal', seg: 8 }); k.box(0.035, 0.035, 0.24, 0.1, 1.22, -0.21, STEEL, { m: 'metal', r: 0.012 });
    k.cyl(0.05, 0.05, 0.16, -0.55, 0.92, -0.25, p.accent, { seg: 12 }); k.box(0.3, 0.28, 0.03, -0.72, 0.92, -0.4, mixHex(p.wood, 0.12), { m: 'wood', rx: -0.15 });
  },
  mini_fridge: (k, p) => {
    const c = mixHex(p.metal, 0.22);
    k.box(0.8, 1.66, 0.76, 0, 0.04, -0.03, c, { r: 0.05 }); k.box(0.76, 0.012, 0.03, 0, 1.14, 0.345, DARK, { r: 0 });
    for (const [y, h] of [[1.22, 0.3], [0.55, 0.48]]) k.box(0.035, h, 0.05, -0.31, y, 0.38, STEEL, { m: 'metal', r: 0.014 });
    k.box(0.11, 0.1, 0.012, 0.14, 1.4, 0.352, p.accent, { r: 0 }); k.box(0.1, 0.13, 0.012, 0.27, 0.9, 0.352, '#ffe08a', { r: 0, rz: 0.1 });
  },
  vending_machine: (k, p) => {
    k.box(0.94, 1.9, 0.82, 0, 0.03, -0.05, p.accent, { r: 0.04 }); k.box(0.62, 1.24, 0.03, -0.1, 0.52, 0.355, '#1c2233', { r: 0.01 });
    const cs = ['#ff6b6b', '#ffd23f', '#4fd18b', '#7cc8ff', '#f59f4a', '#d682ff'];
    for (let j = 0; j < 4; j++) { k.box(0.58, 0.015, 0.03, -0.1, 0.62 + j * 0.28, 0.375, STEEL, { r: 0 }); for (let i = 0; i < 4; i++) k.box(0.1, 0.17, 0.02, -0.31 + i * 0.14, 0.64 + j * 0.28, 0.375, cs[(i + j * 2) % 6], { m: 'glow', r: 0, k: 0.9 }); }
    k.box(0.16, 0.24, 0.02, 0.34, 1.3, 0.365, DARK, { r: 0 }); k.box(0.12, 0.06, 0.02, 0.34, 1.44, 0.372, '#4fd18b', { m: 'glow', r: 0, k: 1.5 }); k.box(0.56, 0.18, 0.02, -0.1, 0.2, 0.365, DARK, { r: 0 });
  },
  water_cooler: (k, p) => {
    k.box(0.36, 0.92, 0.36, 0, 0, 0, mixHex(p.metal, 0.4), { r: 0.03 }); k.box(0.24, 0.2, 0.02, 0, 0.6, 0.18, DARK, { r: 0 });
    for (const x of [-0.06, 0.06]) k.box(0.03, 0.05, 0.04, x, 0.72, 0.19, x < 0 ? '#ff6b6b' : '#6aa8ff', { r: 0 });
    k.cyl(0.05, 0.05, 0.06, 0, 0.92, 0, '#9fd0ea', { seg: 12 }); k.cyl(0.15, 0.15, 0.32, 0, 0.98, 0, '#7db9e2', { seg: 18 });
  },
  cafe_table: (k, p) => { k.cyl(0.42, 0.42, 0.05, 0, 0.7, 0, p.wood, { m: 'wood', seg: 30 }); k.cyl(0.035, 0.035, 0.68, 0, 0.03, 0, p.metal, { m: 'metal' }); k.cyl(0.22, 0.25, 0.035, 0, 0, 0, p.metal, { m: 'metal', seg: 22 }); },
  stool: (k, p) => { k.cyl(0.19, 0.18, 0.07, 0, 0.46, 0, p.accent, { m: 'fabric', seg: 20 }); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; k.cyl(0.018, 0.014, 0.47, Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14, p.metal, { m: 'metal', seg: 8 }); } },
  coffee_machine: (k, p) => {
    k.box(0.36, 0.08, 0.38, 0, 0, 0, DARK); k.box(0.36, 0.34, 0.16, 0, 0.06, -0.11, p.metal, { m: 'metal' }); k.box(0.36, 0.13, 0.36, 0, 0.3, 0, mixHex(p.metal, 0.1), { m: 'metal' });
    k.cyl(0.035, 0.03, 0.05, 0, 0.25, 0.08, STEEL, { m: 'metal', seg: 10 }); k.cyl(0.045, 0.035, 0.08, 0, 0.08, 0.08, WHITE, { seg: 12 }); k.box(0.04, 0.03, 0.01, 0.1, 0.36, 0.182, '#ff6b4a', { m: 'glow', r: 0, k: 2 });
  },
  bookshelf: (k, p) => {
    for (const x of [-0.71, 0.71]) k.box(0.05, 2, 0.42, x, 0, -0.02, p.wood, { m: 'wood', r: 0.01 });
    k.box(1.4, 1.98, 0.025, 0, 0.01, -0.21, mixHex(p.wood, -0.22), { m: 'wood', r: 0 });
    const r = rng(12), cs = [p.accent, p.fabric, '#d9d2c1', '#5b7fa6', '#8a4b4b', '#4d7a5e', mixHex(p.accent, -0.3)];
    for (let j = 0; j < 6; j++) {
      k.box(1.4, 0.04, 0.42, 0, j * 0.39, -0.02, p.wood, { m: 'wood', r: 0.006 });
      if (j === 5) break;
      let x = -0.66;
      while (x < 0.56) {
        if (r() < 0.14) { x += 0.1 + r() * 0.16; continue; }
        const w = 0.035 + r() * 0.045, h = 0.2 + r() * 0.12;
        k.box(w, h, 0.24, x + w / 2, j * 0.39 + 0.04, 0.02, cs[Math.floor(r() * cs.length)], { r: 0 }); x += w + 0.004;
      }
    }
    k.ball(0.08, 0.5, 0.94, 0.05, p.accent); 
  },
  filing_cabinet: (k, p) => {
    k.box(0.94, 1.08, 0.44, 0, 0.02, -0.02, p.metal, { m: 'metal', r: 0.02 });
    for (const x of [-0.235, 0.235]) for (let i = 0; i < 3; i++) { k.box(0.44, 0.32, 0.02, x, 0.06 + i * 0.345, 0.2, mixHex(p.metal, 0.13), { m: 'metal', r: 0.008 }); k.box(0.16, 0.025, 0.03, x, 0.28 + i * 0.345, 0.215, p.accent, { r: 0 }); }
  },
  server_rack: (k, p) => {
    k.box(0.84, 1.96, 0.86, 0, 0.02, -0.04, mixHex(p.metal, -0.2), { m: 'metal', r: 0.02 }); k.box(0.72, 1.82, 0.02, 0, 0.09, 0.395, '#0f1118', { r: 0 });
    const r = rng(5);
    for (let i = 0; i < 11; i++) { k.box(0.68, 0.13, 0.02, 0, 0.12 + i * 0.162, 0.405, '#2a2e3b', { m: 'metal', r: 0 }); for (let j = 0; j < 7; j++) if (r() < 0.7) k.box(0.022, 0.022, 0.012, -0.28 + j * 0.05, 0.175 + i * 0.162, 0.417, ['#4fd18b', '#7cc8ff', p.accent][Math.floor(r() * 3)], { m: 'glow', r: 0, k: 2.4 }); k.box(0.16, 0.03, 0.012, 0.22, 0.17 + i * 0.162, 0.417, '#4a5068', { r: 0 }); }
  },
  floor_lamp: (k, p) => { k.cyl(0.15, 0.16, 0.03, 0, 0, 0, p.metal, { m: 'metal', seg: 22 }); k.cyl(0.015, 0.015, 1.4, 0, 0.03, 0, p.metal, { m: 'metal', seg: 8 }); k.cyl(0.14, 0.21, 0.28, 0, 1.4, 0, '#ffe2a8', { m: 'glow', seg: 22, k: 1.5 }); k.cyl(0.143, 0.146, 0.02, 0, 1.67, 0, p.metal, { seg: 22 }); },
  desk_lamp: (k, p) => { k.cyl(0.08, 0.09, 0.025, 0, 0, -0.06, p.accent, { seg: 18 }); k.box(0.02, 0.26, 0.02, 0, 0.02, -0.1, p.metal, { rx: -0.25, r: 0 }); k.box(0.02, 0.26, 0.02, 0, 0.22, -0.04, p.metal, { rx: 0.95, r: 0 }); k.cyl(0.035, 0.085, 0.1, 0, 0.36, 0.09, p.accent, { seg: 16, rx: -0.3 }); k.cyl(0.07, 0.07, 0.012, 0, 0.35, 0.105, '#ffe6b0', { m: 'glow', seg: 14, k: 2.4, rx: -0.3 }); },
  plant_tall: (k, p) => { pot(k, 0.24, 0.36, p.metal); YXZ(k, 9, 3, 0.34, 1.05, 0.13, [0.08, 0.5]); YXZ(k, 6, 8, 0.34, 0.6, 0.15, [0.6, 1.0]); },
  plant_palm: (k, p) => {
    pot(k, 0.26, 0.34, p.accent); for (let i = 0; i < 7; i++) k.cyl(0.04, 0.05, 0.13, Math.sin(i * 0.5) * 0.02, 0.33 + i * 0.12, 0, i % 2 ? '#8a6240' : '#775236', { seg: 10 });
    YXZ(k, 9, 4, 1.14, 0.6, 0.13, [0.75, 1.15]); YXZ(k, 5, 9, 1.14, 0.5, 0.1, [0.2, 0.5]);
  },
  garden_tree: (k, p) => {
    k.cyl(0.5, 0.54, 0.12, 0, 0, 0, '#c9bfae', { seg: 22 }); k.cyl(0.45, 0.45, 0.02, 0, 0.115, 0, SOIL, { seg: 22 });
    k.cyl(0.07, 0.11, 1.35, 0, 0.12, 0, p.wood, { m: 'wood', seg: 10 }); k.box(0.05, 0.5, 0.05, 0.13, 1.1, 0.02, p.wood, { m: 'wood', rx: 0, r: 0.01 });
    for (const [r, x, y, z, c] of [[0.52, 0, 1.62, 0, LEAF2], [0.4, 0.34, 1.78, 0.12, LEAF], [0.38, -0.32, 1.86, -0.08, LEAF], [0.4, 0.04, 2.1, 0.02, LEAF3], [0.3, -0.12, 1.62, 0.36, LEAF], [0.28, 0.16, 1.66, -0.38, LEAF2]] as const) k.ball(r, x, y, z, c, { sy: 0.86 });
  },
  garden_bush: (k) => { for (const [r, x, y, z, c] of [[0.34, -0.12, 0.24, 0, LEAF2], [0.3, 0.17, 0.22, 0.1, LEAF], [0.27, 0.05, 0.38, -0.12, LEAF3], [0.2, -0.24, 0.16, 0.24, LEAF]] as const) k.ball(r, x, y, z, c, { sy: 0.85 }); },
  flower_bed: (k, p) => {
    k.box(1.94, 0.2, 0.44, 0, 0, 0, '#a9744a', { m: 'wood', r: 0.02 }); k.box(1.86, 0.02, 0.36, 0, 0.19, 0, SOIL, { r: 0 });
    const r = rng(31), petals = [p.accent, WHITE, '#f2c230', '#e0607e', '#8f6fd0'];
    for (let i = 0; i < 17; i++) { const x = -0.84 + i * 0.105, z = (r() - 0.5) * 0.24, h = 0.14 + r() * 0.12; k.cyl(0.008, 0.01, h, x, 0.2, z, LEAF2, { seg: 5 }); k.ball(0.045, x, 0.21 + h, z, petals[i % petals.length], { sy: 0.7 }); k.ball(0.055, x + 0.04, 0.22, z + 0.05, LEAF, { sy: 0.6 }); }
  },
  garden_bench: (k, p) => {
    for (const z of [-0.1, 0.02, 0.14]) k.box(1.86, 0.04, 0.1, 0, 0.41, z, p.wood, { m: 'wood', r: 0.008 });
    for (const y of [0.58, 0.74]) k.box(1.86, 0.11, 0.035, 0, y, -0.2, p.wood, { m: 'wood', r: 0.008, rx: -0.12 });
    for (const x of [-0.8, 0.8]) { k.box(0.05, 0.41, 0.36, x, 0, 0.02, p.metal, { m: 'metal', r: 0.008 }); k.box(0.05, 0.5, 0.04, x, 0.4, -0.2, p.metal, { m: 'metal', r: 0.008 }); }
  },
  parasol_table: (k, p) => {
    k.cyl(0.2, 0.22, 0.04, 0, 0, 0, p.metal, { m: 'metal', seg: 22 }); k.cyl(0.44, 0.44, 0.04, 0, 0.71, 0, p.wood, { m: 'wood', seg: 28 }); k.cyl(0.028, 0.028, 2.2, 0, 0.03, 0, WHITE, { seg: 10 });
    k.cyl(0.05, 0.98, 0.36, 0, 1.96, 0, p.accent, { m: 'fabric', seg: 12 }); k.cyl(0.985, 0.985, 0.05, 0, 1.92, 0, WHITE, { m: 'fabric', seg: 12 }); k.ball(0.045, 0, 2.34, 0, WHITE);
  },
  plant_small: (k, p) => { pot(k, 0.1, 0.13, p.accent); YXZ(k, 8, 5, 0.12, 0.22, 0.055, [0.25, 0.9]); },
  mug: (k, p) => { k.cyl(0.055, 0.05, 0.11, 0, 0, 0, p.accent, { seg: 16 }); k.cyl(0.046, 0.046, 0.004, 0, 0.108, 0, '#3b2317', { seg: 16 }); k.add(new TorusLite(), 0.06, 0.055, 0, p.accent); k.box(0.2, 0.006, 0.26, -0.13, 0, 0.06, WHITE, { r: 0, ry: 0.2 }); },
  books: (k, p) => { const cs = [p.fabric, WHITE, p.accent, '#5b7fa6']; for (let i = 0; i < 4; i++) k.box(0.34 - i * 0.03, 0.05, 0.25 - i * 0.012, 0, i * 0.05, 0, cs[i], { r: 0.006, ry: (i % 2 ? -1 : 1) * 0.12 }); },
  rug_rect: (k, p) => { k.box(2.94, 0.018, 1.94, 0, 0, 0, p.fabric, { m: 'fabric', r: 0 }); for (const z of [-0.82, 0.82]) k.box(2.94, 0.004, 0.09, 0, 0.018, z, p.accent, { m: 'fabric', r: 0 }); for (const z of [-0.68, 0.68]) k.box(2.94, 0.004, 0.03, 0, 0.018, z, WHITE, { m: 'fabric', r: 0 }); },
  rug_round: (k, p) => { [[1.23, p.accent], [1.02, WHITE], [0.94, p.accent], [0.5, mixHex(p.accent, -0.2)]].forEach(([r, c], i) => k.cyl(r as number, r as number, 0.016 + i * 0.003, 0, 0, 0, c as string, { m: 'fabric', seg: 48 })); },
  rug_logo: (k, p) => { k.box(2.94, 0.018, 1.94, 0, 0, 0, p.metal, { m: 'fabric', r: 0 }); for (const z of [-0.9, 0.9]) k.box(2.94, 0.004, 0.05, 0, 0.018, z, p.accent, { m: 'fabric', r: 0 }); for (const x of [-1.4, 1.4]) k.box(0.05, 0.004, 1.94, x, 0.018, 0, p.accent, { m: 'fabric', r: 0 }); },

  window_large: (k, p) => windowModel(k, p, 2, 1.5, 2),
  window_wide: (k, p) => windowModel(k, p, 3.5, 1.9, 4),
  // Em parede externa a porta fica fechada na superfície; em divisória (`open`) ela fica no meio do vão, com a folha aberta para trás.
  door_standard: (k, p, v) => {
    const open = v === 'open', d = open ? 0.18 : 0.1;
    if (open) { k.box(0.05, 2.06, 0.84, -0.44, -1.1, -0.4, p.wood, { m: 'wood', r: 0.008 }); k.ball(0.04, -0.4, -0.08, -0.72, STEEL, { m: 'metal' }); }
    else {
      k.box(0.86, 2.08, 0.05, 0, -1.1, 0.03, p.wood, { m: 'wood', r: 0.008 }); for (const y of [-0.95, 0.05]) k.box(0.58, 0.8, 0.02, 0, y, 0.055, mixHex(p.wood, 0.08), { m: 'wood', r: 0.008 });
      k.ball(0.04, 0.33, -0.08, 0.1, STEEL, { m: 'metal' });
    }
    for (const x of [-1, 1]) k.box(0.08, 2.2, d, x * 0.46, -1.1, 0.05, WHITE, { r: 0.01 }); k.box(1, 0.09, d, 0, 1.01, 0.05, WHITE, { r: 0.01 });
  },
  door_double_glass: (k, p, v) => {
    const open = v === 'open', d = open ? 0.16 : 0.1, ry = open ? Math.PI / 2 : 0;
    for (const x of [-1, 1]) {
      k.box(0.07, 2.2, d, x * 0.965, -1.1, 0.05, p.metal, { m: 'metal', r: 0.01 });
      const cx = open ? x * 0.9 : x * 0.465, cz = open ? -0.42 : 0.04, along = (o: number): [number, number] => (open ? [cx, cz + o] : [cx + o, cz]);
      k.box(0.86, 1.94, 0.02, cx, -1, cz, '#a8d4ec', { m: 'glass', r: 0, ry });
      for (const y of [-1.09, 0.93]) k.box(0.9, 0.09, 0.045, cx, y, cz, p.metal, { m: 'metal', r: 0.008, ry });
      for (const o of [-0.43, 0.43]) { const [bx, bz] = along(o); k.box(0.045, 2.06, 0.045, bx, -1.08, bz, p.metal, { m: 'metal', r: 0.008 }); }
      const [hx, hz] = along(open ? -0.32 : -x * 0.32); k.box(0.03, 0.5, 0.03, hx - (open ? x * 0.05 : 0), -0.3, hz + (open ? 0 : 0.05), STEEL, { m: 'metal', r: 0.01 });
    }
    k.box(2, 0.08, d, 0, 1.02, 0.05, p.metal, { m: 'metal', r: 0.01 });
  },
  arch_opening: (k, p) => {
    for (const x of [-1, 1]) { k.box(0.1, 2.3, 0.2, x * 0.95, -1.15, 0.05, p.wood, { m: 'wood', r: 0.012 }); k.box(0.34, 0.1, 0.18, x * 0.78, 0.93, 0.05, p.wood, { m: 'wood', r: 0.01, rz: x * 0.72 }); }
    k.box(2, 0.1, 0.2, 0, 1.05, 0.05, p.wood, { m: 'wood', r: 0.012 });
  },
  elevator_door: (k, p, v) => {
    // As folhas são peças à parte: a cena as recolhe para abrir a porta.
    if (v === 'leaf') { k.box(0.5, 2.06, 0.04, 0, -1.18, 0.05, STEEL, { m: 'metal', r: 0.006 }); k.box(0.012, 1.9, 0.01, 0.12, -1.1, 0.074, '#7f8692', { m: 'metal', r: 0 }); return; }
    k.box(1.8, 2.4, 0.04, 0, -1.2, 0.005, mixHex(p.metal, -0.25), { m: 'metal', r: 0 });
    k.box(1.04, 2.06, 0.012, -0.16, -1.18, 0.026, '#2a2d36', { r: 0 }); k.box(0.8, 0.9, 0.006, -0.16, -0.35, 0.033, '#4a505e', { m: 'metal', r: 0 });
    k.box(0.9, 0.05, 0.008, -0.16, 0.78, 0.034, '#fff1d6', { m: 'glow', r: 0, k: 1.8 }); k.box(0.9, 0.035, 0.02, -0.16, -0.42, 0.038, STEEL, { m: 'metal', r: 0 });
    for (const x of [-0.71, 0.39]) k.box(0.09, 2.18, 0.11, x, -1.2, 0.05, p.metal, { m: 'metal', r: 0.01 });
    k.box(1.19, 0.12, 0.11, -0.16, 0.9, 0.05, p.metal, { m: 'metal', r: 0.01 });
    k.box(0.5, 0.17, 0.05, -0.16, 1.0, 0.04, DARK, { r: 0.01 }); for (const x of [-0.29, -0.16, -0.03]) k.box(0.05, 0.07, 0.012, x, 1.05, 0.068, p.accent, { m: 'glow', r: 0, k: 2.2 });
    k.box(0.16, 0.36, 0.03, 0.66, -0.28, 0.03, STEEL, { m: 'metal', r: 0.01 }); for (const y of [-0.18, -0.03]) k.box(0.06, 0.06, 0.014, 0.66, y, 0.05, p.accent, { m: 'glow', r: 0, k: 2 });
    k.box(1.2, 0.03, 0.18, -0.16, -1.2, 0.09, '#7f8692', { m: 'metal', r: 0 });
  },
  stairs_portal: (k, p) => {
    const n = 10, run = 0.21, rise = 0.12, metal = p.metal, tread = p.wood, slope = Math.atan2(rise, run), len = Math.hypot(n * run, n * rise);
    for (let i = 0; i < n; i++) {
      const z = 1.12 - i * run;
      k.box(1.56, rise * (i + 1) - 0.035, run, 0, 0, z, mixHex(metal, i % 2 ? -0.06 : 0), { r: 0 });
      k.box(1.62, 0.035, run + 0.03, 0, rise * (i + 1) - 0.035, z + 0.01, tread, { m: 'wood', r: 0.006 });
      k.box(1.5, 0.012, 0.014, 0, rise * (i + 1) - 0.03, z + run / 2 + 0.022, p.accent, { m: 'glow', r: 0, k: 1.1 });
    }
    k.box(1.62, n * rise, 0.24, 0, 0, -1.1, metal, { r: 0 });
    for (const x of [-0.88, 0.88]) {
      k.box(0.07, 0.24, len + 0.1, x, 0.42, 0.18, metal, { m: 'metal', r: 0.01, rx: slope });
      k.box(0.055, 0.055, len + 0.05, x, 1.42, 0.18, tread, { m: 'wood', r: 0.012, rx: slope });
      for (let i = 0; i <= 4; i++) k.box(0.035, 0.92, 0.035, x, 0.06 + i * 0.3 * 0.93, 1.16 - i * 0.49, STEEL, { m: 'metal', r: 0 });
      k.box(0.12, 2.86, 0.14, x, 0, -1.14, metal, { m: 'metal', r: 0.012 });
    }
    k.box(1.66, 1.62, 0.03, 0, 1.2, -1.2, '#14161d', { r: 0 }); k.box(1.88, 0.2, 0.16, 0, 2.72, -1.14, metal, { m: 'metal', r: 0.012 });
    k.box(1.5, 0.045, 0.02, 0, 2.64, -1.05, p.accent, { m: 'glow', r: 0, k: 2 });
    for (const [x, d] of [[-0.12, 1], [0.12, -1]]) for (const o of [-1, 1]) k.box(0.028, 0.1, 0.012, x + o * 0.026, 2.77, -1.054, '#ffffff', { m: 'glow', r: 0, rz: o * d * 0.72, k: 1.5 });
  },
  lobby_turnstile: (k, p) => {
    for (const x of [-1, 1]) {
      k.box(0.24, 0.96, 0.86, x * 0.87, 0, 0, p.metal, { m: 'metal', r: 0.05 }); k.box(0.26, 0.05, 0.9, x * 0.87, 0.95, 0, DARK, { r: 0.02 });
      k.box(0.012, 0.6, 0.6, x * 0.744, 0.2, 0, mixHex(p.metal, -0.18), { r: 0 });
      // Folha de vidro recolhida: a passagem fica sempre aberta.
      k.box(0.13, 0.62, 0.02, x * 0.68, 0.28, 0, '#a8d4ec', { m: 'glass', r: 0 }); k.box(0.02, 0.62, 0.026, x * 0.612, 0.28, 0, p.accent, { m: 'glow', r: 0, k: 1.5 });
      k.box(0.13, 0.012, 0.13, x * 0.87, 1.0, 0.28, '#4fd18b', { m: 'glow', r: 0, k: 1.8 }); k.box(0.15, 0.012, 0.2, x * 0.87, 1.0, 0, STEEL, { m: 'metal', r: 0 });
      k.box(0.1, 0.1, 0.012, x * 0.87, 0.72, 0.434, '#4fd18b', { m: 'glow', r: 0, k: 1.6 });
    }
    k.box(1.24, 0.012, 0.8, 0, 0.012, 0, mixHex(p.metal, -0.1), { r: 0 });
  },
  // Só a base, para a miniatura; na cena o texto vem de `buildDirectory` e `buildWaySign`.
  floor_directory: (k, p) => {
    k.box(1.3, 1.5, 0.04, 0, -0.75, 0.02, DARK, { r: 0.015 }); k.box(1.3, 0.05, 0.012, 0, 0.7, 0.045, p.accent, { r: 0 }); k.box(0.6, 0.08, 0.008, -0.27, 0.52, 0.045, WHITE, { r: 0 });
    for (let i = 0; i < 5; i++) { if (i === 2) k.box(1.2, 0.2, 0.006, 0, 0.23 - i * 0.22, 0.044, p.accent, { r: 0 }); k.box(0.14, 0.13, 0.008, -0.48, 0.265 - i * 0.22, 0.05, i === 2 ? WHITE : STEEL, { r: 0 }); k.box(0.5 - (i % 3) * 0.08, 0.06, 0.008, -0.1 - (i % 3) * 0.04, 0.3 - i * 0.22, 0.05, WHITE, { r: 0 }); }
  },
  // Só a base, para a miniatura; na cena os tubos e o texto vêm de `QuotaPanel`.
  quota_wall: (k, p) => {
    k.box(2.4, 1.5, 0.05, 0, -0.75, 0.025, DARK, { r: 0.02 }); k.box(2.3, 0.04, 0.012, 0, 0.67, 0.055, p.accent, { m: 'glow', r: 0, k: 1.3 });
    [['#ff7d3c', 0.7], ['#1fd6a6', 0.42], ['#4f8dff', 0.86]].forEach(([c, f], i) => {
      const x = -0.76 + i * 0.76;
      k.cyl(0.17, 0.17, Number(f) * 0.98, x, -0.6, 0.23, String(c), { seg: 24, m: 'glow', k: 1.15 }); k.cyl(0.2, 0.2, 0.98, x, -0.6, 0.23, WHITE, { seg: 24, m: 'glass' });
      k.cyl(0.215, 0.22, 0.05, x, -0.65, 0.23, STEEL, { seg: 24, m: 'metal' }); k.cyl(0.16, 0.215, 0.05, x, 0.38, 0.23, STEEL, { seg: 24, m: 'metal' });
    });
  },
  quota_board: (k, p) => {
    k.box(1.3, 1.5, 0.05, 0, -0.75, 0.025, DARK, { r: 0.02 }); k.box(1.22, 0.035, 0.012, 0, 0.68, 0.055, p.accent, { m: 'glow', r: 0, k: 1.3 });
    [['#ff7d3c', 0.7], ['#1fd6a6', 0.42], ['#4f8dff', 0.86]].forEach(([c, f], i) => {
      const y = 0.32 - i * 0.4, w = 1.06 * Number(f);
      k.box(0.46, 0.09, 0.008, -0.3, y + 0.1, 0.054, WHITE, { r: 0 }); k.box(1.06, 0.1, 0.008, 0, y - 0.06, 0.054, '#3a455c', { r: 0 }); k.box(w, 0.1, 0.01, -0.53 + w / 2, y - 0.06, 0.057, String(c), { m: 'glow', r: 0, k: 1.15 });
    });
  },
  corridor_sign: (k, p) => {
    k.box(1.4, 0.66, 0.035, 0, -0.33, 0.018, DARK, { r: 0.012 });
    for (let i = 0; i < 3; i++) { const y = 0.15 - i * 0.2, d = i === 1 ? -1 : 1; k.box(0.13, 0.03, 0.008, -0.55, y + 0.03, 0.04, p.accent, { r: 0 }); for (const o of [-1, 1]) k.box(0.08, 0.026, 0.008, -0.55 + d * 0.045, y + 0.032 + o * 0.024, 0.041, p.accent, { r: 0, rz: -d * o * 0.75 }); k.box(0.72 - i * 0.12, 0.07, 0.008, 0.02 - i * 0.06, y + 0.01, 0.04, WHITE, { r: 0 }); }
  },
  // Só a base, para a miniatura; na cena o nome da sala vem de `buildPlate`.
  room_nameplate: (k, p) => { k.box(0.9, 0.36, 0.03, 0, -0.18, 0.015, DARK, { r: 0.012 }); k.box(0.07, 0.3, 0.012, -0.385, -0.15, 0.033, p.accent, { r: 0 }); k.box(0.5, 0.06, 0.008, -0.03, 0.02, 0.033, WHITE, { r: 0 }); k.box(0.34, 0.035, 0.008, -0.11, -0.08, 0.033, STEEL, { r: 0 }); },
  whiteboard_wall: (k, p) => {
    k.box(1.94, 1.04, 0.02, 0, -0.52, 0.02, '#fbfcfd', { r: 0 }); frame(k, 2, 1.1, STEEL, 0.035, 0.05); k.box(1.1, 0.03, 0.08, 0, -0.56, 0.07, STEEL, { m: 'metal', r: 0 });
    const notes = [p.accent, '#ffe08a', '#9fd7b6', '#a9cdf5', p.fabric]; for (let i = 0; i < 9; i++) k.box(0.15, 0.15, 0.008, -0.72 + (i % 3) * 0.22, 0.2 - Math.floor(i / 3) * 0.24, 0.036, notes[i % 5], { r: 0, rz: (i % 3 - 1) * 0.05 });
    for (const [x, y, w] of [[0.36, 0.3, 0.8], [0.26, 0.16, 0.6], [0.4, 0.02, 0.86]]) k.box(w, 0.022, 0.004, x, y, 0.033, '#39435c', { r: 0 });
    for (let i = 0; i < 3; i++) k.box(0.18, 0.12, 0.004, 0.1 + i * 0.3, -0.28, 0.033, ['#e4574f', '#3d8bdc', '#3fae72'][i], { r: 0 });
  },
  tv_dashboard: (k, _p, v) => {
    k.box(1.8, 1.05, 0.06, 0, -0.525, 0.05, '#14151b', { r: 0.02 });
    if (v !== 'logo') k.pane(1.72, 0.97, 0, 0, 0.082, '#ffffff', { m: v === 'code' ? 'screen:code' : 'screen:chart', k: 1.25 });
    else k.pane(1.72, 0.97, 0, 0, 0.082, '#18203a', { m: 'glow' });
  },
  wall_shelf: (k, p) => {
    k.box(1.4, 0.05, 0.28, 0, -0.25, 0.14, p.wood, { m: 'wood' }); const cs = [p.accent, p.fabric, '#5b7fa6', WHITE, '#4d7a5e'];
    for (let i = 0; i < 6; i++) k.box(0.05, 0.22 + (i % 3) * 0.04, 0.18, -0.6 + i * 0.056, -0.2, 0.13, cs[i % 5], { r: 0 });
    k.cyl(0.08, 0.06, 0.1, 0.35, -0.2, 0.14, WHITE, { seg: 14 }); for (let i = 0; i < 7; i++) leafBlade(k, 0.35, -0.11, 0.14, i * 0.9, 0.3 + (i % 3) * 0.3, 0.2, 0.05, [LEAF, LEAF2, LEAF3][i % 3]); k.box(0.14, 0.18, 0.03, 0, -0.2, 0.1, p.metal, { r: 0.008, rx: -0.1 });
  },
  wall_clock: (k, p) => { k.cyl(0.25, 0.25, 0.05, 0, -0.025, 0.03, p.metal, { m: 'metal', seg: 32, rx: Math.PI / 2 }); k.cyl(0.21, 0.21, 0.01, 0, -0.005, 0.058, WHITE, { seg: 32, rx: Math.PI / 2 }); k.box(0.02, 0.12, 0.008, 0.035, -0.01, 0.068, DARK, { r: 0, rz: -0.7 }); k.box(0.014, 0.17, 0.008, -0.04, -0.03, 0.07, DARK, { r: 0, rz: 0.6 }); k.ball(0.018, 0, 0, 0.07, p.accent); },
  poster: (k, p, v) => { frame(k, 1.2, 0.9, p.wood, 0.06, 0.05, 'wood'); k.pane(1.1, 0.8, 0, 0, 0.02, '#ffffff', { m: `art:${v}` }); },
  wall_lamp: (k, p) => { k.box(0.1, 0.26, 0.04, 0, -0.13, 0.02, p.metal, { m: 'metal' }); k.box(0.04, 0.04, 0.12, 0, -0.06, 0.08, p.metal, { m: 'metal', r: 0.008 }); k.cyl(0.13, 0.08, 0.18, 0, -0.02, 0.15, '#ffdf9f', { m: 'glow', seg: 18, k: 1.6 }); },
  neon_tube: (k, p) => { for (const x of [-0.8, 0.8]) k.box(0.05, 0.05, 0.05, x, -0.025, 0.025, DARK, { r: 0 }); k.cyl(0.03, 0.03, 1.96, 0, -0.98, 0.07, p.accent, { m: 'glow', seg: 10, rz: Math.PI / 2, k: 2.6 }); },
};

import { TorusGeometry } from 'three';
class TorusLite extends TorusGeometry { constructor() { super(0.034, 0.01, 6, 12); } }

const cache = new Map<string, Map<Bucket, BufferGeometry>>();
export function furnitureGeometry(id: string, variant: string, p: Palette): Map<Bucket, BufferGeometry> {
  const key = `${id}|${variant}|${p.wood}${p.fabric}${p.metal}${p.accent}`;
  let g = cache.get(key);
  if (!g) {
    const k = new Kit();
    B[id](k, p, variant);
    g = k.build();
    cache.set(key, g);
    if (cache.size > 500) { const [old, geos] = cache.entries().next().value!; geos.forEach((x) => x.dispose()); cache.delete(old); }
  }
  return g;
}
export const MODEL_IDS = Object.keys(B);
