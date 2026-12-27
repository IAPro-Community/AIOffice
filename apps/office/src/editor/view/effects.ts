// Festa, chuva e alarme na cena: papel picado, gotas, piso vermelho, sirenes e a faixa com o motivo.
// As regras (quando começa, quanto dura) estão em model/signals.ts.
import * as THREE from 'three';
import { confettiRate, MOOD_TEXT, type Mood } from '../model/signals.ts';
import type { Stage } from './stage.ts';

const MAX = 420, PAPER = ['#ff5d73', '#ffd04a', '#4fc3f7', '#6fdc8c', '#c792ea', '#ff9f45'].map((c) => new THREE.Color(c)), WATER = new THREE.Color('#8fc4f2');
const PULSE = 1100, TURN = 900, MAST = 1.9;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; s: number; drop: boolean; rest: number; color: THREE.Color }
/** Área em metros. */
export interface Area { x: number; z: number; w: number; d: number }
export interface Scene { key: string; area: Area; mood: Mood; by: string; /** Altura das paredes. */ top: number }
interface Siren { group: THREE.Group; floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; masts: { g: THREE.Group; beam: THREE.Object3D }[] }

export class Effects {
  private bits: Bit[] = [];
  private readonly paper: THREE.InstancedMesh;
  private readonly sirens = new Map<string, Siren>();
  private readonly banners = new Map<string, HTMLElement>();
  private readonly owed = new Map<string, number>();
  private readonly o = new THREE.Object3D();
  private readonly geo = { mast: new THREE.CylinderGeometry(0.022, 0.03, MAST, 8).translate(0, MAST / 2, 0), base: new THREE.CylinderGeometry(0.1, 0.12, 0.05, 14).translate(0, MAST + 0.02, 0), dome: new THREE.SphereGeometry(0.095, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, MAST + 0.045, 0), beam: new THREE.CircleGeometry(1.25, 10, -0.28, 0.56).rotateX(-Math.PI / 2) };
  private readonly mat = { metal: new THREE.MeshStandardMaterial({ color: '#8d96a6', roughness: 0.5, metalness: 0.4 }), dome: new THREE.MeshBasicMaterial({ color: '#ff3b3b', toneMapped: false }), beam: new THREE.MeshBasicMaterial({ color: '#ff3040', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }) };

