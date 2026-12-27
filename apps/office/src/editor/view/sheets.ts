// Folhas de quadros dos bonecos: acha os arquivos, corta os quadros e entrega prontos para a cena.
// Formato em model/sheet.ts. Sem folha, ou com folha errada, quem pede recebe `null` e usa o gerador herdado.
import * as THREE from 'three';
import { ANIMS, CELL_H, CELL_W, cellOf, clothesOf, type Cloth, FOOT_X, FOOT_Y, readSheet, SHEET_H, SHEET_W, TORSO, type AnimName, type Facing, type SheetInfo } from '../model/sheet.ts';
import { pixelTexture } from './textures.ts';

/** Um quadro pronto para virar plano. `ax`, `ay`: ponto do chão, em pixels; `k`: metros por pixel; `top`: linhas vazias acima da cabeça. */
export interface Frame { map: THREE.Texture; w: number; h: number; ax: number; ay: number; top: number; k: number; flip?: boolean }

/** Metros por pixel, igual para todos: 80 px dão 1,70 m, e quem foi desenhado mais alto fica mais alto na sala. */
const K = 1.7 / 80;

const desk = document.createElement('canvas');
/** Primeira linha com desenho: a etiqueta encosta na cabeça, não na borda vazia do quadro. */
export function topRow(c: HTMLCanvasElement): number {
  // Uma cópia só para leitura: ler direto do desenho que vai para a placa é lento.
  desk.width = c.width; desk.height = c.height;
  const g = desk.getContext('2d', { willReadFrequently: true })!; g.drawImage(c, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) return Math.floor(i / 4 / c.width);
  return 0;
}

export class Sheet {
  private readonly cells = new Map<string, Frame>();
  constructor(readonly info: SheetInfo, private readonly image: CanvasImageSource) {}

  /** Quadro do instante `t` (segundos) da animação. Cada quadro tem textura própria: nada do vizinho vaza de longe. */
  frame(facing: Facing, anim: AnimName, t: number): Frame {
    const n = Math.floor((t * 1000) / this.info.ms[anim]) % ANIMS[anim].frames, { x, y, flip } = cellOf(facing, anim, n), key = `${x},${y},${flip}`;
    let f = this.cells.get(key);
    if (!f) {
      const twin = this.cells.get(`${x},${y},${!flip}`);
      if (twin) f = { ...twin, flip };
      else { const c = this.cut(x, y); f = { map: pixelTexture(c), w: CELL_W, h: CELL_H, ax: FOOT_X, ay: FOOT_Y + 1, top: topRow(c), k: K, flip }; }
      this.cells.set(key, f);
    }
    return f;
  }
  /** Em pé, com as mãos à frente: pernas do quadro parado, tronco do quadro que digita. `bare`: sem braço nenhum, porque a cena põe os dela até a torneira. */
  hands(facing: Facing, t: number, bare = false): Frame {
    const n = bare ? 0 : Math.floor((t * 1000) / this.info.ms.type) % ANIMS.type.frames, legs = cellOf(facing, 'idle', 0), top = bare ? legs : cellOf(facing, 'type', n), key = `${bare ? 'pia' : 'mãos'}${top.x},${top.y},${top.flip}`;
    let f = this.cells.get(key);
    if (!f) {
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, floor = FOOT_Y + 1, at = floor - TORSO.stand, up = bare ? 0 : TORSO.stand - TORSO.sit, knee = floor - TORSO.wrist; c.width = CELL_W; c.height = CELL_H; g.imageSmoothingEnabled = false;
      g.drawImage(this.image, legs.x, legs.y + knee, CELL_W, CELL_H - knee, 0, knee, CELL_W, CELL_H - knee);
      // As mãos penduradas do quadro parado ficam nesta faixa: a calça logo abaixo delas sobe até o quadril.
      g.drawImage(this.image, legs.x, legs.y + knee, CELL_W, 1, 0, at, CELL_W, knee - at);
      if (bare) {
        const neck = floor - TORSO.neck, w = TORSO.wide;
        g.drawImage(this.image, top.x, top.y, CELL_W, neck, 0, 0, CELL_W, neck);
        g.drawImage(this.image, top.x + FOOT_X - w, top.y + neck, w * 2, at - neck, FOOT_X - w, neck, w * 2, at - neck);
      } else g.drawImage(this.image, top.x, top.y + up, CELL_W, at, 0, 0, CELL_W, at);
      f = { map: pixelTexture(c), w: CELL_W, h: CELL_H, ax: FOOT_X, ay: floor, top: topRow(c), k: K, flip: top.flip }; this.cells.set(key, f);
    }
    return f;
  }
  private cut(x: number, y: number): HTMLCanvasElement {
    const c = document.createElement('canvas'); c.width = CELL_W; c.height = CELL_H;
    c.getContext('2d', { willReadFrequently: true })!.drawImage(this.image, x, y, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
    return c;
  }
  private dyes: Record<Cloth, THREE.Color> | null = null;
  /** Cores da roupa e da pele, para as pernas de quem senta e os braços na pia. */
  get cloth(): Record<Cloth, THREE.Color> {
    if (this.dyes) return this.dyes;
    const c = document.createElement('canvas'); c.width = SHEET_W; c.height = SHEET_H;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(this.image, 0, 0);
    const got = clothesOf(g.getImageData(0, 0, SHEET_W, SHEET_H).data);
    return (this.dyes = Object.fromEntries(Object.entries(got).map(([k, [r, gr, b]]) => [k, new THREE.Color().setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace)])) as Record<Cloth, THREE.Color>);
  }
  /** Rosto e ombros, de frente. */
  bust(scale: number): HTMLCanvasElement {
    const c = this.cut(0, 0), out = document.createElement('canvas'), side = 36, g = out.getContext('2d')!;
    out.width = out.height = side * scale; g.imageSmoothingEnabled = false;
    g.drawImage(c, FOOT_X - side / 2, Math.max(0, topRow(c) - 3), side, side, 0, 0, out.width, out.height);
    return out;
  }
  dispose(): void { for (const f of this.cells.values()) f.map.dispose(); this.cells.clear(); }
}

