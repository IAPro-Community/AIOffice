// Palco 3D: desenha o documento de cena. Não guarda regra nenhuma do editor.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { DirectoryLine, RoomTag } from '../../app/contracts.ts';
import type { QuotaAccount } from '@aioffice3/protocol';
import type { ScreenMode } from '@aioffice/client/src/art/index.ts';
import { CATALOG } from '../model/catalog.ts';
import { ledCuts, ledGlow, ledLevel, ledRuns, ledShades, wallBehind, type Shade } from '../model/ink.ts';
import { lighter, Pulse, type Quality } from '../model/pulse.ts';
import { quotaMood, quotaViews, STATE_COLOR, type QuotaView } from '../model/quota.ts';
import { roomColor } from '../model/rooms.ts';
import {
  HALF, heightOf, INNER_T, rectOf, supportOf, WALL_T, wallFrame, wallItemSize,
  type Asset, type FloorItem, type FloorPaint, type OfficeScene, type Palette, type Rect, type TimeOfDay, type Wall, type WallItem,
  roomAt,
} from '../model/scene.ts';
import { freeRuns, propOf, type Prop, type Season } from '../model/season.ts';
import { boardLines, plateRoom, plateText, signRows } from '../model/wayfind.ts';
import { Screens } from './activity.ts';
import { furnitureGeometry } from './furniture.ts';
import { Kit, Materials, type Bucket } from './kit.ts';
import { QuotaPanel, type QuotaKind } from './quota.ts';
import { crownGeometry, garland, propGeometry, rugMotif, SkyView, TINTS, TRIM_H, type Themed } from './season.ts';
import { artCanvas, buildDirectory, buildPlate, buildSign, buildWaySign, signColor } from './signs.ts';
import { floorSurface, wallSurface } from './textures.ts';

/** Peças com texto próprio: a face é um canvas só delas. */
const WRITTEN = new Set(['room_nameplate', 'floor_directory', 'corridor_sign', 'quota_wall', 'quota_board']);
const isQuota = (id: string): id is QuotaKind => id === 'quota_wall' || id === 'quota_board';

export type CutMode = 'auto' | 'full' | 'low';
export type Hit =
  | { type: 'item'; id: string }
  | { type: 'wallItem'; id: string }
  | { type: 'wall'; id: string; side: 1 | -1; at: number; y: number }
  | { type: 'floor'; x: number; z: number };

export type Ghost = { kind: 'floor'; item: FloorItem; ok: boolean; extra?: FloorItem[] } | { kind: 'wall'; item: WallItem; ok: boolean };
export type Selection = { kind: 'item' | 'wallItem' | 'wall'; id: string } | null;

interface LightWant { x: number; y: number; z: number; color: string; power: number }
interface WallView { key: string; wall: Wall; group: THREE.Group; low: THREE.Object3D[]; full: THREE.Object3D[]; f: number; target: number; h: number }
/** Vão de uma passagem em divisória, em metros ao longo da parede. */
interface Hole { from: number; to: number; top: number }

const LOOK: Record<TimeOfDay, { sun: string; sunI: number; dir: [number, number, number]; sky: string; ground: string; hemi: number; env: number; lamps: number; view: number; bloom: number; back: number }> = {
  day: { sun: '#fff0d8', sunI: 2.7, dir: [-0.55, 1.15, 0.75], sky: '#eaf2ff', ground: '#c7ad90', hemi: 1.35, env: 0.3, lamps: 0.12, view: 1.25, bloom: 0, back: 1 },
  dusk: { sun: '#ff9a58', sunI: 1.9, dir: [-0.95, 0.75, 0.55], sky: '#a99ad0', ground: '#7a4e42', hemi: 1.0, env: 0.2, lamps: 0.85, view: 1.15, bloom: 0.28, back: 0.62 },
  night: { sun: '#8ea2ff', sunI: 0.75, dir: [-0.5, 1.2, 0.6], sky: '#6472c4', ground: '#2f2a50', hemi: 1.2, env: 0.14, lamps: 1.15, view: 0.95, bloom: 0.42, back: 1 },
};
const NIGHT_BACK = new THREE.Color('#20243c');
const POOL = 8;
/** O que cada visual gasta: pontos por pixel da tela, luzes acesas ao mesmo tempo, lado do mapa de sombra (0 = sem) e quadros por segundo quando só os bonecos andam. */
const SPEND: Record<Quality, { dpr: number; lamps: number; shadow: number; fps: number }> = {
  full: { dpr: 2, lamps: POOL, shadow: 2048, fps: Infinity },
  light: { dpr: 1.25, lamps: 3, shadow: 1024, fps: 30 },
  min: { dpr: 1, lamps: 0, shadow: 0, fps: 30 },
};
const LOW = 0.1;
/** Quanto escurece uma sala de luz apagada: de dia ainda entra claridade. */
const DIM: Record<TimeOfDay, number> = { day: 0.24, dusk: 0.4, night: 0.52 };

