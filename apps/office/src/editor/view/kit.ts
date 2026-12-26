// Peças básicas dos móveis. Tudo que usa o mesmo material vira uma malha só por móvel.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { grainTexture, pixelTexture, screenCanvas, weaveTexture } from './textures.ts';

export type Bucket = 'matte' | 'wood' | 'fabric' | 'metal' | 'glow' | 'glass' | 'sky' | 'brand' | `screen:${'code' | 'chart' | 'chat' | 'arcade'}` | `art:${string}`;

export interface PartOpts { m?: Bucket; r?: number; rx?: number; ry?: number; rz?: number; k?: number }

const V = new THREE.Vector3();

/** UV em metros, projetado pela face dominante, para o veio e a trama terem a mesma escala em tudo. */
function projectUv(g: THREE.BufferGeometry, scale: number): void {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export class Kit {
  private readonly parts = new Map<Bucket, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, x: number, y: number, z: number, color: string, o: PartOpts = {}): this {
    const m = o.m ?? 'matte';
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m === 'wood' || m === 'fabric') projectUv(g, m === 'wood' ? 1 : 4);
    g.applyMatrix4(new THREE.Matrix4().compose(V.set(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(color).multiplyScalar(o.k ?? 1), col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    const list = this.parts.get(m) ?? [];
    list.push(g);
    this.parts.set(m, list);
    return this;
  }

  /** Caixa com base em y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, o: PartOpts = {}): this {
    const r = Math.min(o.r ?? 0.02, w / 2.01, h / 2.01, d / 2.01);
    return this.add(r > 0.004 ? new RoundedBoxGeometry(w, h, d, r > 0.05 ? 3 : 1, r) : new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, color, o);
  }
  cyl(top: number, bottom: number, h: number, x: number, y: number, z: number, color: string, o: PartOpts & { seg?: number } = {}): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, o.seg ?? 16), x, y + h / 2, z, color, o);
  }
  ball(r: number, x: number, y: number, z: number, color: string, o: PartOpts & { sy?: number } = {}): this {
    const g = new THREE.SphereGeometry(r, 14, 10);
    if (o.sy) g.scale(1, o.sy, 1);
    return this.add(g, x, y, z, color, o);
  }
  /** Placa voltada para +z, com a imagem inteira. */
  pane(w: number, h: number, x: number, y: number, z: number, color: string, o: PartOpts = {}): this {
    return this.add(new THREE.PlaneGeometry(w, h), x, y, z, color, o);
  }

  build(): Map<Bucket, THREE.BufferGeometry> {
    return new Map([...this.parts].map(([k, list]) => [k, mergeGeometries(list)!]));
  }
}

// ------------------------------------------------------------------ materiais compartilhados

export class Materials {
  private readonly map = new Map<string, THREE.Material>();
  /** Telas que piscam devagar no modo ao vivo. */
  readonly screens: THREE.Texture[] = [];
  private artLoader: (name: string) => string = () => '';
  onTexture: () => void = () => {};

  setArt(fn: (name: string) => string): void { this.artLoader = fn; }

  get(b: Bucket): THREE.Material {
    let m = this.map.get(b);
    if (!m) { m = this.make(b); this.map.set(b, m); }
    return m;
  }
  setSky(canvas: HTMLCanvasElement, power: number): void {
    const m = this.get('sky') as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = pixelTexture(canvas);
    m.color.setScalar(power);
    m.needsUpdate = true;
  }
  /** O canvas da vista foi redesenhado. */
  skyMoved(): void { const { map } = this.get('sky') as THREE.MeshBasicMaterial; if (map) map.needsUpdate = true; }
  setBrand(canvas: HTMLCanvasElement | null): void {
    const m = this.get('brand') as THREE.MeshStandardMaterial;
    m.map?.dispose();
    m.map = canvas ? smoothTexture(canvas) : null;
    m.visible = !!canvas;
    m.needsUpdate = true;
  }

  private make(b: Bucket): THREE.Material {
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    if (b === 'wood') return std({ map: grainTexture(), roughness: 0.62 });
    if (b === 'fabric') return std({ map: weaveTexture(), roughness: 0.95 });
    if (b === 'metal') return std({ roughness: 0.42, metalness: 0.35 });
    if (b === 'glow') return new THREE.MeshBasicMaterial({ vertexColors: true });
    if (b === 'glass') return std({ roughness: 0.12, transparent: true, opacity: 0.24, depthWrite: false });
    if (b === 'sky') return new THREE.MeshBasicMaterial({ vertexColors: true });
    if (b === 'brand') return new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, visible: false });
    if (b.startsWith('screen:')) {
      const t = pixelTexture(screenCanvas(b.slice(7) as 'code'));
      t.wrapT = THREE.RepeatWrapping;
      if (b === 'screen:code') this.screens.push(t);
      return new THREE.MeshBasicMaterial({ map: t, vertexColors: true });
    }
    if (b.startsWith('art:')) {
      const m = std({ roughness: 0.8 });
      const img = new Image();
      img.onload = () => { m.map = pixelTexture(img); m.needsUpdate = true; this.onTexture(); };
      img.src = this.artLoader(b.slice(4));
      return m;
    }
    return std({ roughness: 0.8 });
  }
}

export function smoothTexture(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.userData.own = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
