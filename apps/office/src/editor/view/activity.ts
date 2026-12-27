// Desenhos pequenos do tipo de trabalho, para o balão, e as telas dos monitores que mudam com ele.
import * as THREE from 'three';
import { drawScreen, iconSprite, type IconName, type ScreenMode } from '@aioffice/client/src/art/index.ts';
import type { ActivityKind } from '@aioffice3/protocol';
import { pixelTexture } from './textures.ts';

type WorkIcon = 'read' | 'edit' | 'search' | 'shell' | 'delegate' | 'tool' | 'test' | 'web';
export type BubbleIcon = IconName | `work_${WorkIcon}`;
const ART: Record<WorkIcon, { rows: readonly string[]; pal: Readonly<Record<string, string>> }> = {
  read: { rows: ['.........', 'bbbb.bbbb', 'bwwwbwwwb', 'bwlwbwlwb', 'bwwwbwwwb', 'bwlwbwlwb', 'bwwwbwwwb', 'bbbbbbbbb', '....b....'], pal: { b: '#2f6fb5', w: '#ffffff', l: '#8fa6c4' } },
  edit: { rows: ['......pp.', '.....yppp', '....yyypp', '...yyydy.', '..yyydy..', '.yyydy...', '.wydy....', 'kww......', 'kk.......'], pal: { p: '#e0637a', y: '#f2b632', d: '#c98a17', w: '#e9cfa4', k: '#2a2f3a' } },
  search: { rows: ['.ggggg...', 'gbbbbbg..', 'gbwbbbg..', 'gbbbbbg..', 'gbbbbbg..', '.ggggggg.', '.....gkkg', '......gkk', '.......gk'], pal: { g: '#55627a', b: '#a9d4f5', w: '#ffffff', k: '#8a5a32' } },
  shell: { rows: ['kkkkkkkkk', 'kddddddkk', 'kkkkkkkkk', 'kgkkkkkkk', 'kkgkkkkkk', 'kgkkkkkkk', 'kkkkgggkk', 'kkkkkkkkk', '.........'], pal: { k: '#1c2430', d: '#56657d', g: '#62e08a' } },
  delegate: { rows: ['.ss......', '.ss...ss.', 'bbbb..ss.', 'bbbb.oooo', 'bbbb.oooo', '.........', '.....g...', 'gggggGg..', '.....g...'], pal: { s: '#d9a27c', b: '#4579c4', o: '#df8a3a', g: '#3f9d5c', G: '#3f9d5c' } },
  tool: { rows: ['.mm...mm.', '.m.....m.', '.mm...mm.', '..mmmmm..', '...mmm...', '...mdm...', '...mdm...', '...mmm...', '....m....'], pal: { m: '#6f7c92', d: '#aab5c7' } },
  test: { rows: ['..kkkkk..', '...kwk...', '...kwk...', '...kwk...', '..kwwwk..', '..kgGgk..', '.kgggGgk.', '.kGggggk.', '..kkkkk..'], pal: { k: '#33405a', w: '#e8f1fb', g: '#3fb56b', G: '#8fe3ad' } },
  web: { rows: ['..bbbbb..', '.bwgwbwb.', 'bwgggbwwb', 'bbggbbgbb', 'bwgbwgggb', 'bbbbbgggb', 'bwwbwbgwb', '.bwbwbwb.', '..bbbbb..'], pal: { b: '#2f6fb5', w: '#a9d4f5', g: '#4bab5e' } },
};
/** Ícone de cada tipo. `wait` já tem o aviso "Precisa de você". */
export const KIND_ICON: Readonly<Record<ActivityKind | 'test' | 'web', BubbleIcon>> = { think: 'idea', message: 'chat', read: 'work_read', edit: 'work_edit', search: 'work_search', shell: 'work_shell', delegate: 'work_delegate', tool: 'work_tool', wait: 'question', test: 'work_test', web: 'work_web' };

/** Sempre um canvas novo, com cada ponto do desenho valendo dois na tela. */
export function bubbleIcon(name: BubbleIcon): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = (): CanvasRenderingContext2D => c.getContext('2d')!;
  if (name.startsWith('work_')) {
    const { rows, pal } = ART[name.slice(5) as WorkIcon];
    c.width = rows[0].length; c.height = rows.length;
    const x = g(); rows.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) { x.fillStyle = pal[k]; x.fillRect(i, j, 1, 1); } }));
  } else { const src = iconSprite(name as IconName).canvas; c.width = src.width; c.height = src.height; g().drawImage(src, 0, 0); }
  c.style.width = `${c.width * 2}px`; c.style.height = `${c.height * 2}px`;
  return c;
}

// ------------------------------------------------------------ telas

const W = 40, H = 22, SEEDS = 3, EVERY = 150;
interface Tube { mode: ScreenMode; seed: number; ctx: CanvasRenderingContext2D; map: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial }
/** Uma tela por tipo de trabalho, dividida entre os monitores: vinte agentes não viram vinte texturas. */
export class Screens {
  private readonly tubes = new Map<string, Tube>();
  private used = new Set<string>();
  private at = -Infinity;
  get(mode: ScreenMode, seed: number): THREE.Material {
    const key = `${mode}${seed % SEEDS}`; this.used.add(key);
    let k = this.tubes.get(key);
    if (!k) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const map = pixelTexture(c) as THREE.CanvasTexture;
      k = { mode, seed: 7 + (seed % SEEDS) * 41, ctx: c.getContext('2d')!, map, mat: new THREE.MeshBasicMaterial({ map, vertexColors: true }) };
      this.tubes.set(key, k); this.draw(k, 4000);
    }
    return k.mat;
  }
  /** Começa a contar de novo quais telas estão em uso. */
  reset(): void { this.used = new Set(); }
  private draw(k: Tube, ms: number): void { drawScreen(k.ctx, { x: 0, y: 0, w: W, h: H }, k.mode, ms, k.seed); k.map.needsUpdate = true; }
  paint(ms: number): void {
    if (ms - this.at < EVERY) return;
    this.at = ms;
    for (const key of this.used) { const k = this.tubes.get(key)!; if (k.mode !== 'off') this.draw(k, ms); }
  }
  dispose(): void { for (const k of this.tubes.values()) { k.map.dispose(); k.mat.dispose(); } this.tubes.clear(); }
}