  constructor(private readonly stage: Stage, private readonly group: THREE.Group, private readonly labels: HTMLElement) {
    this.paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), MAX);
    this.paper.count = 0; this.paper.frustumCulled = false; this.paper.raycast = () => {};
    // A cor de cada pedaço precisa existir antes do primeiro desenho, senão o material nasce sem ela.
    this.paper.setColorAt(0, WATER);
    group.add(this.paper);
  }

  /** Estouro de papel picado em cima de alguém. */
  burst(x: number, y: number, z: number, n = 34): void {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 0.4 + Math.random() * 1.1; this.put({ x, y, z, vx: Math.cos(a) * v, vy: 1.4 + Math.random() * 1.6, vz: Math.sin(a) * v }); }
  }
  /** Um pingo da nuvem de quem perdeu o comando. */
  drip(x: number, y: number, z: number): void { this.put({ x: x + (Math.random() - 0.5) * 0.42, y, z: z + (Math.random() - 0.5) * 0.3, vx: 0, vy: -1.6, vz: 0, drop: true, color: WATER, s: 0.022 }); }
  private put(b: Pick<Bit, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz'> & Partial<Bit>): void {
    if (this.bits.length < MAX) this.bits.push({ r: Math.random() * 6, s: 0.05 + Math.random() * 0.03, drop: false, rest: 0, color: PAPER[Math.floor(Math.random() * PAPER.length)], ...b });
  }

  step(dt: number, now: number, scenes: readonly Scene[], calm: boolean, banner: boolean): void {
    const seen = new Set(scenes.map((s) => s.key));
    for (const [k, s] of this.sirens) if (!seen.has(k)) { this.drop(s); this.sirens.delete(k); }
    for (const [k, b] of this.banners) if (!seen.has(k) || !banner) { b.remove(); this.banners.delete(k); }
    for (const s of scenes) {
      const { party, alarm } = s.mood, siren = this.sirens.get(s.key);
      if (party && !calm) this.shower(s, dt, confettiRate(now - party.from, party.until - now, s.area.w * s.area.d));
      if (alarm && !party) this.wail(s, siren ?? this.raise(s), now, calm); else if (siren) siren.group.visible = false;
      if (banner) this.announce(s, now, calm);
    }
    this.fly(dt);
  }
  private shower({ key, area, top }: Scene, dt: number, rate: number): void {
    let n = (this.owed.get(key) ?? 0) + Math.min(0.1, dt) * rate;
    for (; n >= 1; n--) this.put({ x: area.x + Math.random() * area.w, y: top + Math.random() * 0.4, z: area.z + Math.random() * area.d, vx: 0, vy: -0.3, vz: 0 });
    this.owed.set(key, n);
  }
  private fly(dt: number): void {
    const { o, paper } = this;
    let n = 0;
    this.bits = this.bits.filter((b) => {
      if (b.rest > 0) { if ((b.rest -= dt) <= 0) return false; }
      else {
        const drag = b.drop ? 1 : Math.exp(-2.2 * dt);
        b.vx *= drag; b.vz *= drag; b.vy = b.drop ? b.vy - 5 * dt : Math.max(-1.05, b.vy - 4.2 * dt); b.r += dt * 5;
        b.x += (b.vx + (b.drop ? 0 : Math.sin(b.r) * 0.16)) * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y < 0.05) { if (b.drop) return false; b.y = 0.05; b.rest = 0.9; }
      }
      const s = b.s * (b.rest > 0 ? Math.min(1, b.rest * 2) : 1);
      o.position.set(b.x, b.y, b.z);
      if (b.drop) { o.rotation.set(0, this.stage.controls.getAzimuthalAngle(), 0); o.scale.set(s, s * 4, 1); }
      else { if (b.rest > 0) o.rotation.set(-Math.PI / 2, 0, b.r); else o.rotation.set(b.r, b.r * 0.7, b.r * 0.4); o.scale.set(s, s * 0.7, 1); }
      o.updateMatrix(); paper.setMatrixAt(n, o.matrix); paper.setColorAt(n++, b.color);
      return true;
    });
    if (n || paper.count) { paper.count = n; paper.instanceMatrix.needsUpdate = true; if (paper.instanceColor) paper.instanceColor.needsUpdate = true; }
  }

  // ------------------------------------------------------------ alarme

  private raise(s: Scene): Siren {
    const group = new THREE.Group(), floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff2a36', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    floor.renderOrder = 3; group.add(floor);
    const masts = [0, 1].map(() => {
      const g = new THREE.Group(), beam = new THREE.Group();
      for (const r of [0, Math.PI]) { const m = new THREE.Mesh(this.geo.beam, this.mat.beam); m.rotation.y = r; beam.add(m); }
      beam.position.y = MAST + 0.09;
      const mast = new THREE.Mesh(this.geo.mast, this.mat.metal), base = new THREE.Mesh(this.geo.base, this.mat.metal); mast.castShadow = true;
      g.add(mast, base, new THREE.Mesh(this.geo.dome, this.mat.dome), beam); group.add(g);
      return { g, beam };
    });
    group.traverse((m) => { m.raycast = () => {}; });
    const out: Siren = { group, floor, masts };
    this.group.add(group); this.sirens.set(s.key, out);
    return out;
  }
  private wail({ area, mood }: Scene, s: Siren, now: number, calm: boolean): void {
    const age = now - mood.alarm!.from, fade = Math.min(1, Math.max(0, age / 300)) * Math.min(1, (mood.alarm!.until - now) / 600), beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin((age / PULSE) * Math.PI * 2);
    s.group.visible = true;
    s.floor.position.set(area.x + area.w / 2, 0.04, area.z + area.d / 2); s.floor.scale.set(area.w - 0.1, 1, area.d - 0.1);
    s.floor.material.opacity = fade * (0.13 + 0.15 * beat);
    // Nos dois cantos mais longe de quem olha: nunca tapam a sala.
    const cam = this.stage.camera.position, inset = 0.22, corners = [[area.x + inset, area.z + inset], [area.x + area.w - inset, area.z + inset], [area.x + inset, area.z + area.d - inset], [area.x + area.w - inset, area.z + area.d - inset]].sort((a, b) => Math.hypot(b[0] - cam.x, b[1] - cam.z) - Math.hypot(a[0] - cam.x, a[1] - cam.z));
    s.masts.forEach((m, i) => { m.g.position.set(corners[i][0], 0, corners[i][1]); m.beam.rotation.y = calm ? Math.PI / 4 : (age / TURN) * Math.PI * 2 + i * Math.PI / 2; });
  }
  private drop(s: Siren): void { this.group.remove(s.group); s.floor.geometry.dispose(); s.floor.material.dispose(); }

  // ------------------------------------------------------------ faixa

  private announce({ key, area, mood, by, top }: Scene, now: number, calm: boolean): void {
    const kind = mood.party?.kind ?? 'ci_failed', id = `${kind}|${by}`;
    let b = this.banners.get(key);
    if (!b) { b = document.createElement('div'); this.banners.set(key, b); this.labels.append(b); b.setAttribute('role', 'status'); }
    if (b.dataset.id !== id) { b.dataset.id = id; b.className = `mood ${mood.party ? 'party' : 'alarm'}`; b.textContent = MOOD_TEXT[kind]; if (by) { const s = document.createElement('small'); s.textContent = by; b.append(s); } }
    // No canto do fundo, acima da parede: no meio da sala a faixa taparia os nomes de quem está nela.
    const turn = this.stage.controls.getAzimuthalAngle(), p = this.stage.project(area.x + (Math.sin(turn) > 0 ? 0 : area.w), top + 0.12, area.z + (Math.cos(turn) > 0 ? 0 : area.d)), host = this.stage.host, half = b.offsetWidth / 2 + 8;
    // A sala pode estar quase fora da tela: a faixa fica na beirada, ainda legível.
    const x = Math.min(host.clientWidth - half, Math.max(half, p.x)), y = Math.min(host.clientHeight - 40, Math.max(64, p.y));
    b.style.visibility = p.front ? '' : 'hidden';
    b.style.opacity = mood.party || calm ? '' : String(0.93 + 0.07 * Math.sin((now / PULSE) * Math.PI * 2));
    b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }

  clear(): void {
    this.bits = []; this.paper.count = 0; this.owed.clear();
    for (const s of this.sirens.values()) this.drop(s); this.sirens.clear();
    for (const b of this.banners.values()) b.remove(); this.banners.clear();
  }
  dispose(): void {
    this.clear(); this.group.remove(this.paper); this.paper.geometry.dispose(); (this.paper.material as THREE.Material).dispose(); this.paper.dispose();
    for (const g of Object.values(this.geo)) g.dispose(); for (const m of Object.values(this.mat)) m.dispose();
  }
}
