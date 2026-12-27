// Logo e letreiro: importar imagem, tirar fundo, tingir e montar em quatro acabamentos.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { inkOn, neonGain, signBase, wallBehind } from '../model/ink.ts';
import { signAspect, type Asset, type OfficeScene, type SignProps, type WallItem } from '../model/scene.ts';
import type { BoardLine, SignRow } from '../model/wayfind.ts';
import { smoothTexture } from './kit.ts';
import { mixHex } from './textures.ts';

const MAX = 512;
export const FONTS: Record<NonNullable<SignProps['font']>, { name: string; css: string }> = {
  forte: { name: 'Forte', css: '"Archivo Black", "Arial Black", sans-serif' },
  pixel: { name: 'Pixel', css: '"Press Start 2P", monospace' },
  cursiva: { name: 'Cursiva', css: 'Pacifico, cursive' },
};

const canvasOf = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};
const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((ok, fail) => {
  const i = new Image();
  i.onload = () => ok(i); i.onerror = () => fail(new Error('imagem ilegível')); i.src = src;
});

/** Corta a sobra transparente em volta do desenho. */
function trim(c: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = c, d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1)) return c;
  const o = canvasOf(x1 - x0 + 1, y1 - y0 + 1);
  o.getContext('2d')!.drawImage(c, -x0, -y0);
  return o;
}

/** A imagem fica só neste computador: vira um PNG de até 512 px dentro do arquivo do escritório. */
export async function importImage(file: File): Promise<Asset> {
  const okType = /^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type) || /\.(png|jpe?g|webp|svg)$/i.test(file.name);
  if (!okType) throw new Error('Use uma imagem PNG, JPG, WebP ou SVG.');
  if (file.size > 15_000_000) throw new Error('Essa imagem passa de 15 MB. Use uma menor.');
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url).catch(() => { throw new Error('Não consegui abrir essa imagem. Tente salvar como PNG.'); });
    const w = img.naturalWidth || 512, h = img.naturalHeight || 512;
    const svg = /svg/.test(file.type) || /\.svg$/i.test(file.name);
    const k = svg ? MAX / Math.max(w, h) : Math.min(1, MAX / Math.max(w, h));
    const c = canvasOf(w * k, h * k), g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    const t = trim(c);
    return { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'logo', dataUrl: t.toDataURL('image/png'), w: t.width, h: t.height };
  } finally { URL.revokeObjectURL(url); }
}

/** Fundo liso ligado às bordas: é o caso de logo em JPG com fundo branco. */
export function hasFlatBackground(c: HTMLCanvasElement): boolean {
  const { width: w, height: h } = c, d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const cs = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  return cs.every((p) => p[3] > 240 && Math.abs(p[0] - cs[0][0]) + Math.abs(p[1] - cs[0][1]) + Math.abs(p[2] - cs[0][2]) < 40);
}
function cutBackground(c: HTMLCanvasElement): void {
  const { width: w, height: h } = c, g = c.getContext('2d')!, img = g.getImageData(0, 0, w, h), d = img.data;
  const [r, gg, b] = [d[0], d[1], d[2]];
  const dist = (i: number) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - gg) + Math.abs(d[i + 2] - b);
  const seen = new Uint8Array(w * h), stack: number[] = [];
  const push = (x: number, y: number) => { const p = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !seen[p] && d[p * 4 + 3] > 0 && dist(p * 4) < 96) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const p = stack.pop()!, x = p % w, y = (p / w) | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  for (let p = 0; p < seen.length; p++) if (seen[p]) d[p * 4 + 3] = Math.max(0, Math.round((dist(p * 4) - 36) * 4.2));
  g.putImageData(img, 0, 0);
}
function tintCanvas(c: HTMLCanvasElement, color: string): void {
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over';
}

