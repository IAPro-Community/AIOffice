// Formato da folha de quadros dos bonecos. Puro: a cena, a prova e os testes leem daqui.
// O acordo com quem desenha está em DEV/SPECS/FOLHA-DE-QUADROS.md.

export const CELL_W = 64, CELL_H = 96;
/** Entre os pés: a linha vertical do meio do quadro e a última linha pintada da sola, contando do zero. */
export const FOOT_X = 32, FOOT_Y = 92;
/** Uma linha da imagem por direção, de cima para baixo. */
export const DRAWN = ['S', 'SE', 'E', 'NE', 'N'] as const;
export type Drawn = (typeof DRAWN)[number];
export type Facing = Drawn | 'SW' | 'W' | 'NW';
/** Em volta do boneco, de 45 em 45 graus: S olha para a câmera, E olha para a direita da tela. */
export const AROUND: readonly Facing[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
const MIRROR: Partial<Record<Facing, Drawn>> = { SW: 'SE', W: 'E', NW: 'NE' };

export type AnimName = 'idle' | 'walk' | 'sit' | 'type' | 'raise';
export interface Anim { /** Primeira coluna. */ from: number; frames: number; /** Duração de cada quadro. */ ms: number }
export const ANIMS: Readonly<Record<AnimName, Anim>> = {
  idle: { from: 0, frames: 2, ms: 700 },
  walk: { from: 2, frames: 4, ms: 150 },
  sit: { from: 6, frames: 2, ms: 900 },
  type: { from: 8, frames: 4, ms: 140 },
  raise: { from: 12, frames: 2, ms: 380 },
};
export const COLS = 14, SHEET_W = COLS * CELL_W, SHEET_H = DRAWN.length * CELL_H;

export const SHEET_FORMAT = 'aioffice-boneco@1';
export interface SheetInfo { id: string; name: string; ms: Record<AnimName, number> }

/** Lê a descrição que acompanha a imagem. `null` quando ela não serve: a cena usa o boneco de reserva. */
export function readSheet(raw: unknown, w: number, h: number): SheetInfo | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || o.format !== SHEET_FORMAT || w !== SHEET_W || h !== SHEET_H) return null;
  if (typeof o.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(o.id)) return null;
  const speeds = (o.ms && typeof o.ms === 'object' ? o.ms : {}) as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number, or: number): number => (typeof v === 'number' && v >= lo && v <= hi ? v : or);
  const ms = Object.fromEntries((Object.keys(ANIMS) as AnimName[]).map((k) => [k, num(speeds[k], 40, 5000, ANIMS[k].ms)])) as Record<AnimName, number>;
  return { id: o.id, name: typeof o.name === 'string' && o.name ? o.name.slice(0, 60) : o.id, ms };
}

const TAU = Math.PI * 2, STEP = TAU / 8;
/**
 * Direção do desenho pelo ângulo entre o rosto e a câmera (0 = olhando para ela, positivo = virando para a direita da tela).
 * `last` segura a direção de antes perto da divisa: girando a câmera devagar o boneco não fica piscando entre duas.
 */
export function facingOf(angle: number, last?: Facing): Facing {
  if (last) { const d = angle - AROUND.indexOf(last) * STEP; if (Math.abs(d - Math.round(d / TAU) * TAU) < STEP * 0.6) return last; }
  return AROUND[((Math.round(angle / STEP) % 8) + 8) % 8];
}

/** Animação da folha para uma pose da cena. Sem objeto na mão: ler, beber e conversar em pé viram "parado". */
export function animOf(pose: string, seated: boolean): AnimName {
  if (pose === 'walk') return 'walk';
  if (seated) return pose === 'type' ? 'type' : 'sit';
  return pose === 'raise_hand' ? 'raise' : 'idle';
}

/** Canto do quadro na folha. `flip`: desenhar espelhado. */
export function cellOf(facing: Facing, anim: AnimName, frame: number): { x: number; y: number; flip: boolean } {
  const drawn = MIRROR[facing] ?? (facing as Drawn), a = ANIMS[anim];
  return { x: (a.from + (((frame % a.frames) + a.frames) % a.frames)) * CELL_W, y: DRAWN.indexOf(drawn) * CELL_H, flip: facing in MIRROR };
}