function softBox(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const dx = Math.max(0, Math.abs(x - 31.5) - 18) / 13.5, dy = Math.max(0, Math.abs(y - 31.5) - 18) / 13.5;
    img.data[(y * 64 + x) * 4 + 3] = 255 * Math.max(0, 1 - Math.hypot(dx, dy)) ** 1.6;
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
/** Brilho da fita de LED na parede: malha dividida onde ele enfraquece, para as letras do letreiro ficarem sobre a cor da parede. */
function washOf(shades: readonly Shade[], x0: number, x1: number, y0: number, y1: number): THREE.BufferGeometry {
  const xs = ledCuts(shades, x0, x1, false), ys = ledCuts(shades, y0, y1, true), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [];
  for (const y of ys) for (const x of xs) { const k = ledLevel(shades, x, y); pos.push(x, y, 0); uv.push((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)); col.push(k, k, k); }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + xs.length; ix.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setIndex(ix);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
function fade(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d')!, k = g.createLinearGradient(0, 0, 0, 64);
  k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.3, 'rgba(255,255,255,.42)'); k.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = k; g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 220);
  readonly controls: OrbitControls;
  readonly mats = new Materials();
  /** Telas dos monitores que acompanham o trabalho de quem senta ali. */
  readonly screens = new Screens();
  private shown: ReadonlyMap<string, ScreenMode> | null = null;
  private shownKey = '';
  /** Chamado a cada quadro no modo ao vivo. */
  onFrame: ((dt: number, t: number) => void) | null = null;
  onView: (() => void) | null = null;
  live = false;
  quality: Quality = 'full';
  /** O aparelho não acompanhou e o visual baixou sozinho. */
  onSlow: ((now: Quality) => void) | null = null;
  /** Desce sozinho até onde precisar. Quem escolheu o visual na mão manda: aí fica desligado. */
  adapt = true;
  private readonly pulse = new Pulse();
  /** Tempo que os bonecos ainda não andaram, no visual que desenha menos quadros. */
  private owed = 0;

  private doc!: OfficeScene;
  private dirty = true;
  private last = 0;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private readonly sun = new THREE.DirectionalLight();
  private readonly hemi = new THREE.HemisphereLight();
  private readonly pool: THREE.PointLight[] = [];
  /** Depois de cada quadro desenhado: placas em HTML acompanham a câmera. */
  onDraw: (() => void) | null = null;
  /** A placa de vídeo derrubou o desenho (`true`) ou ele acabou de voltar (`false`). */
  onLost: ((lost: boolean) => void) | null = null;
  private readonly zonesG = new THREE.Group();
  private readonly dimG = new THREE.Group();
  /** Salas sem ninguém, de luz apagada. */
  private empty = new Set<string>();
  private dimKey = '';
  private tags = new Map<string, RoomTag>();
  private readonly itemsG = new THREE.Group();
  private readonly wallItemsG = new THREE.Group();
  private readonly wallsG = new THREE.Group();
  private readonly floorG = new THREE.Group();
  private readonly helpers = new THREE.Group();
  private readonly ghostG = new THREE.Group();
  private readonly selG = new THREE.Group();
  private grid: THREE.LineSegments | null = null;
  private readonly itemViews = new Map<string, { key: string; group: THREE.Group }>();
  private readonly wallViews = new Map<string, WallView>();
  private readonly hangViews = new Map<string, { key: string; group: THREE.Group; wallId: string; side: number; sign: boolean; y: number; stay: boolean; drop: number }>();
  /** Sombra de contato de todos os móveis de chão, num desenho só. */
  private contact: THREE.InstancedMesh | null = null;
  private floorKey = '';
  private skyKey = '';
  private sky: SkyView | null = null;
  /** Quando a vista da janela foi redesenhada pela última vez, em segundos. */
  private skyAt = 0;
  private season: Season = 'none';
  private brandKey = '';
  private lights: LightWant[] = [];
  private hidden = new Set<string>();
  private cut: CutMode = 'auto';
  private readonly ray = new THREE.Raycaster();
  private readonly aoMat = new THREE.MeshBasicMaterial({ map: softBox(), color: '#120a08', transparent: true, opacity: 0.42, depthWrite: false });
  private readonly fadeTex = fade();
  private lines: readonly DirectoryLine[] = [];
  /** Portas de elevador: 0 fechada, 1 aberta. */
  private readonly lifts = new Map<string, number>();
  private held = new Set<string>();
  private quotas: { list: readonly QuotaAccount[]; skew: number; views: QuotaView[]; key: string; minute: number } = { list: [], skew: 0, views: [], key: '[]', minute: 0 };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private defaultBrand: Asset | null = null;
  private readonly size = new THREE.Vector2();
  private readonly watch: ResizeObserver;

  constructor(readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    host.append(this.renderer.domElement);
    // Registrados depois do Three: quando `back` roda, o renderer dele já está de pé de novo.
    this.renderer.domElement.addEventListener('webglcontextlost', this.gone);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.back);
    this.reflect();

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.floorG, this.wallsG, this.itemsG, this.wallItemsG, this.zonesG, this.dimG, this.helpers, this.ghostG, this.selG);
    for (let i = 0; i < POOL; i++) { const l = new THREE.PointLight('#fff', 0, 7, 1.7); this.pool.push(l); this.scene.add(l); }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, minPolarAngle: 0.25, maxPolarAngle: 1.25, minDistance: 5, maxDistance: 80, screenSpacePanning: false, zoomToCursor: true });
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.addEventListener('change', () => { this.clampTarget(); this.updateCut(); this.dirty = true; this.onView?.(); });

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.55, 1.05);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.mats.onTexture = () => this.invalidate();
    this.controls.addEventListener('start', () => { this.fly = null; });
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(host);
    this.resize();
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }

  /** Sem placa de vídeo no momento: nada do que for desenhado aparece. */
  get lost(): boolean { return this.renderer.getContext().isContextLost(); }
  /** O Three reenvia formas e texturas sozinho. O que foi pintado na própria placa (reflexos e sombra) sai aqui e se refaz na volta. */
  private readonly gone = (): void => {
    this.scene.environment?.dispose(); this.scene.environment = null;
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    this.onLost?.(true);
  };
  private readonly back = (): void => {
    this.reflect(); this.invalidate(true); this.resize();
    this.onLost?.(false);
  };
  private reflect(): void {
    const pm = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = pm.fromScene(room, 0.04).texture;
    room.dispose(); pm.dispose();
  }

  setDefaultBrand(a: Asset): void { this.defaultBrand = a; this.brandKey = ''; if (this.doc) this.syncBrand(); }
  invalidate(shadows = false): void { this.dirty = true; if (shadows) this.renderer.shadowMap.needsUpdate = true; }

  private resize(): void {
    const w = Math.max(2, this.host.clientWidth), h = Math.max(2, this.host.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, SPEND[this.quality].dpr);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, true);
    this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
    this.size.set(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.dirty = true;
    if (this.live) this.onFrame?.(0, 0);
    this.draw();
    this.onView?.();
  }
  setQuality(q: Quality): void {
    const { shadow } = SPEND[q];
    this.quality = q; this.pulse.reset();
    this.sun.castShadow = shadow > 0;
    if (shadow) this.sun.shadow.mapSize.setScalar(shadow);
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    if (this.doc) this.syncLights();
    this.resize(); this.invalidate(true);
  }

  // -------------------------------------------------------------- câmera

  /** Enquadra o andar inteiro, ou só um pedaço dele. */
  /** Tamanho do que está desenhado agora. */
  get floorSize(): { w: number; d: number } { return this.doc.size; }
  frame(instant = false, part?: Rect): void {
    const x0 = (part?.x ?? 0) * HALF, z0 = (part?.z ?? 0) * HALF, w = (part?.w ?? this.doc.size.w) * HALF, d = (part?.d ?? this.doc.size.d) * HALF;
    const aspect = this.camera.aspect, vf = THREE.MathUtils.degToRad(this.camera.fov) / 2, hf = Math.atan(Math.tan(vf) * aspect);
    const yaw = aspect < 0.8 ? 0.42 : 0.6, pitch = aspect < 0.8 ? 0.72 : 0.86;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch));
    const target = new THREE.Vector3(x0 + w / 2, 0.7, z0 + d / 2);
    // Menor distância em que os oito cantos cabem no quadro.
    const right = new THREE.Vector3(dir.z, 0, -dir.x).normalize(), up = new THREE.Vector3().crossVectors(dir, right);
    let dist = 6;
    for (const x of [-0.2, w + 0.2]) for (const z of [-0.2, d + 0.2]) for (const y of [0, z < 1 || x < 1 ? this.doc.wallHeight : 0.3]) {
      const v = new THREE.Vector3(x0 + x, y, z0 + z).sub(target), depth = v.dot(dir);
      dist = Math.max(dist, depth + (Math.abs(v.dot(right)) * 1.06) / Math.tan(hf), depth + (Math.abs(v.dot(up)) * 1.12) / Math.tan(vf));
    }
    const pos = target.clone().addScaledVector(dir, dist);
    if (!part) this.controls.maxDistance = Math.max(30, dist * 1.8);
    this.go(pos, target, instant);
  }
  /** Leva a câmera até lá: voando, ou de uma vez com "reduzir movimento" ligado. */
  private go(pos: THREE.Vector3, target: THREE.Vector3, instant = false): void {
    if (instant || this.calm.matches) { this.fly = null; this.controls.target.copy(target); this.camera.position.copy(pos); this.controls.update(); this.updateCut(true); }
    else this.fly = { t: 0, p0: this.camera.position.clone(), p1: pos, t0: this.controls.target.clone(), t1: target };
    this.dirty = true;
  }
  private fly: { t: number; p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3 } | null = null;
  turn(step: number): void {
    const off = this.camera.position.clone().sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), step * (Math.PI / 4));
    this.go(this.controls.target.clone().add(off), this.controls.target.clone());
  }
  zoom(f: number): void {
    const off = this.camera.position.clone().sub(this.controls.target);
    off.setLength(THREE.MathUtils.clamp(off.length() * f, this.controls.minDistance, this.controls.maxDistance));
    this.go(this.controls.target.clone().add(off), this.controls.target.clone());
  }
  /** Chega perto de um ponto do chão, mantendo o ângulo da vista. */
  lookAt(x: number, z: number): void {
    const target = new THREE.Vector3(x, 0.9, z), off = this.camera.position.clone().sub(this.controls.target);
    off.setLength(THREE.MathUtils.clamp(off.length(), this.controls.minDistance, 13));
    this.go(target.clone().add(off), target);
  }
  /** Vai junto com quem anda. Quem arrastou a vista para longe dele fica onde está. */
  carry(x0: number, z0: number, x: number, z: number): void {
    const aim = this.fly?.t1 ?? this.controls.target;
    if (Math.hypot(aim.x - x0, aim.z - z0) > 1.5) return;
    const by = new THREE.Vector3(x - x0, 0, z - z0);
    if (this.fly) { this.fly.t1.add(by); this.fly.p1.add(by); }
    else { this.controls.target.add(by); this.camera.position.add(by); this.camera.updateMatrixWorld(); }
    this.dirty = true;
  }
  /** Chega de frente a uma peça da parede; já estando lá, volta para o andar inteiro. */
  face(id: string): boolean {
    const it = this.doc.wallItems.find((i) => i.id === id), g = this.hangViews.get(id)?.group;
    if (!it || !g) return false;
    const s = wallItemSize(this.doc, it), vf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2), polar = 1.2;
    const dist = Math.max(this.controls.minDistance, (s.h * 0.72) / vf, (s.w * 0.62) / (vf * this.camera.aspect));
    const target = new THREE.Vector3(g.position.x, it.y, g.position.z), pos = new THREE.Vector3().setFromSphericalCoords(dist, polar, g.rotation.y).add(target);
    if (this.camera.position.distanceTo(pos) < 0.8) { this.frame(); return false; }
    this.go(pos, target);
    return true;
  }
  private clampTarget(): void {
    if (!this.doc) return;
    const t = this.controls.target, w = this.doc.size.w * HALF, d = this.doc.size.d * HALF;
    const x = THREE.MathUtils.clamp(t.x, -1, w + 1), z = THREE.MathUtils.clamp(t.z, -1, d + 1), y = THREE.MathUtils.clamp(t.y, 0, 2.5);
    this.camera.position.x += x - t.x; this.camera.position.y += y - t.y; this.camera.position.z += z - t.z;
    t.set(x, y, z);
  }

  // -------------------------------------------------------------- quadro

  private tick(ms: number): void {
    const t = ms / 1000, gap = t - this.last, dt = Math.min(0.1, gap || 0.016);
    this.last = t;
    // Sem placa de vídeo, o escritório para onde está e continua daí quando ela voltar.
    if (this.lost) return;
    this.controls.enableDamping = !this.calm.matches;
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt / 0.45);
      const e = 1 - (1 - f.t) ** 3;
      this.controls.target.lerpVectors(f.t0, f.t1, e);
      // Gira em arco: interpola direção e distância em vez de cortar caminho em linha reta.
      const a = new THREE.Spherical().setFromVector3(f.p0.clone().sub(f.t0)), b = new THREE.Spherical().setFromVector3(f.p1.clone().sub(f.t1));
      let dth = b.theta - a.theta; if (dth > Math.PI) dth -= 2 * Math.PI; if (dth < -Math.PI) dth += 2 * Math.PI;
      this.camera.position.setFromSpherical(new THREE.Spherical(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + dth * e)).add(this.controls.target);
      if (f.t >= 1) this.fly = null;
      this.updateCut(); this.dirty = true;
    }
    this.controls.update();
    this.animateWalls(dt); this.animateLifts(dt); this.animateQuotas(dt, t); this.animateSky(t);
    if (this.live && this.onFrame) {
      this.owed = Math.min(0.1, this.owed + dt);
      // Com a câmera mexendo o ritmo é o do monitor; a folga de 10% não deixa perder a vez por um triz.
      if (this.dirty || this.owed >= 0.9 / SPEND[this.quality].fps) { this.onFrame(this.owed, t); this.owed = 0; this.dirty = true; }
      const next = this.adapt && this.pulse.beat(gap) ? lighter(this.quality) : null;
      if (next) { this.setQuality(next); this.onSlow?.(next); }
    } else this.pulse.reset();
    if (this.dirty) this.draw();
  }
  draw(): void {
    if (!this.doc || this.lost) return;
    this.dirty = false;
    if (this.quality === 'full' && LOOK[this.doc.time].bloom > 0) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    this.onDraw?.();
  }

  /** Neve, aurora e fogos lá fora, devagar: só no visual completo, com gente na cena e movimento liberado. */
  private animateSky(t: number): void {
    if (!this.sky?.moves || !this.live || this.quality !== 'full' || this.calm.matches || t - this.skyAt < 0.2) return;
    this.skyAt = t; this.sky.paint(t); this.mats.skyMoved(); this.dirty = true;
  }
  /** Cenário de época em vigor. É só da tela: o documento não muda. */
  setSeason(s: Season): void {
    if (s === this.season) return;
    this.season = s;
    if (this.doc) { this.syncLook(); this.sync(this.doc); }
  }

  setCut(c: CutMode): void { this.cut = c; this.updateCut(); this.dirty = true; }
  private updateCut(now = false): void {
    if (!this.doc) return;
    const cam = this.camera.position;
    const busy = new Set(this.doc.wallItems.filter((i) => !this.stays(i)).map((i) => `${i.wallId}${i.side}`));
    for (const v of this.wallViews.values()) {
      const f = wallFrame(v.wall);
      const toCam = (cam.x - f.ox) * f.nx + (cam.z - f.oz) * f.nz;
      let t = 1;
      if (v.wall.kind === 'solid') {
        if (this.cut === 'low') t = LOW / v.h;
        else if (this.cut === 'auto') t = v.wall.shell ? (toCam < 0 ? LOW / v.h : 1) : busy.has(`${v.wall.id}${toCam >= 0 ? 1 : -1}`) ? 1 : 1.05 / v.h;
      }
      v.target = t;
      if (now) v.f = t;
    }
    if (now) this.applyWalls();
  }
  private animateWalls(dt: number): void {
    let moving = false;
    const step = this.calm.matches ? 1 : Math.min(1, dt * 11);
    for (const v of this.wallViews.values()) if (Math.abs(v.f - v.target) > 0.002) { v.f += (v.target - v.f) * step; if (Math.abs(v.f - v.target) <= 0.002) v.f = v.target; moving = true; }
    // Refazer a sombra a cada quadro custa a cena inteira de novo: no visual leve ela espera a parede parar.
    if (moving) { this.applyWalls(); this.invalidate(this.quality === 'full' || ![...this.wallViews.values()].some((v) => v.f !== v.target)); }
  }
  /** Elevadores que precisam ficar abertos agora; os outros fecham sozinhos. */
  holdLifts(ids: Set<string>): void { this.held = ids; }
  liftOpen(id: string): number { return this.lifts.get(id) ?? 0; }
  private animateLifts(dt: number): void {
    for (const id of this.held) if (!this.lifts.has(id)) this.lifts.set(id, 0);
    for (const [id, f] of this.lifts) {
      const to = this.held.has(id) ? 1 : 0, n = f + Math.sign(to - f) * Math.min(Math.abs(to - f), this.calm.matches ? 1 : dt / 0.5);
      if (n === 0 && !to) this.lifts.delete(id); else this.lifts.set(id, n);
      if (n !== f || !n) { const v = this.hangViews.get(id); if (v) this.slide(v.group, n); this.dirty = true; }
    }
  }
  /** Recolhe as folhas para dentro do batente. */
  private slide(g: THREE.Group, open: number): void {
    const leaves = g.userData.leaves as THREE.Object3D[] | undefined, e = open * open * (3 - 2 * open), k = 1 - 0.9 * e;
    leaves?.forEach((l, i) => { const s = i ? 1 : -1; l.scale.x = k; l.position.x = -0.16 + s * (0.51 - 0.25 * k); });
  }
  /** Cotas das contas, como a central leu. `now` é o relógio dela. */
  setQuotas(list: readonly QuotaAccount[], now = Date.now()): void { this.quotas.list = list; this.quotas.skew = now - Date.now(); this.refreshQuotas(); }
  private refreshQuotas(): void {
    const q = this.quotas, now = Date.now(), views = quotaViews(q.list, now + q.skew), key = JSON.stringify(views);
    q.minute = Math.floor(now / 60_000);
    if (key === q.key) return;
    q.key = key; q.views = views;
    for (const p of this.panels()) p.update(views);
    if (this.doc) this.syncLights();
    this.dirty = true;
  }
  private *panels(): Generator<QuotaPanel> { for (const v of this.hangViews.values()) if (v.group.userData.quota) yield v.group.userData.quota as QuotaPanel; }
  private animateQuotas(dt: number, t: number): void {
    // A contagem até renovar anda sozinha, sem esperar leitura nova.
    if (Math.floor(Date.now() / 60_000) !== this.quotas.minute) this.refreshQuotas();
    const glow = !this.doc || this.doc.time === 'day' ? 1 : this.doc.time === 'dusk' ? 1.2 : 1.35;
    for (const p of this.panels()) if (p.tick(dt, t, glow, this.calm.matches)) this.dirty = true;
  }
  private applyWalls(): void {
    for (const v of this.wallViews.values()) { for (const o of v.low) o.scale.y = v.f; for (const o of v.full) o.visible = v.f > 0.985; }
    for (const [id, h] of this.hangViews) {
      const v = this.wallViews.get(h.wallId), f = v?.f ?? 1;
      h.group.visible = f > (h.stay ? 0.3 : 0.985) && !this.hidden.has(id);
      // A placa desce junto quando a divisória abaixa.
      if (h.stay && h.sign && v) h.group.position.y = Math.min(h.y, Math.max(0.3, f * v.h - h.drop));
    }
  }
  /** Passagem ou placa em divisória: continua à vista com a parede a meia altura. */
  private stays(it: WallItem): boolean { return this.passIn(it) || (it.catalogId === 'room_nameplate' || it.catalogId === 'corridor_sign') && !this.doc.walls.find((w) => w.id === it.wallId)?.shell; }
  /** Passagem em divisória: fica no meio da parede, aberta. */
  private passIn(it: WallItem): boolean { return !!CATALOG[it.catalogId].pass && this.doc.walls.some((w) => w.id === it.wallId && !w.shell); }
  private holesOf(wall: Wall): Hole[] {
    if (wall.shell) return [];
    return this.doc.wallItems.filter((i) => i.wallId === wall.id && CATALOG[i.catalogId].pass).map((i) => {
      const s = wallItemSize(this.doc, i);
      return { from: i.at - s.w / 2 + 0.02, to: i.at + s.w / 2 - 0.02, top: i.y + s.h / 2 - 0.02 };
    }).sort((a, b) => a.from - b.from);
  }


  // -------------------------------------------------------------- documento → malhas

  sync(doc: OfficeScene): void {
    const prev = this.doc;
    this.doc = doc;
    if (!prev || prev.time !== doc.time || prev.size !== doc.size || prev.style.backdrop !== doc.style.backdrop) this.syncLook();
    this.syncFloor(); this.syncWalls(); this.syncItems(); this.syncHangs(); this.syncBrand(); this.syncLights(); this.syncDim();
    this.updateCut(!prev); this.applyWalls();
    this.invalidate(true);
  }

  private syncLook(): void {
    const { time, size, style } = this.doc, L = LOOK[time], w = size.w * HALF, d = size.d * HALF;
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI;
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemi;
    this.scene.environmentIntensity = L.env;
    const back = new THREE.Color(style.backdrop).multiplyScalar(L.back);
    // Fundo claro à noite vira azul-escuro; o que já é escuro fica como está.
    if (time === 'night') back.lerp(NIGHT_BACK, 0.96 * Math.min(1, 3 * (0.2126 * back.r + 0.7152 * back.g + 0.0722 * back.b)));
    this.scene.background = back;
    const R = Math.hypot(w, d) / 2 + 1.5, dir = new THREE.Vector3(...L.dir).normalize();
    this.sun.target.position.set(w / 2, 0, d / 2); this.sun.position.copy(this.sun.target.position).addScaledVector(dir, R + 12);
    Object.assign(this.sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 2 + 24 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.bloom.strength = L.bloom;
    const sky = `${time}|${this.season}`;
    if (this.skyKey !== sky) { this.skyKey = sky; this.sky = new SkyView(time, this.season); this.mats.setSky(this.sky.canvas, L.view); }
    this.aoMat.opacity = time === 'night' ? 0.55 : 0.4;
  }

  private floorMaterial(p: FloorPaint): THREE.MeshStandardMaterial {
    const s = floorSurface(p);
    return new THREE.MeshStandardMaterial({ map: s.map, roughness: s.rough, metalness: 0, ...(s.emissive ? { emissiveMap: s.emissive, emissive: new THREE.Color('#fff'), emissiveIntensity: this.doc.time === 'day' ? 0.5 : 1.3 } : {}) });
  }
  private slab(x: number, z: number, w: number, d: number, y: number, m: THREE.Material): THREE.Mesh {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x + w / 2, 0, z + d / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
    const mesh = new THREE.Mesh(g, m); mesh.position.y = y; mesh.receiveShadow = true;
    return mesh;
  }
  private syncFloor(): void {
    const { floor, patches, size, time } = this.doc, key = JSON.stringify([floor, patches, size, time]);
    if (key === this.floorKey) return;
    this.floorKey = key;
    clear(this.floorG);
    const w = size.w * HALF, d = size.d * HALF;
    this.floorG.add(this.slab(0, 0, w, d, 0, this.floorMaterial(floor)));
    // Só `units`: o `factor` cresce com o tamanho do pixel e, de longe em tela simples, punha o piso por cima do tapete.
    patches.forEach((p, i) => { const m = this.slab(p.x * HALF, p.z * HALF, p.w * HALF, p.d * HALF, 0.002 + i * 0.0006, this.floorMaterial(p.floor)); Object.assign(m.material, { polygonOffset: true, polygonOffsetUnits: -2 - i }); this.floorG.add(m); });
    const T = WALL_T, base = new THREE.Mesh(new THREE.BoxGeometry(w + T * 2, 0.3, d + T * 2), new THREE.MeshStandardMaterial({ color: '#2a2c35', roughness: 0.9 }));
    base.position.set(w / 2, -0.155, d / 2);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w + 3.4, d + 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.aoMat.map, color: '#000', transparent: true, opacity: 0.32, depthWrite: false }));
    shadow.position.set(w / 2, -0.32, d / 2);
    this.floorG.add(base, shadow);
    // Sombra de contato no pé das paredes.
    for (const id of ['n', 'e', 's', 'w']) {
      const f = wallFrame(this.doc.walls.find((k) => k.id === id)!);
      const g = new THREE.PlaneGeometry(f.length, 0.55).rotateX(-Math.PI / 2).translate(f.length / 2, 0, 0.275);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.fadeTex, color: '#120a08', transparent: true, opacity: 0.3, depthWrite: false }));
      m.position.set(f.ox, 0.008, f.oz); m.rotation.y = Math.atan2(f.nx, f.nz); m.renderOrder = 1;
      this.floorG.add(m);
    }
    if (this.grid) { this.grid.geometry.dispose(); this.helpers.remove(this.grid); }
    const pts: number[] = [], col: number[] = [];
    const line = (a: number[], b: number[], strong: boolean) => { pts.push(...a, ...b); const v = strong ? 0.5 : 0.2; col.push(1, 1, 1, v, 1, 1, 1, v); };
    for (let i = 0; i <= size.w; i++) line([i * HALF, 0, 0], [i * HALF, 0, d], i % 2 === 0);
    for (let i = 0; i <= size.d; i++) line([0, 0, i * HALF], [w, 0, i * HALF], i % 2 === 0);
    const gg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    this.grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }));
    this.grid.position.y = 0.012; this.grid.visible = this.gridOn; this.helpers.add(this.grid);
  }
  private gridOn = false;
  setGrid(on: boolean): void { this.gridOn = on; if (this.grid) this.grid.visible = on; this.dirty = true; }

  private syncWalls(): void {
    const seen = new Set<string>();
    for (const wall of this.doc.walls) {
      seen.add(wall.id);
      const h = heightOf(this.doc, wall), holes = this.holesOf(wall), busy = this.season === 'none' ? [] : this.busyTop(wall, h, holes), key = JSON.stringify([wall, h, holes, this.doc.time, this.doc.style.palette.metal, this.season, busy, wall.paint.led ? [ledShades(this.doc, wall.id, 1), ledShades(this.doc, wall.id, -1)] : 0]);
      const old = this.wallViews.get(wall.id);
      if (old?.key === key) continue;
      if (old) { this.wallsG.remove(old.group); clear(old.group); }
      const v = this.buildWall(wall, h, key, holes);
      if (this.season !== 'none' && h > 2) this.trimWall(v, this.season, busy);
      v.f = v.target = old && old.h === h ? old.f : 1;
      this.wallViews.set(wall.id, v); this.wallsG.add(v.group);
    }
    for (const [id, v] of this.wallViews) if (!seen.has(id)) { this.wallsG.remove(v.group); clear(v.group); this.wallViews.delete(id); }
  }
  /** Pedaços do alto da parede onde o enfeite não cabe: [de, até, lado]. */
  private busyTop(wall: Wall, h: number, holes: Hole[]): [number, number, 1 | -1][] {
    const out: [number, number, 1 | -1][] = [];
    for (const o of holes) if (o.top > h - TRIM_H) out.push([o.from, o.to, 1], [o.from, o.to, -1]);
    for (const it of this.doc.wallItems) {
      if (it.wallId !== wall.id || CATALOG[it.catalogId].pass) continue;
      const s = wallItemSize(this.doc, it), lift = it.catalogId === 'elevator_door';
      if (lift) out.push([it.at - 0.6, it.at + 0.28, it.side]); else if (it.y + s.h / 2 > h - TRIM_H) out.push([it.at - s.w / 2 - 0.04, it.at + s.w / 2 + 0.04, it.side]);
    }
    return out;
  }
  /** Festão do cenário no alto da parede. Some junto quando ela abaixa. */
  private trimWall(v: WallView, season: Themed, busy: readonly [number, number, 1 | -1][]): void {
    const { wall, h } = v, L = wallFrame(wall).length, k = new Kit(), pad = wall.shell ? 0.03 : 0.1, glass = wall.kind === 'glass';
    for (const s of wall.shell || glass ? [1] as const : [1, -1] as const) {
      const runs = freeRuns([[pad, L - pad]], busy.filter((b) => glass || b[2] === s).map(([a, b]) => [a, b] as const)), wide = runs.reduce<[number, number] | null>((m, r) => (!m || r[1] - r[0] > m[1] - m[0] ? r : m), null);
      for (const r of runs) garland(k, season, r[0], r[1], h, glass ? 0.03 : wall.shell ? 0 : (INNER_T / 2) * s, s, this.doc.time === 'night', [!glass && r[0] === pad, !glass && r[1] === L - pad], r === wide && !glass && r[1] - r[0] > 2);
    }
    for (const m of this.dress(k.build())) { m.userData.trim = true; v.group.add(m); v.full.push(m); }
  }
  /** Malhas de enfeite: não entram na mira, para o clique achar o que está atrás. */
  private dress(parts: Map<Bucket, THREE.BufferGeometry>): THREE.Mesh[] {
    return [...parts].map(([b, geo]) => { const m = new THREE.Mesh(geo, this.mats.get(b)); m.raycast = () => {}; m.receiveShadow = b !== 'glow'; return m; });
  }
  private buildWall(wall: Wall, h: number, key: string, holes: Hole[]): WallView {
    const f = wallFrame(wall), L = f.length, group = new THREE.Group(), low: THREE.Object3D[] = [], full: THREE.Object3D[] = [];
    group.position.set(f.ox, 0, f.oz); group.rotation.y = Math.atan2(f.nx, f.nz);
    // Trechos cheios entre os vãos: [de, até].
    const parts: [number, number][] = [];
    let from = 0;
    for (const o of holes) { if (o.from > from + 0.01) parts.push([from, o.from]); from = Math.max(from, o.to); }
    if (from < L - 0.01) parts.push([from, L]);
    const T = wall.shell ? WALL_T : INNER_T, ext = wall.shell ? WALL_T : 0;
    const surf = wallSurface(wall.paint);
    const paint = new THREE.MeshStandardMaterial({ map: surf.map, roughness: surf.rough });
    // O cenário só tinge de leve: a cor escolhida continua sendo a da parede.
    if (this.season !== 'none') paint.color.lerp(new THREE.Color(TINTS[this.season].wall), 0.38);
    const cap = new THREE.MeshStandardMaterial({ color: wall.shell ? '#343743' : '#e9e6df', roughness: 0.85 });
    const back = wall.shell ? new THREE.MeshStandardMaterial({ color: '#50535f', roughness: 0.95 }) : paint;
    if (wall.kind === 'glass') {
      const metal = new THREE.MeshStandardMaterial({ color: this.doc.style.palette.metal, roughness: 0.5, metalness: 0.2 });
      const glass = new THREE.MeshStandardMaterial({ color: '#a8d4ec', roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false });
      const pane = (x0: number, x1: number, y0: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h - y0, 0.04), glass); m.position.set((x0 + x1) / 2, (h + y0) / 2, 0); m.userData.wall = wall.id; group.add(m); };
      const bar = (w: number, hh: number, x: number, y: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.07), metal); m.position.set(x, y, 0); m.castShadow = true; m.userData.wall = wall.id; group.add(m); };
      bar(L, 0.07, L / 2, h - 0.035);
      for (const [x0, x1] of parts) {
        const l = x1 - x0, n = Math.max(1, Math.round(l / 1.5));
        pane(x0, x1, 0); bar(l, 0.07, x0 + l / 2, 0.035);
        for (let i = 0; i <= n; i++) bar(0.06, h, THREE.MathUtils.clamp(x0 + (l / n) * i, x0 + 0.03, Math.max(x0 + 0.03, x1 - 0.03)), h / 2);
      }
      for (const o of holes) if (o.top < h - 0.1) pane(o.from, o.to, o.top);
    } else {
      const solid = (x0: number, x1: number, y0: number): THREE.Mesh => {
        const g = new THREE.BoxGeometry(x1 - x0, h - y0, T).translate((x0 + x1) / 2, (h + y0) / 2, wall.shell ? -T / 2 : 0);
        const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), p.getY(i));
        const mesh = new THREE.Mesh(byMaterial(g, wall.shell ? [2, 2, 1, -1, 0, 2] : [0, 0, 1, -1, 0, 0]), [paint, cap, back]);
        mesh.receiveShadow = true; mesh.castShadow = !wall.shell; mesh.userData.wall = wall.id;
        group.add(mesh);
        return mesh;
      };
      parts.forEach(([x0, x1], i) => low.push(solid(x0, x1 + (i === parts.length - 1 ? ext : 0), 0)));
      for (const o of holes) if (o.top < h - 0.02) full.push(solid(o.from, o.to, o.top));
      const sides = wall.shell ? [1] : [1, -1];
      for (const s of sides) {
        const z = wall.shell ? 0 : (T / 2) * s;
        for (const [x0, x1] of parts) {
          const sk = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.1, 0.025), new THREE.MeshStandardMaterial({ color: wall.paint.finish === 'faixa' ? wall.paint.color2 : wall.paint.color, roughness: 0.7 }));
          const tone = (sk.material as THREE.MeshStandardMaterial).color;
          if (this.season === 'none') tone.multiplyScalar(0.72); else tone.set(TINTS[this.season].trim);
          sk.position.set((x0 + x1) / 2, 0.05, z + 0.0125 * s); sk.receiveShadow = true; group.add(sk); full.push(sk);
        }
        if (wall.paint.led) {
          const y = wall.kind === 'half' ? h - 0.05 : h - 0.14, day = this.doc.time === 'day', shades = ledShades(this.doc, wall.id, s as 1 | -1), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(wall.paint.led).multiplyScalar(day ? 1.2 : 2.1) });
          for (const [x0, x1] of ledRuns(shades, L, y)) { const strip = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.035, 0.04), hot); strip.position.set((x0 + x1) / 2, y, z + 0.03 * s); group.add(strip); full.push(strip); }
          const H = Math.min(1.5, h * 0.55);
          for (const [x0, x1] of parts) {
            const glow = new THREE.Mesh(washOf(shades, x0, x1, y - H, y), new THREE.MeshBasicMaterial({ map: this.fadeTex, color: wall.paint.led, vertexColors: true, transparent: true, opacity: ledGlow(day), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            glow.position.z = z + 0.006 * s; group.add(glow); full.push(glow);
          }
        }
      }
    }
    return { key, wall, group, low, full, f: 1, target: 1, h };
  }

  private paletteFor(id: string, color?: string): Palette {
    const p = this.doc.style.palette;
    return color ? { ...p, [CATALOG[id].slot]: color } : p;
  }
  model(id: string, variant: string | undefined, palette: Palette): THREE.Group {
    const g = new THREE.Group(), def = CATALOG[id], v = variant ?? def.variants?.[0].id ?? '';
    for (const [b, geo] of furnitureGeometry(id, v, palette)) {
      const m = new THREE.Mesh(geo, this.mats.get(b));
      const lit = !(b === 'glow' || b === 'sky' || b.startsWith('screen:'));
      if (b.startsWith('screen:')) m.userData.screen = b;
      m.castShadow = lit && b !== 'glass' && def.mount !== 'rug'; m.receiveShadow = lit;
      g.add(m);
    }
    if (id === 'elevator_door') {
      g.userData.leaves = [0, 1].map(() => { const l = new THREE.Group(); for (const [b, geo] of furnitureGeometry(id, 'leaf', palette)) { const m = new THREE.Mesh(geo, this.mats.get(b)); m.castShadow = m.receiveShadow = true; l.add(m); } g.add(l); return l; });
      this.slide(g, 0);
    }
    const brand = id === 'rug_logo' ? [2.3, 1.55] : id === 'tv_dashboard' && v === 'logo' ? [1.5, 0.86] : null;
    if (brand) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mats.get('brand'));
      m.userData.brand = brand; m.userData.own = true;
      if (id === 'rug_logo') { m.rotation.x = -Math.PI / 2; m.position.y = 0.026; m.receiveShadow = true; } else m.position.z = 0.09;
      this.fitBrand(m); g.add(m);
    }
    return g;
  }
  /** Planta trocada pelo enfeite do cenário. */
  private propModel(prop: Prop, big: boolean, season: Themed): THREE.Group {
    const g = new THREE.Group();
    for (const [b, geo] of propGeometry(prop, big, season)) { const m = new THREE.Mesh(geo, this.mats.get(b)); m.castShadow = true; m.receiveShadow = b !== 'glow'; g.add(m); }
    return g;
  }
  /** O que o cenário põe no lugar deste item. Planta alta: só a primeira de cada sala. */
  private propsNow(): Map<string, Prop> {
    const out = new Map<string, Prop>(), rooms = new Set<string>(), { season } = this;
    if (season !== 'none') for (const it of this.doc.items) {
      if (it.catalogId !== 'plant_tall' && it.catalogId !== 'plant_small') continue;
      const r = rectOf(it), room = roomAt(this.doc, (r.x + r.w / 2) * HALF, (r.z + r.d / 2) * HALF)?.id ?? '', tall = it.catalogId === 'plant_tall';
      if (tall && rooms.has(room)) continue;
      const p = propOf(season, it.catalogId, rooms.size);
      if (tall) rooms.add(room);
      if (p) out.set(it.id, p);
    }
    return out;
  }
  private brandAspect = 1;
  private fitBrand(m: THREE.Object3D): void {
    const [w, h] = m.userData.brand as [number, number], k = Math.min(w, h / this.brandAspect);
    m.scale.set(k, k * this.brandAspect, 1);
  }
  private syncBrand(): void {
    const a = (this.doc.brandId ? this.doc.assets[this.doc.brandId] : undefined) ?? this.defaultBrand;
    if (!a) return;
    const cut = this.doc.wallItems.find((i) => i.sign?.assetId === this.doc.brandId)?.sign?.removeBg ?? false;
    const key = `${a.name}${a.dataUrl.length}${a.dataUrl.slice(-40)}${cut}`;
    if (key === this.brandKey) return;
    const c = artCanvas(a, { removeBg: cut }, a.h / a.w, () => { this.syncBrand(); this.invalidate(); });
    if (!c) return;
    this.brandKey = key; this.brandAspect = a.h / a.w; this.mats.setBrand(c);
    this.scene.traverse((o) => { if (o.userData.brand) this.fitBrand(o); });
    this.invalidate();
  }

  private placeFloor(g: THREE.Object3D, it: FloorItem, items: readonly FloorItem[]): void {
    const r = rectOf(it), def = CATALOG[it.catalogId];
    let y = 0;
    if (def.mount === 'top') y = CATALOG[supportOf(items, it)?.catalogId ?? '']?.surface ?? 0.75;
    else if (def.mount === 'rug') y = 0.012 + (items.indexOf(it) % 6) * 0.004;
    g.position.set((r.x + r.w / 2) * HALF, y, (r.z + r.d / 2) * HALF);
    g.rotation.y = it.rot * (Math.PI / 2);
  }
  private syncItems(): void {
    const seen = new Set<string>(), items = this.doc.items, props = this.propsNow(), season = this.season;
    for (const it of items) {
      seen.add(it.id);
      const rug = it.catalogId === 'rug_rect' || it.catalogId === 'rug_round', prop = props.get(it.id), themed = rug || prop ? season : 'none';
      const pal = this.paletteFor(it.catalogId, themed !== 'none' && rug ? TINTS[themed].rug : it.color), key = JSON.stringify([it.catalogId, it.variant, pal, prop, themed]);
      let v = this.itemViews.get(it.id);
      if (v?.key !== key) {
        if (v) { this.itemsG.remove(v.group); clear(v.group, true); }
        const group = prop && themed !== 'none' ? this.propModel(prop, it.catalogId === 'plant_tall', themed) : this.model(it.catalogId, it.variant, pal);
        if (rug && themed !== 'none') group.add(rugMotif(themed, it.catalogId === 'rug_round'));
        group.userData.item = it.id;
        v = { key, group };
        this.itemViews.set(it.id, v); this.itemsG.add(group);
      }
      this.placeFloor(v.group, it, items);
      v.group.visible = !this.hidden.has(it.id);
    }
    for (const [id, v] of this.itemViews) if (!seen.has(id)) { this.itemsG.remove(v.group); clear(v.group, true); this.itemViews.delete(id); }
    this.syncContact(); this.syncScreens();
  }
  /** O que cada mesa mostra no monitor. `null`: volta a tela que veio com o móvel. */
  setScreens(on: ReadonlyMap<string, ScreenMode> | null): void {
    const key = on ? [...on].join() : '';
    if (key === this.shownKey) return;
    this.shownKey = key; this.shown = on; this.syncScreens(); this.dirty = true;
  }
  private syncScreens(): void {
    this.screens.reset();
    for (const [id, v] of this.itemViews) {
      const mode = this.shown?.get(id);
      let n = 0;
      for (const o of v.group.children) { const m = o as THREE.Mesh, b = m.userData.screen as Bucket | undefined; if (b) m.material = mode ? this.screens.get(mode, v.group.id + n++) : this.mats.get(b); }
    }
  }
  private syncContact(): void {
    const on = this.doc.items.filter((it) => CATALOG[it.catalogId].mount === 'floor' && !this.hidden.has(it.id));
    if (!this.contact || this.contact.instanceMatrix.count < on.length) {
      this.contact?.removeFromParent(); this.contact?.geometry.dispose(); this.contact?.dispose();
      this.contact = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.aoMat, on.length + 32);
      this.contact.renderOrder = 2; this.contact.frustumCulled = false; this.contact.raycast = () => {};
      this.scene.add(this.contact);
    }
    const o = new THREE.Object3D();
    on.forEach((it, i) => { const [w, d] = CATALOG[it.catalogId].size, g = this.itemViews.get(it.id)!.group; o.position.copy(g.position).setY(0.034); o.rotation.y = g.rotation.y; o.scale.set(w * HALF * 1.32, 1, d * HALF * 1.32); o.updateMatrix(); this.contact!.setMatrixAt(i, o.matrix); });
    this.contact.count = on.length; this.contact.instanceMatrix.needsUpdate = true;
  }

  private hang(g: THREE.Object3D, it: WallItem): void {
    const wall = this.doc.walls.find((w) => w.id === it.wallId)!, f = wallFrame(wall), off = wall.shell ? 0 : this.passIn(it) ? -0.05 : wall.kind === 'glass' ? 0.035 : INNER_T / 2;
    g.position.set(f.ox + f.ux * it.at + f.nx * it.side * off, it.y, f.oz + f.uz * it.at + f.nz * it.side * off);
    g.rotation.y = Math.atan2(f.nx * it.side, f.nz * it.side);
  }
  private hangModel(it: WallItem): THREE.Group {
    if (it.sign) return buildSign(this.doc, it, () => { const v = this.hangViews.get(it.id); if (v) v.key = ''; this.syncHangs(); this.applyWalls(); this.invalidate(true); });
    if (it.catalogId === 'room_nameplate') return buildPlate(this.plateOf(it), this.paletteFor(it.catalogId, it.color));
    if (it.catalogId === 'floor_directory') return buildDirectory(boardLines(this.lines, this.doc.name), this.paletteFor(it.catalogId, it.color));
    if (it.catalogId === 'corridor_sign') return buildWaySign(signRows(this.doc, it), this.paletteFor(it.catalogId, it.color));
    if (isQuota(it.catalogId)) return new QuotaPanel(it.catalogId, this.paletteFor(it.catalogId, it.color), this.quotas.views).group;
    return this.model(it.catalogId, this.passIn(it) ? 'open' : it.variant, this.paletteFor(it.catalogId, it.color));
  }
  private plateOf(it: WallItem): { text: string; color: string; waiting: boolean } {
    const room = plateRoom(this.doc, it), tag = room && this.tags.get(room.id);
    return { text: plateText(it, room, tag?.project), color: room ? roomColor(room) : '#8d97a5', waiting: !!tag?.waiting };
  }
  /** O nome que a placa tem quando ninguém escreve nela. */
  autoPlate(it: WallItem): string { return this.plateOf({ ...it, text: undefined }).text; }
  private writtenOf(it: WallItem): unknown { return it.catalogId === 'room_nameplate' ? this.plateOf(it) : it.catalogId === 'floor_directory' ? boardLines(this.lines, this.doc.name) : it.catalogId === 'corridor_sign' ? signRows(this.doc, it) : 0; }
  setDirectory(lines: readonly DirectoryLine[]): void { this.lines = lines; if (this.doc?.wallItems.some((i) => i.catalogId === 'floor_directory')) { this.syncHangs(); this.applyWalls(); this.invalidate(true); } }
  setTags(tags: readonly RoomTag[]): void { this.tags = new Map(tags.map((t) => [t.roomId, t])); if (this.doc) { this.syncHangs(); this.applyWalls(); this.invalidate(true); } }
  /** Áreas das salas pintadas no chão, no modo Montar. */
  setZones(zones: readonly (Rect & { color: string; on: boolean })[]): void {
    clear(this.zonesG);
    for (const z of zones) {
      const g = this.bars(z.w * HALF - 0.12, z.d * HALF - 0.12, z.color, z.on ? 0.5 : 0.26);
      g.rotation.x = -Math.PI / 2; g.position.set((z.x + z.w / 2) * HALF, 0.05, (z.z + z.d / 2) * HALF); this.zonesG.add(g);
    }
    this.invalidate();
  }
  private syncHangs(): void {
    const seen = new Set<string>();
    for (const it of this.doc.wallItems) {
      seen.add(it.id);
      const key = JSON.stringify([it.catalogId, it.variant, it.sign ?? this.paletteFor(it.catalogId, it.color), it.sign ? [this.doc.style.palette.metal, wallBehind(this.doc, it), this.doc.walls.find((w) => w.id === it.wallId)?.paint.led] : 0, this.passIn(it), this.writtenOf(it), it.catalogId === 'elevator_door' ? this.season : 0]);
      const own = !!it.sign || WRITTEN.has(it.catalogId);
      let v = this.hangViews.get(it.id);
      if (v?.key !== key) {
        if (v) { this.wallItemsG.remove(v.group); clear(v.group, !own); }
        const group = this.hangModel(it); group.userData.wallItem = it.id;
        if (it.catalogId === 'elevator_door' && this.season !== 'none' && it.y + 1.55 < this.doc.wallHeight) for (const m of this.dress(crownGeometry(this.season))) { m.position.set(-0.16, 1.38, 0.02); group.add(m); }
        v = { key, group, wallId: it.wallId, side: it.side, sign: own, y: it.y, stay: false, drop: it.catalogId === 'corridor_sign' ? 0.38 : 0.24 };
        this.hangViews.set(it.id, v); this.wallItemsG.add(group);
        if (group.userData.leaves) this.slide(group, this.liftOpen(it.id));
      }
      v.wallId = it.wallId; v.side = it.side; v.y = it.y; v.stay = this.stays(it);
      this.hang(v.group, it);
    }
    for (const [id, v] of this.hangViews) if (!seen.has(id)) { this.wallItemsG.remove(v.group); clear(v.group, !v.sign); this.hangViews.delete(id); }
  }

  /** A luz do painel avisa de longe: âmbar quando falta pouco, vermelha no fim. */
  private quotaLight(): string { const m = quotaMood(this.quotas.views); return m === 'ok' || m === 'none' ? this.doc.style.palette.accent : STATE_COLOR[m]; }
  /** Apaga a luz destas salas e acende a das outras. */
  setEmpty(ids: Iterable<string>): void {
    const next = new Set(ids);
    if (next.size === this.empty.size && [...next].every((id) => this.empty.has(id))) return;
    this.empty = next; this.syncLights(); this.syncDim(); this.invalidate();
  }
  private isDim(x: number, z: number): boolean { if (!this.empty.size) return false; const r = roomAt(this.doc, x, z); return !!r && this.empty.has(r.id); }
  /**
   * Escurece tudo o que está dentro da sala, móvel e parede inclusive, sem tocar nas vizinhas: o fundo da
   * caixa marca os pontos que ficam na frente dele, e a frente da caixa pinta só os marcados.
   */
  private syncDim(): void {
    const { rooms = [], time, wallHeight } = this.doc, dark = rooms.filter((r) => this.empty.has(r.id)), key = JSON.stringify([time, wallHeight, dark.map((r) => [r.id, r.x, r.z, r.w, r.d])]);
    if (key === this.dimKey) return;
    this.dimKey = key; clear(this.dimG);
    dark.forEach((r, i) => {
      const w = r.w * HALF, d = r.d * HALF, g = new THREE.BoxGeometry(w, wallHeight + 0.1, d).translate(r.x * HALF + w / 2, wallHeight / 2 + 0.03, r.z * HALF + d / 2);
      const back = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, side: THREE.BackSide, depthFunc: THREE.GreaterEqualDepth, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }));
      const front = new THREE.Mesh(g.clone(), new THREE.MeshBasicMaterial({ color: '#0a0c1c', transparent: true, opacity: DIM[time], depthWrite: false, toneMapped: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp }));
      back.renderOrder = 5 + i * 2; front.renderOrder = 6 + i * 2;
      for (const m of [back, front]) { m.raycast = () => {}; this.dimG.add(m); }
    });
  }
  private syncLights(): void {
    const { doc } = this, out: (LightWant & { rank: number })[] = [];
    for (const it of doc.items) {
      const l = CATALOG[it.catalogId].light, g = this.itemViews.get(it.id)!.group;
      if (!l) continue;
      const p = new THREE.Vector3(l.x, l.y, l.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
      if (this.isDim(p.x, p.z)) continue;
      out.push({ x: p.x, y: p.y, z: p.z, color: '#ffc27a', power: l.power, rank: 1 });
    }
    for (const it of doc.wallItems) {
      const l = CATALOG[it.catalogId].light, g = this.hangViews.get(it.id)!.group;
      // Longe da parede: clareia a sala sem fazer uma mancha atrás das próprias letras.
      const spec = it.sign?.finish === 'neon' ? { x: 0, y: 0, z: 1.1, power: 0.4 } : l;
      if (!spec) continue;
      const p = new THREE.Vector3(spec.x, spec.y, Math.max(0.35, spec.z)).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
      if (this.isDim(p.x, p.z)) continue;
      const color = it.sign ? signColor(it.sign, doc.style.palette.accent) : it.catalogId === 'neon_tube' ? it.color ?? doc.style.palette.accent : it.catalogId === 'quota_wall' ? this.quotaLight() : '#ffc27a';
      out.push({ x: p.x, y: p.y, z: p.z, color, power: spec.power, rank: it.sign ? 0 : 2 });
    }
    for (const w of doc.walls) if (w.paint.led && w.kind === 'solid') { const f = wallFrame(w), far = ledLevel(ledShades(doc, w.id, 1), f.length / 2, doc.wallHeight - 0.5) < 1; out.push({ x: f.ox + f.ux * f.length / 2 + f.nx * (far ? 1.5 : 0.7), y: doc.wallHeight - 0.5, z: f.oz + f.uz * f.length / 2 + f.nz * (far ? 1.5 : 0.7), color: w.paint.led, power: far ? 0.6 : 1.1, rank: 3 }); }
    for (let i = out.length - 1; i >= 0; i--) if (out[i].rank === 3 && this.isDim(out[i].x, out[i].z)) out.splice(i, 1);
    out.sort((a, b) => a.rank - b.rank || b.power - a.power);
    this.lights = out.slice(0, SPEND[this.quality].lamps);
    const k = LOOK[doc.time].lamps;
    this.pool.forEach((p, i) => {
      const w = this.lights[i];
      p.intensity = w ? w.power * k * 7 : 0;
      // Luz apagada ainda custa conta em cada pixel; fora de cena, não.
      p.visible = i < SPEND[this.quality].lamps;
      if (w) { p.position.set(w.x, w.y, w.z); p.color.set(w.color); }
    });
  }

  // -------------------------------------------------------------- editor: fantasma, seleção e mira

  setHidden(ids: Iterable<string>): void {
    this.hidden = new Set(ids);
    for (const [id, v] of this.itemViews) v.group.visible = !this.hidden.has(id);
    if (this.doc) this.syncContact();
    this.applyWalls(); this.invalidate(true);
  }
  private readonly badMat = new THREE.MeshBasicMaterial({ color: '#ff5555', transparent: true, opacity: 0.55, depthWrite: false });
  private ghostModel: { key: string; group: THREE.Group } | null = null;
  setGhost(g: Ghost | null): void {
    clear(this.selG);
    if (!g) { this.ghostG.clear(); this.ghostModel = null; this.invalidate(true); return; }
    const key = JSON.stringify(g.kind === 'floor' ? [g.item.catalogId, g.item.variant, g.item.color, g.ok, g.extra?.length] : [g.item.catalogId, g.item.variant, g.item.color, g.item.sign && [g.item.sign, wallBehind(this.doc, g.item)], g.ok, this.passIn(g.item), this.writtenOf(g.item)]);
    if (this.ghostModel?.key !== key) {
      this.ghostG.clear();
      const group = new THREE.Group();
      const main = g.kind === 'floor' ? this.model(g.item.catalogId, g.item.variant, this.paletteFor(g.item.catalogId, g.item.color)) : this.hangModel(g.item);
      group.add(main);
      if (g.kind === 'floor') for (const e of g.extra ?? []) group.add(this.model(e.catalogId, e.variant, this.paletteFor(e.catalogId, e.color)));
      if (!g.ok) group.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.halo) { (o as THREE.Mesh).material = this.badMat; o.castShadow = false; } });
      this.ghostModel = { key, group }; this.ghostG.add(group);
    }
    const kids = this.ghostModel.group.children, color = g.ok ? '#4fd18b' : '#ff6b6b';
    if (g.kind === 'floor') {
      const all = [...this.doc.items.filter((i) => !this.hidden.has(i.id)), g.item];
      this.placeFloor(kids[0], g.item, all);
      if (!g.ok && CATALOG[g.item.catalogId].mount === 'top' && !supportOf(all, g.item)) kids[0].position.y = 0.05;
      (g.extra ?? []).forEach((e, i) => this.placeFloor(kids[i + 1], e, [g.item, e]));
      this.outlineFloor(g.item, color, kids[0].position.y);
    } else { this.hang(kids[0], g.item); this.outlineHang(g.item, color); }
    this.invalidate(true);
  }
  private bars(w: number, h: number, color: string, fill: number): THREE.Group {
    const g = new THREE.Group(), t = 0.045;
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false });
    for (const [bw, bh, x, y] of [[w + t, t, 0, h / 2], [w + t, t, 0, -h / 2], [t, h + t, w / 2, 0], [t, h + t, -w / 2, 0]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), m); b.position.set(x, y, 0); b.renderOrder = 10; g.add(b); }
    if (fill) { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: fill, depthWrite: false, toneMapped: false })); f.renderOrder = 3; g.add(f); }
    return g;
  }
  private outlineFloor(it: FloorItem, color: string, y = 0): void {
    const r = rectOf(it), g = this.bars(r.w * HALF, r.d * HALF, color, 0.28);
    g.rotation.x = -Math.PI / 2; g.position.set((r.x + r.w / 2) * HALF, Math.max(0.04, y + 0.01), (r.z + r.d / 2) * HALF); this.selG.add(g);
  }
  private outlineHang(it: WallItem, color: string): void {
    const s = wallItemSize(this.doc, it), g = this.bars(s.w + 0.08, s.h + 0.08, color, 0), o = new THREE.Group();
    g.position.z = 0.12; o.add(g); this.hang(o, it); this.selG.add(o);
  }
  setSelection(s: Selection, side: 1 | -1 = 1): void {
    clear(this.selG);
    if (s?.kind === 'item') { const it = this.doc.items.find((i) => i.id === s.id); if (it) this.outlineFloor(it, '#7cc8ff', this.itemViews.get(it.id)!.group.position.y); }
    if (s?.kind === 'wallItem') { const it = this.doc.wallItems.find((i) => i.id === s.id); if (it) this.outlineHang(it, '#7cc8ff'); }
    if (s?.kind === 'wall') {
      const w = this.doc.walls.find((k) => k.id === s.id);
      if (w) { const f = wallFrame(w), h = heightOf(this.doc, w), g = this.bars(f.length - 0.1, h - 0.1, '#7cc8ff', 0), off = w.shell ? 0.02 : 0.09; g.position.set(f.ox + f.ux * f.length / 2 + f.nx * off * side, h / 2, f.oz + f.uz * f.length / 2 + f.nz * off * side); g.rotation.y = Math.atan2(f.nx * side, f.nz * side); this.selG.add(g); }
    }
    this.invalidate();
  }
  /** Prévia de parede sendo desenhada ou área de piso sendo pintada, em meios-tiles. */
  setDraft(d: { type: 'wall' | 'area'; a: [number, number]; b: [number, number]; ok: boolean } | null): void {
    clear(this.selG);
    if (d) {
      const [x0, x1] = [Math.min(d.a[0], d.b[0]) * HALF, Math.max(d.a[0], d.b[0]) * HALF], [z0, z1] = [Math.min(d.a[1], d.b[1]) * HALF, Math.max(d.a[1], d.b[1]) * HALF];
      const color = d.ok ? '#4fd18b' : '#ff6b6b';
      if (d.type === 'area') { const g = this.bars(Math.max(0.05, x1 - x0), Math.max(0.05, z1 - z0), color, 0.35); g.rotation.x = -Math.PI / 2; g.position.set((x0 + x1) / 2, 0.04, (z0 + z1) / 2); this.selG.add(g); }
      else { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + INNER_T, 1.2, z1 - z0 + INNER_T), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, toneMapped: false })); m.position.set((x0 + x1) / 2, 0.6, (z0 + z1) / 2); this.selG.add(m); }
    }
    this.dirty = true;
  }

  private aim(cx: number, cy: number): void {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2), this.camera);
  }
  floorPoint(cx: number, cy: number, y = 0): { x: number; z: number } | null {
    this.aim(cx, cy);
    const p = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
    return p && { x: p.x / HALF, z: p.z / HALF };
  }
  /** Ponto mirado na parede em pé mais próxima; paredes abaixadas não contam. */
  wallPoint(cx: number, cy: number): Extract<Hit, { type: 'wall' }> | null {
    this.aim(cx, cy);
    let best: Extract<Hit, { type: 'wall' }> | null = null, bd = Infinity;
    for (const v of this.wallViews.values()) {
      if (v.target < 0.9 && !(v.wall.kind === 'solid' && !v.wall.shell)) continue;
      const f = wallFrame(v.wall), side = v.wall.shell ? 1 : (this.camera.position.x - f.ox) * f.nx + (this.camera.position.z - f.oz) * f.nz >= 0 ? 1 : -1;
      const n = new THREE.Vector3(f.nx, 0, f.nz), p = this.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(f.ox, 0, f.oz)), new THREE.Vector3());
      if (!p) continue;
      const at = (p.x - f.ox) * f.ux + (p.z - f.oz) * f.uz, d = p.distanceTo(this.camera.position);
      const slack = v.wall.shell ? 0.6 : 0.1;
      if (at < -slack || at > f.length + slack || p.y < 0 || p.y > v.h * (v.wall.shell ? 1 : Math.max(v.f, 0.3)) + slack || d > bd) continue;
      bd = d; best = { type: 'wall', id: v.wall.id, side, at, y: p.y };
    }
    return best;
  }
  hits(cx: number, cy: number, meshes: THREE.Object3D[]): THREE.Intersection[] { this.aim(cx, cy); return this.ray.intersectObjects(meshes, false); }
  pick(cx: number, cy: number): Hit | null {
    this.aim(cx, cy);
    const hits = this.ray.intersectObjects([this.itemsG, this.wallItemsG, this.wallsG], true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object, vis = true;
      for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) vis = false;
      if (!vis) continue;
      for (; o; o = o.parent) {
        if (o.userData.item) {
          // Tapete fica por baixo: um móvel ou objeto em cima ganha o clique.
          return { type: 'item', id: o.userData.item };
        }
        if (o.userData.wallItem) return { type: 'wallItem', id: o.userData.wallItem };
        if (o.userData.wall) {
          const w = this.doc.walls.find((k) => k.id === o!.userData.wall)!;
          if (w.kind === 'glass' && hits.some((q) => q !== h && this.owner(q.object))) break;
          const f = wallFrame(w), side = (this.camera.position.x - f.ox) * f.nx + (this.camera.position.z - f.oz) * f.nz >= 0 ? 1 : -1;
          return { type: 'wall', id: w.id, side: w.shell ? 1 : side, at: (h.point.x - f.ox) * f.ux + (h.point.z - f.oz) * f.uz, y: h.point.y };
        }
      }
    }
    const p = this.floorPoint(cx, cy);
    return p && p.x >= 0 && p.z >= 0 && p.x <= this.doc.size.w && p.z <= this.doc.size.d ? { type: 'floor', ...p } : null;
  }
  private owner(o: THREE.Object3D | null): boolean { for (; o; o = o.parent) if (o.userData.item || o.userData.wallItem) return true; return false; }

  /** Posição na tela (px do host) de um ponto do mundo. */
  project(x: number, y: number, z: number): { x: number; y: number; front: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.x, y: ((1 - v.y) / 2) * this.size.y, front: v.z < 1 };
  }
  /** Portas de elevador abertas agora, com o lugar delas. */
  openLifts(): { id: string; x: number; y: number; z: number }[] { return [...this.lifts].flatMap(([id, f]) => { const g = f > 0.01 && this.hangViews.get(id)?.group; return g ? [{ id, x: g.position.x, y: g.position.y, z: g.position.z }] : []; }); }
  /** Lugar na tela de -1 (esquerda) a 1 (direita), ou `null` fora dela. */
  across(x: number, y: number, z: number): number | null { const v = new THREE.Vector3(x, y, z).project(this.camera); return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 ? v.x : null; }
  /** Altura atual de uma divisória que abaixa sozinha, em metros. */
  wallTop(id: string): number { const v = this.wallViews.get(id); return v ? v.f * v.h : 0; }
  anchor(s: NonNullable<Selection>): { x: number; y: number; z: number } | null {
    if (s.kind === 'item') { const g = this.itemViews.get(s.id)?.group; if (!g) return null; const b = new THREE.Box3().setFromObject(g); return { x: (b.min.x + b.max.x) / 2, y: b.max.y, z: (b.min.z + b.max.z) / 2 }; }
    if (s.kind === 'wallItem') { const g = this.hangViews.get(s.id)?.group, it = this.doc.wallItems.find((i) => i.id === s.id); return g && it ? { x: g.position.x, y: it.y + wallItemSize(this.doc, it).h / 2, z: g.position.z } : null; }
    return null;
  }

  /** Solta a placa de vídeo e tira o canvas da página. */
  dispose(): void {
    this.renderer.setAnimationLoop(null); this.watch.disconnect(); this.controls.dispose();
    this.onFrame = this.onView = this.onDraw = this.onLost = this.onSlow = null;
    // O `forceContextLoss` abaixo é despedida, não pane.
    this.renderer.domElement.removeEventListener('webglcontextlost', this.gone); this.renderer.domElement.removeEventListener('webglcontextrestored', this.back);
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.screens.dispose(); this.scene.environment?.dispose(); this.composer.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // -------------------------------------------------------------- fotos

  photo(): Promise<Blob | null> {
    if (this.lost) return Promise.resolve(null);
    const h = [this.helpers, this.selG, this.zonesG].map((o) => { const v = o.visible; o.visible = false; return () => { o.visible = v; }; });
    this.draw();
    const p = new Promise<Blob | null>((ok) => this.renderer.domElement.toBlob(ok, 'image/png'));
    h.forEach((f) => f()); this.dirty = true;
    return p;
  }

  /** Miniaturas reais dos móveis, desenhadas num canto do próprio canvas. */
  thumbnails(ids: string[], palette: Palette, px = 104): Map<string, string> {
    const out = new Map<string, string>(), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
    sc.environment = this.scene.environment; sc.environmentIntensity = 0.45;
    const key = new THREE.DirectionalLight('#fff3df', 2.4); key.position.set(-2, 4, 3); sc.add(key, new THREE.HemisphereLight('#eef3ff', '#8a7a6c', 1.6));
    sc.background = new THREE.Color('#3b4258');
    const c = document.createElement('canvas'); c.width = c.height = px; const g2 = c.getContext('2d')!;
    const dpr = this.renderer.getPixelRatio(), css = px / dpr, H = this.size.y;
    this.renderer.setScissorTest(true);
    for (const id of ids) {
      const g = this.model(id, undefined, palette); sc.add(g);
      const b = new THREE.Box3().setFromObject(g), s = b.getBoundingSphere(new THREE.Sphere());
      const wall = CATALOG[id].mount === 'wall', dir = new THREE.Vector3(wall ? 0.35 : 0.75, CATALOG[id].mount === 'rug' ? 1.5 : wall ? 0.2 : 0.72, 1).normalize();
      cam.position.copy(s.center).addScaledVector(dir, (s.radius * 0.94) / Math.sin(THREE.MathUtils.degToRad(12))); cam.lookAt(s.center);
      this.renderer.setViewport(0, 0, css, css); this.renderer.setScissor(0, 0, css, css);
      this.renderer.render(sc, cam);
      const el = this.renderer.domElement;
      g2.drawImage(el, 0, Math.round(H * dpr) - px, px, px, 0, 0, px, px);
      out.set(id, c.toDataURL('image/png'));
      sc.remove(g); clear(g, true);
    }
    this.renderer.setScissorTest(false); this.renderer.setViewport(0, 0, this.size.x, H); this.renderer.setScissor(0, 0, this.size.x, H);
    this.draw();
    return out;
  }
}