function textCanvas(text: string, font: NonNullable<SignProps['font']>, aspect: number): HTMLCanvasElement {
  const W = 1024, c = canvasOf(W, W * aspect), g = c.getContext('2d')!;
  const size = 200;
  g.font = `400 ${size}px ${FONTS[font].css}`;
  const m = g.measureText(text), tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const k = Math.min((c.width * 0.96) / tw, (c.height * 0.92) / th);
  g.setTransform(k, 0, 0, k, c.width / 2 - ((m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2) * k, c.height / 2 + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * k);
  g.fillStyle = '#ffffff';
  g.fillText(text, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

const images = new Map<string, HTMLImageElement>();
/** Desenho pronto do letreiro. Devolve null enquanto a imagem carrega e avisa por `ready`. */
export function artCanvas(asset: Asset | undefined, s: Pick<SignProps, 'removeBg' | 'tint' | 'text' | 'font'>, aspect: number, ready: () => void): HTMLCanvasElement | null {
  let c: HTMLCanvasElement;
  if (asset) {
    const img = images.get(asset.dataUrl);
    if (!img) {
      void loadImage(asset.dataUrl).then((i) => { images.set(asset.dataUrl, i); ready(); }).catch(() => {});
      return null;
    }
    c = canvasOf(asset.w, asset.h);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    if (s.removeBg) cutBackground(c);
  } else c = textCanvas(s.text || ' ', s.font ?? 'forte', aspect);
  if (s.tint) tintCanvas(c, s.tint);
  return c;
}

function halo(c: HTMLCanvasElement): HTMLCanvasElement {
  const w = 256, h = Math.max(32, Math.round((w * c.height) / c.width)), pad = 64;
  const small = canvasOf(w, h); small.getContext('2d')!.drawImage(c, 0, 0, w, h);
  const o = canvasOf(w + pad * 2, h + pad * 2), g = o.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, o.width, o.height);
  g.globalCompositeOperation = 'lighter';
  // Borrão por anéis: funciona igual em todo navegador, sem depender de ctx.filter.
  for (const [r, n, a] of [[6, 10, 0.05], [16, 16, 0.028], [32, 22, 0.014], [50, 28, 0.006]]) {
    g.globalAlpha = a;
    for (let i = 0; i < n; i++) g.drawImage(small, pad + Math.cos((i / n) * 6.283) * r, pad + Math.sin((i / n) * 6.283) * r);
  }
  return o;
}

export function buildSign(scene: OfficeScene, it: WallItem, ready: () => void): THREE.Group {
  const s = it.sign!, group = new THREE.Group(), aspect = signAspect(scene, s), w = s.width, h = w * aspect;
  const art = artCanvas(s.assetId ? scene.assets[s.assetId] : undefined, s, aspect, ready);
  // Área de clique mesmo onde o desenho é vazado.
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.z = 0.03;
  group.add(hit);
  if (!art) return group;
  const map = smoothTexture(art);
  // Logo com as próprias cores fica como veio; letra e logo de uma cor só ganham base quando sumiriam na parede.
  const ink = s.tint ?? (s.assetId ? undefined : '#ffffff'), base = signBase(ink, s.finish, wallBehind(scene, it), mixHex(scene.style.palette.metal, 0.03));
  const inner = s.finish === 'placa' ? 0.84 : base ? 0.9 : 1, thick = s.finish === 'placa' ? 0.07 : 0.03, lift = base && s.finish !== 'placa' ? thick : 0;
  const plane = new THREE.PlaneGeometry(w * inner, h * inner);
  const add = (m: THREE.Material, z: number, g: THREE.BufferGeometry = plane): THREE.Mesh => { const x = new THREE.Mesh(g, m); x.position.z = z + lift; group.add(x); return x; };
  if (base) {
    const board = add(new THREE.MeshStandardMaterial({ color: base, roughness: 0.5, metalness: 0.15 }), s.finish === 'placa' ? 0.05 : -thick / 2, new RoundedBoxGeometry(w, h, thick, 3, thick * 0.43));
    board.castShadow = board.receiveShadow = true;
  }
  if (s.finish === 'neon') {
    const glow = halo(art), big = new THREE.PlaneGeometry(w * inner * (384 / 256), h * inner * (glow.height / (glow.height - 128)));
    if (base) {
      // Com base, o brilho fica dentro dela: em parede clara ele só lavaria a letra.
      const { width, height } = big.parameters, u = w / width, v = h / height, at = big.attributes.position, uv = big.attributes.uv;
      for (let i = 0; i < uv.count; i++) { at.setXY(i, at.getX(i) * u, at.getY(i) * v); uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * u, 0.5 + (uv.getY(i) - 0.5) * v); }
    }
    // Em parede com fita de LED já há luz de sobra: o brilho da letra é menor, para ela não se misturar ao fundo.
    const led = scene.walls.find((k) => k.id === it.wallId)?.paint.led;
    add(new THREE.MeshBasicMaterial({ map: smoothTexture(glow), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: base ? 0.2 : led ? 0.22 : 0.4 }), 0.012, big).userData.halo = true;
    add(new THREE.MeshStandardMaterial({ map, color: '#14151c', transparent: true, alphaTest: 0.4, roughness: 0.6 }), 0.03);
    add(new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, color: new THREE.Color().setScalar(neonGain(ink)) }), 0.07);
    return group;
  }
  if (s.finish === 'placa') {
    add(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }), 0.088);
    return group;
  }
  if (s.finish === 'relevo') {
    const side = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, color: '#8b8b92', roughness: 0.6 });
    for (let i = 0; i < 9; i++) add(side, 0.012 + i * 0.009).castShadow = i === 8;
    add(new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.45 }), 0.094).receiveShadow = true;
    return group;
  }
  add(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.92 }), 0.008).receiveShadow = true;
  return group;
}

