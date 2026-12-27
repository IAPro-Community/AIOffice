// O que se mexe fora dos bonecos quando eles jogam ou lavam as mãos: a bolinha com a sombra, a água e a espuma da pia.
import * as THREE from 'three';

const BALL = 0.036, TAP = 1.21, BASIN = 0.945;
export class Props3 {
  private readonly group = new THREE.Group();
  private readonly geo = { ball: new THREE.SphereGeometry(BALL, 10, 8), dot: new THREE.CircleGeometry(0.045, 12).rotateX(-Math.PI / 2), jet: new THREE.CylinderGeometry(0.014, 0.019, 1, 7), bit: new THREE.BoxGeometry(1, 1, 1) };
  private readonly mat = {
    ball: new THREE.MeshBasicMaterial({ color: '#fff6df', toneMapped: false }), dot: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }),
    water: new THREE.MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: 0.85 }), foam: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  };
  /** Peças prontas de cada tipo, e quantas já foram usadas neste quadro. */
  private readonly pool = { ball: [] as THREE.Mesh[], dot: [] as THREE.Mesh[], jet: [] as THREE.Mesh[], water: [] as THREE.Mesh[], foam: [] as THREE.Mesh[] };
  private readonly used = { ball: 0, dot: 0, jet: 0, water: 0, foam: 0 };
  constructor(parent: THREE.Object3D) { parent.add(this.group); }

  private take(k: keyof typeof this.used): THREE.Mesh {
    const list = this.pool[k], i = this.used[k]++;
    if (!list[i]) { const m = new THREE.Mesh(k === 'ball' || k === 'dot' || k === 'jet' ? this.geo[k] : this.geo.bit, k === 'jet' ? this.mat.water : this.mat[k]); m.raycast = () => {}; this.group.add(m); list[i] = m; }
    list[i].visible = true; return list[i];
  }
  begin(): void { for (const k of Object.keys(this.used) as (keyof typeof this.used)[]) this.used[k] = 0; }
  /** `ground`: altura de onde a sombra cai, o tampo ou o chão. */
  ball(x: number, y: number, z: number, ground: number): void { this.take('ball').position.set(x, y, z); this.take('dot').position.set(x, ground + 0.004, z); }
  /** Torneira aberta em (x, z). `foam`, de 0 a 1: quanto sabão ainda há nas mãos; `t`: relógio da cena. */
  wash(x: number, z: number, foam: number, t: number): void {
    const jet = this.take('jet'), len = TAP - BASIN; jet.position.set(x, BASIN + len / 2, z); jet.scale.set(1 + Math.sin(t * 31) * 0.12, len, 1);
    for (let i = 0; i < 6; i++) {
      const k = (t * 2.4 + i / 6) % 1, a = i * 2.4 + Math.floor(t * 2.4 + i / 6) * 1.7, r = 0.04 + k * 0.16, m = this.take('water');
      m.position.set(x + Math.cos(a) * r, BASIN + 0.05 + 0.5 * k * (1 - k), z + Math.sin(a) * r * 0.7); m.scale.setScalar(0.022 * (1 - k * 0.4));
    }
    for (let i = 0, n = Math.round(foam * 9); i < n; i++) {
      const a = i * 2.4 + t * 1.5, r = 0.03 + (i % 3) * 0.035, m = this.take('foam');
      m.position.set(x + Math.cos(a) * r, BASIN + 0.1 + (i % 4) * 0.028 + Math.sin(t * 5 + i) * 0.008, z + Math.sin(a) * r); m.scale.setScalar(0.034 + (i % 3) * 0.01);
    }
  }
  end(): void { for (const k of Object.keys(this.used) as (keyof typeof this.used)[]) for (let i = this.used[k]; i < this.pool[k].length; i++) this.pool[k][i].visible = false; }
  dispose(): void { this.group.removeFromParent(); for (const g of Object.values(this.geo)) g.dispose(); for (const m of Object.values(this.mat)) m.dispose(); }
}