/** Junta as faces de uma caixa que usam o mesmo material, para sair menos desenho por parede. Ordem: +x, -x, +y, -y, +z, -z; -1 tira a face. */
function byMaterial(g: THREE.BoxGeometry, use: readonly number[]): THREE.BoxGeometry {
  const old = g.index!, index: number[] = [], sides = g.groups.map((k) => ({ ...k }));
  g.clearGroups();
  for (const m of new Set(use)) {
    if (m < 0) continue;
    const start = index.length;
    sides.forEach((k, i) => { if (use[i] === m) for (let n = 0; n < k.count; n++) index.push(old.getX(k.start + n)); });
    g.addGroup(start, index.length - start, m);
  }
  g.setIndex(index);
  return g;
}

/** Solta a memória da placa de vídeo. `shared`: geometrias e materiais do catálogo ficam em cache. */
function clear(g: THREE.Object3D, shared = false): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m === g) return;
    // Enfeite do cenário: a forma é só dele, o material é de todos.
    if (o.userData.trim) { m.geometry.dispose(); return; }
    if (shared) { if (o.userData.own) m.geometry.dispose(); return; }
    m.geometry.dispose();
    for (const k of Array.isArray(m.material) ? m.material : [m.material]) { const t = (k as THREE.MeshBasicMaterial).map; if (t?.userData.own) t.dispose(); k.dispose(); }
  });
  g.clear();
}
