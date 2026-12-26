// Painel de cotas: um tubo de energia por IA, com o líquido na altura do que resta. O texto é um canvas atrás dos tubos.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { STATE_COLOR, type QuotaGauge, type QuotaState, type QuotaView } from '../model/quota.ts';
import { smoothTexture } from './kit.ts';
import { face, fitText } from './signs.ts';

export type QuotaKind = 'quota_wall' | 'quota_board';
const SIZE: Record<QuotaKind, { w: number; h: number; px: number; max: number }> = { quota_wall: { w: 2.4, h: 1.5, px: 640, max: 4 }, quota_board: { w: 1.3, h: 1.5, px: 520, max: 5 } };
/** Tubo: base e altura útil, em metros a partir do meio do painel. */
const BASE = -0.6, TALL = 0.98, BACK = '#10141f', DIM = '#8fa0bd', INK = '#f3f6fc';
const FALLBACK = '#5b6b86';

const VERT = `
uniform float uH, uT, uWave; varying vec3 vP, vN, vV; varying float vTop;
void main() {
  float w = uWave * (sin(position.x * 26.0 + uT * 2.3) + 0.6 * sin(position.z * 31.0 - uT * 1.7));
  vec3 p = vec3(position.x, position.y * (uH + w), position.z);
  vP = p; vTop = step(0.5, normal.y); vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform vec3 uColor; uniform float uH, uT, uGlow, uRise; varying vec3 vP, vN, vV; varying float vTop;
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float e = abs(dot(normalize(vN), normalize(vV))), a = atan(vP.z, vP.x);
  vec3 deep = uColor * uColor * 0.75 + uColor * 0.12;
  vec3 c = mix(deep, uColor, smoothstep(0.0, 1.0, vP.y / max(uH, 0.12))) * mix(0.6, 1.08, e);
  c += uColor * 0.16 * sin(a * 2.0 + vP.y * 13.0 - uT * 0.9) * sin(vP.y * 7.0 + uT * 0.6);
  for (int i = 0; i < 2; i++) {
    float n = 9.0 + float(i) * 5.0, u = a / 6.28318 * n, col = floor(u), k = rnd(vec2(col, float(i)));
    float v = vP.y * (7.0 + float(i) * 5.0) - uT * (0.35 + k * 0.5) * (1.0 + uRise * 3.0) + k * 17.0, row = floor(v), q = rnd(vec2(col + 3.1, row));
    vec2 d = vec2(fract(u) - 0.5, fract(v) - 0.5) * vec2(1.0, 1.25); float r = 0.1 + 0.2 * q;
    float b = smoothstep(r, r * 0.55, length(d)) * step(0.62 - uRise * 0.4, q);
    c += (uColor * 0.8 + 0.12) * b * 0.6;
  }
  float skin = smoothstep(0.028, 0.0, uH - vP.y);
  c = mix(c, uColor * 1.15 + 0.05, max(skin * 0.85, vTop * 0.75));
  gl_FragColor = vec4(max(c, 0.0) * uGlow, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const GLASS_VERT = 'varying vec3 vN, vV; void main() { vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
const GLASS_FRAG = `
uniform vec3 uTint; uniform float uWarn; varying vec3 vN, vV;
void main() {
  vec3 n = normalize(vN); float f = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
  float s = smoothstep(0.1, 0.0, abs(n.x + 0.55)) * 0.5 + smoothstep(0.045, 0.0, abs(n.x - 0.68)) * 0.35;
  gl_FragColor = vec4(mix(vec3(0.86, 0.93, 1.0), uTint, uWarn), clamp(0.05 + f * 0.5 + s + uWarn * 0.16, 0.0, 0.8));
  #include <colorspace_fragment>
}`;

interface Tube { u: Record<'uH' | 'uT' | 'uWave' | 'uGlow' | 'uRise', { value: number }> & { uColor: { value: THREE.Color } }; warn: { value: number }; liquid: THREE.Mesh; ring: THREE.MeshBasicMaterial; level: number; to: number; state: QuotaState }

const WINDOW: Record<string, [resta: string, curto: string]> = { session: ['das 5 horas', '5 horas'], week: ['da semana', 'Semana'], month: ['dos 30 dias', '30 dias'], billing: ['do ciclo mensal', 'Ciclo mensal'], week_fable: ['da semana do Fable', 'Fable'], week_opus: ['da semana do Opus', 'Opus'], week_sonnet: ['da semana do Sonnet', 'Sonnet'] };
/** Leitura velha: dentro da mesma janela o uso só sobe, então o número é o teto do que ainda resta. */
const pct = (g: QuotaGauge, old: string): string => (g.left === null ? '—' : `${old ? 'até ' : ''}${g.left}%`);

export class QuotaPanel {
  readonly group = new THREE.Group();
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.Texture;
  private readonly bar: THREE.MeshBasicMaterial;
  private readonly tubesG = new THREE.Group();
  private tubes: Tube[] = [];
  private views: readonly QuotaView[] = [];
  private accent: string;

  constructor(private readonly kind: QuotaKind, private readonly palette: { metal: string; accent: string }, views: readonly QuotaView[]) {
    const { w, h, px } = SIZE[kind];
    this.accent = palette.accent;
    this.canvas.width = Math.round((w - 0.06) * px); this.canvas.height = Math.round((h - 0.06) * px);
    this.map = smoothTexture(this.canvas);
    const base = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.05, 2, 0.02), new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.45, metalness: 0.2 }));
    base.position.z = 0.025; base.castShadow = base.receiveShadow = true;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
    front.position.z = 0.052;
    this.bar = new THREE.MeshBasicMaterial({ color: palette.accent });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.022, 0.02), this.bar); bar.position.set(0, h / 2 - 0.04, 0.056);
    this.group.add(base, front, bar, this.tubesG);
    this.group.userData.quota = this;
    this.update(views, true);
  }

  /** Números novos: o texto troca na hora e o líquido vai até o nível. */
  update(views: readonly QuotaView[], jump = false): void {
    const shown = views.slice(0, SIZE[this.kind].max), same = shown.length === this.tubes.length && !jump;
    this.views = views;
    if (this.kind === 'quota_wall') {
      if (!same) this.build(shown);
      shown.forEach((v, i) => {
        const t = this.tubes[i];
        t.to = (v.main.left ?? 0) / 100; t.state = v.main.state;
        t.u.uColor.value.set(v.main.state === 'critical' ? STATE_COLOR.critical : v.color);
        // Leitura velha: o número ainda aparece, mas o tubo perde o brilho.
        if (v.old) t.u.uColor.value.lerp(new THREE.Color(FALLBACK), 0.45);
        t.ring.color.set(v.main.state === 'ok' ? v.color : STATE_COLOR[v.main.state]);
        if (jump) t.level = t.to;
      });
    }
    this.paint();
    this.tick(0, 0, 1);
  }

  /** Um quadro. Devolve se algo mexeu. */
  tick(dt: number, t: number, glow: number, calm = false): boolean {
    let moving = false;
    const beat = calm ? 0 : Math.sin(t * 4.2) * 0.5 + 0.5;
    for (const k of this.tubes) {
      const gap = k.to - k.level;
      if (Math.abs(gap) > 0.0005) { k.level = calm ? k.to : k.level + Math.sign(gap) * Math.min(Math.abs(gap), dt * (0.12 + Math.abs(gap) * 1.6)); moving = true; }
      k.u.uH.value = Math.max(0, k.level * TALL); k.u.uRise.value = calm ? 0 : THREE.MathUtils.clamp(gap * 3, 0, 1);
      k.u.uT.value = calm ? 0 : t; k.u.uWave.value = calm ? 0 : Math.min(0.006 + Math.abs(gap) * 0.03, k.level * TALL * 0.2);
      k.u.uGlow.value = glow * (k.state === 'critical' ? 0.8 + beat * 0.55 : 1 + k.u.uRise.value * 0.3);
      // Vidro avermelhado: no fim o tubo está quase vazio, e é aí que ele mais precisa ser visto.
      k.warn.value = k.state === 'critical' ? 0.6 + beat * 0.4 : k.state === 'out' ? 0.75 : 0;
      k.liquid.visible = k.level > 0.003;
    }
    const bad = this.views.some((v) => v.main.state === 'out' || v.main.state === 'critical');
    this.bar.color.set(bad ? STATE_COLOR.critical : this.accent).multiplyScalar(glow * (bad ? 0.75 + beat * 0.6 : 1));
    return moving;
  }

  private cells(n: number): { x: number; w: number; r: number }[] {
    const w = Math.min(1.15, (SIZE.quota_wall.w - 0.1) / Math.max(1, n)), r = n <= 2 ? 0.135 : n === 3 ? 0.1 : 0.078;
    return Array.from({ length: n }, (_, i) => ({ x: (i - n / 2) * w, w, r }));
  }
  private build(shown: readonly QuotaView[]): void {
    this.tubesG.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.tubesG.clear();
    const metal = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: '#c3cad6', roughness: 0.3, metalness: 0.55 });
    this.tubes = this.cells(shown.length).map(({ x, r }) => {
      const g = new THREE.Group(); g.position.set(x + r + 0.07, BASE, 0.06 + r); this.tubesG.add(g);
      const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, y: number, shade = false): THREE.Mesh => { const q = new THREE.Mesh(geo, m); q.position.y = y; q.castShadow = shade; g.add(q); return q; };
      const u: Tube['u'] = { uH: { value: 0 }, uT: { value: 0 }, uWave: { value: 0 }, uGlow: { value: 1 }, uRise: { value: 0 }, uColor: { value: new THREE.Color() } };
      const liquid = mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 1, 36, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG }), 0);
      // A altura de verdade está no desenho da placa de vídeo, não na malha.
      liquid.frustumCulled = false; liquid.raycast = () => {};
      const warn = { value: 0 }, glass = mesh(new THREE.CylinderGeometry(r, r, TALL + 0.02, 36, 1, true).translate(0, TALL / 2, 0), new THREE.ShaderMaterial({ uniforms: { uTint: { value: new THREE.Color(STATE_COLOR.critical) }, uWarn: warn }, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG, transparent: true, depthWrite: false }), 0);
      glass.renderOrder = 4;
      mesh(new THREE.CylinderGeometry(r * 1.1, r * 1.16, 0.05, 36), metal(), -0.035, true); mesh(new THREE.CylinderGeometry(r * 0.8, r * 1.1, 0.045, 36), metal(), TALL + 0.03, true);
      const ring = new THREE.MeshBasicMaterial(); mesh(new THREE.TorusGeometry(r * 1.06, 0.009, 8, 40).rotateX(Math.PI / 2), ring, 0);
      return { u, warn, liquid, ring, level: 0, to: 0, state: 'none' };
    });
  }

  // -------------------------------------------------------------- texto

  private paint(): void {
    const { w, h, px, max } = SIZE[this.kind], c = this.canvas, g = c.getContext('2d')!, wall = this.kind === 'quota_wall';
    g.setTransform(1, 0, 0, 1, 0, 0);
    const back = g.createLinearGradient(0, 0, 0, c.height); back.addColorStop(0, '#1a2133'); back.addColorStop(1, BACK);
    g.fillStyle = back; g.fillRect(0, 0, c.width, c.height);
    // Daqui para baixo, em metros a partir do meio do painel, com y para baixo.
    g.setTransform(1, 0, 0, 1, c.width / 2, c.height / 2);
    const write = (t: string, x: number, y: number, size: number, color: string, room: number, bold = 700, right = false): number => {
      g.textBaseline = 'middle'; g.textAlign = right ? 'right' : 'left'; g.fillStyle = color; g.font = face(size * px, bold);
      const s = fitText(g, t, room * px); g.fillText(s, x * px, y * px); return g.measureText(s).width / px;
    };
    const fit = (t: string, size: number, room: number, bold = 800): number => { g.font = face(100, bold); return Math.min(size, (room * 100) / g.measureText(t).width); };
    const block = (x: number, y: number, bw: number, bh: number, color: string, r = bh / 2): void => { g.fillStyle = color; g.beginPath(); g.roundRect(x * px, y * px, bw * px, bh * px, r * px); g.fill(); };
    const left = -w / 2 + 0.1, top = -h / 2, demo = this.views.length > 0 && this.views.every((v) => v.demo), extra = this.views.length - max;
    write('Cotas das IAs', left, top + 0.135, wall ? 0.1 : 0.092, INK, wall ? 1.2 : 0.8, 800);
    const tag = demo ? 'exemplo' : extra > 0 ? `+${extra}` : '';
    if (tag) write(tag, w / 2 - 0.1, top + 0.135, 0.06, demo ? STATE_COLOR.low : DIM, 0.4, 700, true);
    if (!this.views.length) { write('Nenhuma IA informou a cota ainda.', left, -0.02, fit('Nenhuma IA informou a cota ainda.', 0.09, w - 0.2, 600), DIM, w - 0.2, 600); this.map.needsUpdate = true; return; }

    const shown = this.views.slice(0, max), note = (v: QuotaView): string => [v.old, v.demo && !demo ? 'exemplo' : ''].filter(Boolean).join(' · ');
    const words = (v: QuotaView): { big: string; what: string; color: string } => {
      const m = v.main, color = v.old && m.state === 'ok' ? '#b9c4d8' : m.state === 'ok' ? INK : STATE_COLOR[m.state];
      return m.state === 'none' ? { big: '—', what: v.usageOnly ? 'só consumo' : 'sem leitura', color } : m.state === 'out' ? { big: 'Acabou', what: m.kind ? `a cota ${WINDOW[m.kind][0]}` : 'a cota', color } : { big: pct(m, v.old), what: `restam ${WINDOW[m.kind!][0]}`, color };
    };
    const meter = (q: QuotaGauge, x: number, y: number, bw: number, bh: number, color: string): void => { block(x, y, bw, bh, '#2c364d'); if (q.left) block(x, y, Math.max(bh, (bw * q.left) / 100), bh, q.state === 'ok' ? color : STATE_COLOR[q.state]); };

    if (wall) this.cells(shown.length).forEach(({ x, w: cw, r }, i) => {
      const v = shown[i], k = shown.length <= 2 ? 1 : shown.length === 3 ? 0.82 : 0.66, slim = shown.length > 3, tx = x + r * 2 + (slim ? 0.115 : 0.14), room = cw - r * 2 - (slim ? 0.135 : 0.19), t = words(v);
      if (i) block(x - 0.004, -0.44, 0.008, 1.02, '#29334a', 0);
      // Marcas de um quarto, meio e três quartos atrás do vidro.
      for (const q of [0.25, 0.5, 0.75]) block(x + 0.035, -BASE - TALL * q - 0.003, r * 2 + 0.07, 0.006, '#46536f', 0);
      let y = -0.4;
      const [brand, ...parts] = v.name.split(' · ');
      const detail = parts.join(' · ');
      block(tx, y - 0.032 * k, 0.05 * k, 0.05 * k, v.color, 0.012); write(brand, tx + 0.075 * k, y - 0.005, fit(brand, 0.088 * k, room - 0.076 * k), INK, room - 0.075 * k, 800);
      if (detail) { y += 0.072 * k; write(detail, tx, y, fit(detail, 0.07 * k, room, 600), DIM, room, 600); }
      y += 0.235 * k; write(t.big, tx - 0.008, y, fit(t.big, 0.27 * k, room), t.color, room + 0.02, 800);
      y += 0.19 * k - 0.092 * k;
      // Coluna estreita: quebra a frase em duas linhas em vez de encolher a letra.
      const say = (s: string, cut: RegExp, color: string, bold: number): void => { for (const part of slim ? s.split(cut) : [s]) { y += slim ? 0.074 : 0.092 * k; write(part, tx, y, fit(part, slim ? 0.056 : 0.066 * k, room, bold), color, room, bold); } };
      say(t.what, / (?=da)/, '#c6d0e2', 600);
      if (v.main.back) { y += slim ? 0.02 : 0; say(v.main.back, /(?<=em) /, v.main.state === 'ok' ? '#c6d0e2' : INK, 700); }
      const n = note(v);
      if (n) { y += slim ? 0.092 : 0.088 * k; write(n, tx, y, fit(n, slim ? 0.048 : 0.054 * k, room, 600), STATE_COLOR.low, room, 600); }
      v.rest.slice(0, 2).forEach((q, j, all) => {
        const at = 0.56 - (all.length - 1 - j) * (slim ? 0.125 : 0.15 * k);
        write(WINDOW[q.kind!][1], tx, at - 0.052, 0.054 * k, DIM, room * 0.62, 600); write(q.state === 'out' ? 'acabou' : pct(q, v.old), tx + room, at - 0.052, 0.054 * k, q.state === 'ok' ? INK : STATE_COLOR[q.state], room * 0.45, 700, true);
        meter(q, tx, at, room, 0.026, v.color);
      });
    });
    else {
      const room = w - 0.2, step = Math.min(0.3, 1.16 / shown.length), k = step / 0.3;
      shown.forEach((v, i) => {
        const y = top + 0.25 + i * step, t = words(v), big = t.big === 'Acabou' ? 'acabou' : t.big, n = write(big, w / 2 - 0.1, y + 0.05 * k, 0.1 * k, t.color, 0.5, 800, true);
        block(left, y + 0.028 * k, 0.045 * k, 0.045 * k, v.color, 0.01); write(v.name, left + 0.065 * k, y + 0.052 * k, 0.08 * k, INK, room - n - 0.12, 700);
        meter(v.main, left, y + 0.118 * k, room, 0.034 * k, v.color);
        const foot = [v.main.kind ? WINDOW[v.main.kind][1] : 'Sem leitura', v.main.back, note(v)].filter(Boolean).join(' · ');
        write(foot, left, y + 0.198 * k, fit(foot, 0.05 * k, room, 600), note(v) ? STATE_COLOR.low : DIM, room, 600);
      });
    }
    this.map.needsUpdate = true;
  }
}
