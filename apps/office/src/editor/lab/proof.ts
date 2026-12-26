// Prova da arte: sentado atrás da mesa nos quatro lados, as oito direções paradas e andando, e o boneco herdado ao lado para comparar.
import * as THREE from 'three';
import type { Pose } from '@aioffice/client/src/art/index.ts';
import { STARTERS, STYLES } from '../model/presets.ts';
import { FACING, HALF, resize, type FloorItem, type OfficeScene, type Rot, type TimeOfDay } from '../model/scene.ts';
import { Figure, lookOf, Wardrobe, type Act } from '../view/figure.ts';
import type { Stage } from '../view/stage.ts';

/** Mesa na frente de uma cadeira em (x, z), pelo lado para onde a cadeira olha. */
const AHEAD: Record<Rot, [number, number, Rot]> = { 0: [-1, 2, 2], 1: [2, -1, 3], 2: [-1, -2, 0], 3: [-2, -1, 1] };
const PLACES: [number, number][] = [[4, 5], [11, 5], [18, 5], [25, 5]];

export function proof(stage: Stage, time: TimeOfDay, character: string | undefined, style = 0): (dt: number) => void {
  const items: FloorItem[] = [], sitters: { rot: Rot; x: number; z: number; pose: Pose }[] = [];
  let n = 0;
  const put = (catalogId: string, x: number, z: number, rot: Rot, variant?: string): void => { items.push({ id: `i${n++}`, catalogId, x, z, rot, ...(variant ? { variant } : {}) }); };
  for (const [row, desk, variant, pose] of [[0, 'desk_standard', 'dual', 'type'], [8, 'desk_standard', 'note', 'type'], [16, 'desk_standing', 'single', 'sit']] as const) {
    PLACES.forEach(([x, z0], i) => {
      const rot = i as Rot, z = z0 + row, [dx, dz, r] = AHEAD[rot];
      put(row === 8 ? 'chair_gamer' : 'chair_ergonomic', x, z, rot); put(desk, x + dx, z + dz, r, variant);
      sitters.push({ rot, x: (x + 1) * HALF, z: (z + 1) * HALF, pose });
    });
  }
  const base = resize({ ...STARTERS.find((s) => s.id === 'vazio')!.build(STYLES[style]), items: [], wallItems: [] }, 30, 36) as OfficeScene;
  stage.sync({ ...base, id: 'prova', time, items }); stage.frame(true);

  const group = new THREE.Group(), wardrobe = new Wardrobe(), shadow = { geo: new THREE.CircleGeometry(0.3, 18).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }) };
  group.name = 'prova'; stage.scene.add(group);
  // Sem folha (`''`): o herdado.
  const make = (id = character): Figure => new Figure(group, wardrobe, shadow, 7, id), still = { held: 'none', rise: 0, toYou: false } as const;
  const seated = sitters.map((s) => ({ ...s, fig: make() })), around = Array.from({ length: 8 }, () => make()), walkers = [make(), make('')], old = make(''), hand = make();
  let t = 0;
  return (dt) => {
    t += dt;
    const v = lookOf(stage, time), show = (f: Figure, a: Omit<Act, 'held' | 'rise' | 'toYou' | 't'>): void => f.show({ ...still, ...a, t }, v);
    for (const s of seated) show(s.fig, { x: s.x, z: s.z, face: FACING[s.rot], pose: s.pose, seated: true });
    // Fila das oito direções, contadas a partir da câmera, andando no lugar.
    around.forEach((f, i) => { const a = v.yaw + (i * Math.PI) / 4; show(f, { x: 1.2 + i * 1.25, z: 14.2, face: [Math.sin(a), Math.cos(a)], pose: 'walk', seated: false }); });
    show(old, { x: 11.4, z: 14.2, face: [Math.sin(v.yaw), Math.cos(v.yaw)], pose: 'stand', seated: false }); show(hand, { x: 12.6, z: 14.2, face: [Math.sin(v.yaw), Math.cos(v.yaw)], pose: 'raise_hand', seated: false });
    // Volta de oito lados: passa pelas oito direções; o herdado vem atrás.
    walkers.forEach((f, i) => { const side = 1.1, k = ((t * 1.15) / side + 8 - i * 1.5) % 8, m = Math.floor(k); let x = 3.2, z = 15.9; for (let q = 0; q <= m; q++) { const a = (q * Math.PI) / 4, l = q < m ? side : (k - m) * side; x += Math.sin(a) * l; z += Math.cos(a) * l * 0.45; } const a = (m * Math.PI) / 4; show(f, { x, z, face: [Math.sin(a), Math.cos(a)], pose: 'walk', seated: false }); });
  };
}