/** Cor dominante do letreiro, usada pela luz que ele joga na parede. */
export function signColor(s: SignProps, fallback: string): string { return s.tint ?? fallback; }

/** Divide as palavras em `n` linhas deixando a mais comprida o mais curta possível. */
export function wrapWords(words: string[], n: number): string[] {
  if (n <= 1 || words.length <= 1) return [words.join(' ')];
  let best: string[] | null = null;
  for (let i = 1; i <= words.length - n + 1; i++) {
    const lines = [words.slice(0, i).join(' '), ...wrapWords(words.slice(i), n - 1)];
    if (!best || Math.max(...lines.map((l) => l.length)) < Math.max(...best.map((l) => l.length))) best = lines;
  }
  return best!;
}

/** Placa da sala: faixa com a cor dela, o nome, e uma luz âmbar quando alguém ali espera resposta. */
export function buildPlate(p: { text: string; color: string; waiting: boolean }, palette: { metal: string }): THREE.Group {
  const W = 0.9, H = 0.36, c = canvasOf(450, 180), g = c.getContext('2d')!;
  g.fillStyle = '#1d212b'; g.fillRect(0, 0, 450, 180);
  g.fillStyle = p.color; g.fillRect(0, 0, 26, 180);
  let room = 392;
  if (p.waiting) { g.fillStyle = '#ffb020'; g.beginPath(); g.arc(404, 90, 24, 0, Math.PI * 2); g.fill(); room = 326; }
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
  // De uma a três linhas, na maior letra que couber; o resto vira reticências.
  const font = (px: number): void => { g.font = `700 ${px}px Inter, "Segoe UI", sans-serif`; };
  const words = p.text.trim().split(/\s+/);
  let lines = [words.join(' ')], px = 34, best = 0;
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    const split = wrapWords(words, n), ok = (): boolean => { font(size); return split.every((l) => g.measureText(l).width <= room); };
    let size = Math.min(70, Math.floor(156 / (n * 1.12)));
    while (size > 34 && !ok()) size -= 2;
    // Sem caber nem na menor letra, mais linhas mostram mais do nome.
    const score = ok() ? size : 10 + n * 3;
    if (score > best * 1.1) { best = score; px = size; lines = split; }
  }
  font(px);
  const step = px * 1.12;
  lines.forEach((l, i) => g.fillText(fitText(g, l, room), 46, 92 + (i - (lines.length - 1) / 2) * step));
  const map = smoothTexture(c);
  map.userData.own = true;
  const out = new THREE.Group(), base = new THREE.Mesh(new RoundedBoxGeometry(W, H, 0.03, 1, 0.012), new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.5 }));
  base.position.z = 0.015; base.castShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, H - 0.04), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  face.position.z = 0.032;
  out.add(base, face);
  return out;
}

export const face = (px: number, bold = 700): string => `${bold} ${px}px Inter, "Segoe UI", sans-serif`;
/** Corta com reticências o que não cabe na largura. */
export function fitText(g: CanvasRenderingContext2D, t: string, room: number): string {
  if (g.measureText(t).width <= room) return t;
  let s = t;
  while (s.length > 1 && g.measureText(`${s}…`).width > room) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}