/** Linhas do chão ao quadril de quem senta: daí para baixo a cena troca o desenho por pernas de verdade, dobradas no assento. */
export const HIP_ROWS = 24;
/** Em pé com as mãos à frente (pia, fliperama): o tronco de quem digita, erguido até o quadril de quem está em pé. Linhas do chão ao quadril, sentado e em pé; `wrist`: abaixo das mãos penduradas; `neck`: acima dos ombros; `wide`: meia largura do tronco sem os braços. */
export const TORSO = { sit: 27, stand: 38, wrist: 30, neck: 59, wide: 10 } as const;
/** Pose que a folha não traz, montada com dois quadros dela. */
export const handsOut = (pose: string, seated: boolean): boolean => !seated && pose === 'use';
export type Cloth = 'thigh' | 'shin' | 'shoe' | 'skin' | 'sleeve';
/** Onde ler cada cor: linha da folha, coluna e o pedaço do quadro (x, y, largura, altura). Pernas no perfil de quem senta; rosto e manga de frente. */
const PATCH: Readonly<Record<Cloth, readonly [number, number, number, number, number, number]>> = {
  thigh: [2, 6, 35, 65, 8, 7], shin: [2, 6, 42, 74, 9, 10], shoe: [2, 6, 49, 88, 8, 5], skin: [0, 0, 27, 21, 11, 9], sleeve: [0, 0, 41, 40, 7, 8],
};
/** Cores da roupa lidas do próprio desenho, de 0 a 255: a mais comum de cada pedaço, sem contar o contorno escuro quando há outra. */
export function clothesOf(data: Uint8ClampedArray | Uint8Array): Record<Cloth, [number, number, number]> {
  const read = ([row, col, x0, y0, w, h]: readonly [number, number, number, number, number, number]): [number, number, number] | null => {
    const seen = new Map<number, number>();
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const i = ((row * CELL_H + y) * SHEET_W + col * CELL_W + x) * 4;
      if (data[i + 3] < 128) continue;
      const c = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]; seen.set(c, (seen.get(c) ?? 0) + (data[i] + data[i + 1] + data[i + 2] < 72 ? 0.001 : 1));
    }
    const best = [...seen].sort((a, b) => b[1] - a[1])[0];
    return best ? [best[0] >> 16, (best[0] >> 8) & 255, best[0] & 255] : null;
  };
  const thigh = read(PATCH.thigh) ?? [58, 66, 98], shin = read(PATCH.shin) ?? thigh, skin = read(PATCH.skin) ?? [236, 190, 156];
  return { thigh, shin, shoe: read(PATCH.shoe) ?? shin, skin, sleeve: read(PATCH.sleeve) ?? skin };
}

/** O que está errado numa folha pronta, em frases para quem desenhou. Vazio: pode entrar na cena. */
export function checkSheet(data: Uint8ClampedArray | Uint8Array, w: number, h: number): string[] {
  if (w !== SHEET_W || h !== SHEET_H) return [`A imagem tem ${w}×${h}; precisa ter ${SHEET_W}×${SHEET_H}.`];
  const out: string[] = [];
  let soft = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0 && data[i] < 255) soft++;
  if (soft) out.push(`${soft} pixels meio transparentes: cada pixel é cheio ou vazio.`);
  DRAWN.forEach((dir, row) => {
    for (const [name, a] of Object.entries(ANIMS) as [AnimName, Anim][]) for (let f = 0; f < a.frames; f++) {
      let top = CELL_H, bottom = -1, left = CELL_W, right = -1;
      for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
        if (data[((row * CELL_H + y) * w + (a.from + f) * CELL_W + x) * 4 + 3] < 128) continue;
        top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
      }
      const at = `${dir} ${name} ${f + 1}`;
      if (bottom < 0) { out.push(`${at}: quadro vazio.`); continue; }
      if (bottom !== FOOT_Y) out.push(`${at}: o pé termina na linha ${bottom}; precisa ser a ${FOOT_Y}.`);
      if (top === 0 || left === 0 || right === CELL_W - 1) out.push(`${at}: o desenho encosta na borda do quadro e pode estar cortado.`);
    }
  });
  return out;
}