// ------------------------------------------------------------------ arquivos

const IMAGES = import.meta.glob<string>('../art/characters/*.png', { query: '?url', import: 'default', eager: true });
const NOTES = import.meta.glob<unknown>('../art/characters/*.json', { import: 'default', eager: true });

const ready = new Map<string, Sheet | null>(), waiting = new Map<string, (() => void)[]>();

/** Folha do personagem. `undefined`: ainda carregando, e `then` avisa quando chegar. `null`: não existe ou não serve. */
export function sheetOf(id: string, then?: () => void): Sheet | null | undefined {
  const got = ready.get(id);
  if (got !== undefined) return got;
  const list = waiting.get(id);
  if (list) { if (then) list.push(then); return undefined; }
  const url = IMAGES[`../art/characters/${id}.png`];
  if (!url) { ready.set(id, null); return null; }
  waiting.set(id, then ? [then] : []);
  const img = new Image(), done = (s: Sheet | null): void => { ready.set(id, s); const l = waiting.get(id) ?? []; waiting.delete(id); for (const f of l) f(); };
  img.onload = () => { const info = readSheet(NOTES[`../art/characters/${id}.json`], img.naturalWidth, img.naturalHeight); if (!info) console.warn(`Folha "${id}" fora do formato; uso o boneco de reserva.`); done(info && new Sheet(info, img)); };
  img.onerror = () => done(null);
  img.src = url;
  return undefined;
}
/** Folha que não veio de arquivo: a prova da cena entrega a dela aqui. */
export function putSheet(raw: unknown, image: HTMLCanvasElement | HTMLImageElement): Sheet | null {
  const info = readSheet(raw, image.width || SHEET_W, image.height || SHEET_H), s = info && new Sheet(info, image);
  if (s) { ready.get(s.info.id)?.dispose(); ready.set(s.info.id, s); }
  return s;
}
/** Solta as texturas; as folhas continuam na memória e voltam sozinhas se alguém pedir. */
export function freeSheets(): void { for (const s of ready.values()) s?.dispose(); }
