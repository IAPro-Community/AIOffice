// Um boneco na cena: um plano em pé, sempre virado para a câmera, e a sombra redonda no chão.
// Desenha pela folha de quadros do personagem; sem ela, pelo gerador herdado.
import * as THREE from 'three';
import { appearanceFromSeed, avatarCanvas, characterSprite, poseFrameCount, poseFrameDuration, type Appearance, type Dir, type HeldItem, type Pose } from '@aioffice/client/src/art/index.ts';
import { partsKey, type AppearanceParts } from '@aioffice/shared/appearance.ts';
import type { TimeOfDay } from '../model/scene.ts';
import { costumeOf, type Season } from '../model/season.ts';
import type { Perch } from '../model/seating.ts';
import { animOf, facingOf, type Facing } from '../model/sheet.ts';
import { LAP, legsOf, armsOf, SCALE } from './legs.ts';
import { sheetOf, topRow, type Frame } from './sheets.ts';
import type { Stage } from './stage.ts';
import { pixelTexture } from './textures.ts';

const TINT: Record<TimeOfDay, string> = { day: '#ffffff', dusk: '#f0cdb8', night: '#aab0dc' };

/** De onde a cena é vista neste quadro. */
export interface Look { yaw: number; stretch: number; tint: string }
export function lookOf(stage: Stage, time: TimeOfDay): Look {
  const cam = stage.camera, target = stage.controls.target, down = Math.asin(THREE.MathUtils.clamp(cam.getWorldDirection(new THREE.Vector3()).y, -1, 1));
  return { yaw: Math.atan2(cam.position.x - target.x, cam.position.z - target.z), stretch: Math.min(1.5, 1 / Math.max(0.5, Math.cos(down))), tint: TINT[time] };
}

/** O que o boneco está fazendo agora. */
export interface Act {
  x: number; z: number; /** Altura do chão embaixo dele: escada. */ rise: number;
  face: readonly [number, number]; pose: Pose; held: HeldItem; seated: boolean;
  /** Olha para a câmera, de qualquer lado que ela esteja. */
  toYou: boolean;
  /** Em que móvel senta: o corpo fica em cima do assento, com pernas de verdade. */ perch?: Perch;
  /** Mãos na torneira, a tantos metros do corpo. */ reach?: number;
  t: number;
}

/** Mesma semente e mesmas peças escolhidas: o mesmo boneco. */
export const looksKey = (seed: number, parts?: AppearanceParts): string => `${seed}/${partsKey(parts)}`;

/** Quadros do gerador herdado, divididos entre quem tem a mesma cara. */
export class Wardrobe {
  private readonly tex = new Map<string, Frame>();
  private readonly laps = new Map<string, THREE.BufferGeometry>();
  /** Natal e Halloween vestem todo mundo. */
  season: Season = 'none';
  frame(id: string, seed: number, look: Appearance, dir: Dir, { pose, held, seated, t }: Pick<Act, 'pose' | 'held' | 'seated' | 't'>): Frame {
    const f = Math.floor((t * 1000) / poseFrameDuration(pose)) % poseFrameCount(pose), costume = costumeOf(this.season, seed), key = `${id}|${dir}${pose}${f}${held}${seated}${costume ?? ''}`;
    let e = this.tex.get(key);
    if (!e) { const sp = characterSprite({ appearance: look, dir, pose, frame: f, held, seated, ...(costume ? { costume } : {}) }); e = { map: pixelTexture(sp.canvas), w: sp.canvas.width, h: sp.canvas.height, ax: sp.ax, ay: sp.ay, top: topRow(sp.canvas), k: SCALE }; this.tex.set(key, e); }
    return e;
  }
  /** Pernas de quem senta, uma por roupa e tipo de assento. */
  legs(id: string, seed: number, look: Appearance, p: Perch): THREE.BufferGeometry {
    const costume = costumeOf(this.season, seed), key = `${id}|${p.h}/${p.hip}/${p.knee}${costume ?? ''}`;
    let g = this.laps.get(key);
    if (!g) { g = legsOf(look, p, costume); this.laps.set(key, g); }
    return g;
  }
  arms(id: string, look: Appearance, reach: number): THREE.BufferGeometry {
    const key = `${id}|arms${reach.toFixed(2)}`; let g = this.laps.get(key);
    if (!g) { g = armsOf(look, reach); this.laps.set(key, g); }
    return g;
  }
  drop(id: string): void { for (const [k, g] of this.laps) if (k.startsWith(`${id}|`)) { g.dispose(); this.laps.delete(k); } for (const [k, f] of this.tex) if (k.startsWith(`${id}|`)) { f.map.dispose(); this.tex.delete(k); } }
}