/** Placa plana com desenho próprio: base de metal e a face em canvas. */
function board(w: number, h: number, metal: string, c: HTMLCanvasElement): THREE.Group {
  const map = smoothTexture(c), out = new THREE.Group();
  map.userData.own = true;
  const base = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.04, 1, 0.014), new THREE.MeshStandardMaterial({ color: metal, roughness: 0.5 }));
  base.position.z = 0.02; base.castShadow = true;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.05), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  front.position.z = 0.042; out.add(base, front);
  return out;
}

/** Quadro de andares: rótulo, nome e gente em cada um; o aberto fica pintado. */
export function buildDirectory(lines: readonly BoardLine[], palette: { metal: string; accent: string }): THREE.Group {
  const W = 625, H = 725, c = canvasOf(W, H), g = c.getContext('2d')!, accent = palette.accent;
  g.fillStyle = '#191d27'; g.fillRect(0, 0, W, H); g.fillStyle = accent; g.fillRect(0, 0, W, 14);
  g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = face(50); g.fillText(lines.length > 1 ? 'Andares' : 'Você está em', 36, 68);
  const top = 118, step = Math.min(104, (H - top - 18) / lines.length), px = Math.min(44, step * 0.52);
  lines.forEach((l, i) => {
    const y = top + i * step, mid = y + step / 2, ink = l.here ? inkOn(accent) : '#eef1f7';
    if (l.here) { g.fillStyle = accent; g.fillRect(14, y + 3, W - 28, step - 6); }
    let x = 36, room = W - 72;
    if (l.label) { g.font = face(px, 800); g.fillStyle = l.here ? ink : '#8fa0bd'; const t = fitText(g, l.label, 110); g.fillText(t, x, mid); const w = Math.max(78, g.measureText(t).width + 22); x += w; room -= w; }
    if (l.count > 0) {
      const n = String(l.count); g.font = face(px * 0.86); const w = g.measureText(n).width, r = px * 0.2, bx = W - 40 - w - px * 0.62;
      g.fillStyle = ink; g.fillText(n, W - 36 - w, mid);
      g.beginPath(); g.arc(bx, mid - px * 0.2, r, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(bx, mid + px * 0.34, r * 1.6, Math.PI, 0); g.fill();
      room -= w + px * 1.3;
    }
    g.font = face(lines.length > 1 ? px : 58, l.here ? 800 : 600); g.fillStyle = l.more ? '#8fa0bd' : ink; g.fillText(fitText(g, l.name, room), x, mid);
  });
  return board(1.3, 1.5, palette.metal, c);
}

/** Placa de corredor: seta e nome de cada destino. */
export function buildWaySign(rows: readonly SignRow[], palette: { metal: string; accent: string }): THREE.Group {
  const W = 675, H = 305, c = canvasOf(W, H), g = c.getContext('2d')!;
  g.fillStyle = '#191d27'; g.fillRect(0, 0, W, H); g.fillStyle = palette.accent; g.fillRect(0, 0, W, 9);
  g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
  const list: readonly SignRow[] = rows.length ? rows : [{ way: null, text: 'Corredor', color: palette.accent }], step = (H - 26) / list.length, px = Math.min(62, step * 0.62);
  list.forEach((r, i) => {
    const y = 18 + step * (i + 0.5), s = px * 0.4;
    if (r.way) {
      g.save(); g.translate(62, y); g.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[r.way]);
      g.strokeStyle = r.color; g.lineWidth = px * 0.17; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.moveTo(s * 0.2, -s * 0.8); g.lineTo(s, 0); g.lineTo(s * 0.2, s * 0.8); g.stroke(); g.restore();
    }
    const x = r.way ? 120 : 40, room = W - x - 30;
    let size = px;
    g.fillStyle = '#ffffff'; g.font = face(size);
    while (size > 34 && g.measureText(r.text).width > room) g.font = face(size -= 2);
    g.fillText(fitText(g, r.text, room), x, y);
  });
  return board(1.4, 0.66, palette.metal, c);
}