const NOTHING = new THREE.BufferGeometry();
export class Figure {
  readonly mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5 }));
  readonly blob: THREE.Mesh;
  private readonly legs = new THREE.Mesh(NOTHING, new THREE.MeshBasicMaterial({ vertexColors: true }));
  /** Parte de baixo do desenho que as pernas substituem, de 0 a 1. */
  private cut = 0;
  /** Altura do topo da cabeça, em metros, no último quadro. */
  top = 0;
  /** Parte do corpo à vista: a porta do elevador abrindo ou fechando. */
  mask = 1;
  private look: Appearance;
  private id: string;
  private facing: Facing | undefined;

  constructor(private readonly group: THREE.Group, private readonly wardrobe: Wardrobe, shadow: { geo: THREE.BufferGeometry; mat: THREE.Material }, private seed: number, public character?: string, parts?: AppearanceParts) {
    this.look = appearanceFromSeed(seed, { parts }); this.id = looksKey(seed, parts);
    this.blob = new THREE.Mesh(shadow.geo, shadow.mat);
    this.legs.visible = false; this.legs.raycast = () => {};
    group.add(this.mesh, this.blob, this.legs);
  }
  dress(seed: number, parts?: AppearanceParts): void { this.seed = seed; this.look = appearanceFromSeed(seed, { parts }); this.id = looksKey(seed, parts); }

  show(a: Act, v: Look): void {
    const e = this.frameOf(a, v), m = this.mesh, mat = m.material, h = e.h * e.k * v.stretch;
    if (!mat.map) mat.needsUpdate = true;
    mat.map = e.map; mat.color.set(v.tint);
    // Virado para a esquerda é o mesmo desenho ao contrário.
    m.scale.set(e.w * e.k * (e.flip ? -1 : 1), h, 1); m.rotation.y = v.yaw;
    const ox = (e.w / 2 - e.ax) * e.k * (e.flip ? -1 : 1), seat = a.seated ? a.perch : undefined, own = !!(this.character && sheetOf(this.character)), perch = own ? undefined : seat;
    // Folha própria já traz as pernas desenhadas, com o quadril no meio do quadro. De frente, o desenho vem um pouco na direção de quem olha,
    // pela mesma linha do olhar: fica igual na tela e o assento não esconde as canelas.
    const l = Math.hypot(a.face[0], a.face[1]) || 1, fx = a.face[0] / l, fz = a.face[1] / l, near = own && seat ? Math.max(0, fx * Math.sin(v.yaw) + fz * Math.cos(v.yaw)) * (seat.knee + 0.1) : 0;
    // Sentado, o desenho termina no quadril e pousa no assento; daí para baixo são as pernas, viradas para onde ele olha.
    this.crop(perch ? (e.h - e.ay + LAP) / e.h : 0);
    const up = (e.ay - e.h / 2) * e.k * v.stretch, lift = (perch ? perch.h + 0.05 - LAP * e.k * v.stretch : seat ? 0.02 + Math.max(0, seat.h - 0.47) + near * Math.sqrt(v.stretch * v.stretch - 1) : a.seated ? 0.12 : 0.02) + a.rise;
    const hip = seat?.hip ?? 0;
    m.position.set(a.x + fx * hip + Math.cos(v.yaw) * ox + Math.sin(v.yaw) * near, up + lift, a.z + fz * hip - Math.sin(v.yaw) * ox + Math.cos(v.yaw) * near);
    const reach = !seat && !own ? a.reach : undefined;
    this.legs.visible = !!(perch || reach) && this.mask > 0.5;
    if (perch) { this.legs.geometry = this.wardrobe.legs(this.id, this.seed, this.look, perch); this.legs.material.color.set(v.tint); this.legs.position.set(a.x + fx * hip, a.rise, a.z + fz * hip); this.legs.rotation.y = Math.atan2(fx, fz); }
    // Esfrega as mãos debaixo da água.
    if (reach) { const rub = Math.sin(a.t * 14) * 0.012; this.legs.geometry = this.wardrobe.arms(this.id, this.look, reach); this.legs.material.color.set(v.tint); this.legs.position.set(a.x + fz * rub, a.rise, a.z - fx * rub); this.legs.rotation.y = Math.atan2(fx, fz); }
    m.visible = this.mask > 0.02; this.blob.visible = this.mask > 0.5;
    this.blob.position.set(a.x + fx * hip, 0.045 + (a.rise > 0.01 && !a.perch ? lift : 0), a.z + fz * hip);
    this.top = up + lift + h / 2 - e.top * e.k * v.stretch;
  }
  private frameOf(a: Act, v: Look): Frame {
    const rel = Math.atan2(a.face[0], a.face[1]) - v.yaw, sheet = this.character ? sheetOf(this.character) : null;
    if (sheet) { this.facing = a.toYou ? 'S' : facingOf(rel, this.facing); return sheet.frame(this.facing, animOf(a.pose, a.seated), a.t); }
    const c = Math.cos(rel), s = Math.sin(rel);
    return this.wardrobe.frame(this.id, this.seed, this.look, a.toYou ? 'down' : Math.abs(c) >= Math.abs(s) * 0.9 ? (c > 0 ? 'down' : 'up') : s > 0 ? 'right' : 'left', a);
  }
  /** Mostra só a faixa do meio do boneco: é o vão da porta que abre ou fecha. */
  clip(m: number): void {
    if (this.mask === m) return;
    this.mask = m;
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute, uv = this.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) { const k = i % 2 ? 0.5 : -0.5; pos.setX(i, k * m); uv.setX(i, 0.5 + k * m); }
    pos.needsUpdate = uv.needsUpdate = true;
  }
  private crop(c: number): void {
    if (this.cut === c) return;
    this.cut = c;
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute, uv = this.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    for (const i of [2, 3]) { pos.setY(i, c - 0.5); uv.setY(i, c); }
    pos.needsUpdate = uv.needsUpdate = true;
  }
  dispose(): void { this.group.remove(this.mesh, this.blob, this.legs); this.legs.material.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Rosto para o painel. Sempre um canvas novo: quem recebe pode pôr na página e estilizar. A folha que chega depois troca o desenho nele mesmo. */
export function portrait(seed: number, character?: string, parts?: AppearanceParts): HTMLCanvasElement {
  const out = document.createElement('canvas'), paint = (src: HTMLCanvasElement): void => { out.width = src.width; out.height = src.height; out.getContext('2d')!.drawImage(src, 0, 0); };
  const sheet = character ? sheetOf(character, () => { const s = sheetOf(character); if (s) paint(s.bust(2)); }) : null;
  paint(sheet ? sheet.bust(2) : avatarCanvas(seed, { scale: 3, ...(parts ? { parts } : {}) }));
  return out;
}
