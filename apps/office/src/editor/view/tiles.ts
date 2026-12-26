// Texturas prontas de piso e parede: PNG de 64×64 que se repete e cobre 2 m × 2 m.
// Entram sozinhas: basta o arquivo `piso-*.png` ou `parede-*.png` estar em art/textures.
export type TileKind = 'floor' | 'wall';
export interface Tile { id: string; kind: TileKind; name: string; image: HTMLCanvasElement; /** Cor média: rodapé, letreiros e o acabamento de reserva combinam com ela. */ color: string }

export const TILE = 64;
const FILES = import.meta.glob<string>('../art/textures/*.png', { query: '?url', import: 'default', eager: true });
const tiles = new Map<string, Tile>();

export const tileOf = (id: string | undefined): Tile | undefined => (id === undefined ? undefined : tiles.get(id));
export const tilesFor = (kind: TileKind): Tile[] => [...tiles.values()].filter((t) => t.kind === kind);

/** `piso-madeira-clara` vira "Madeira clara". `false` quando a imagem não serve. */
export function putTile(id: string, src: HTMLImageElement | HTMLCanvasElement): boolean {
  const [, use, rest] = /^(piso|parede)-([a-z0-9-]{1,32})$/.exec(id) ?? [];
  if (!use || src.width !== TILE || src.height !== TILE) return false;
  const image = document.createElement('canvas'); image.width = image.height = TILE;
  const g = image.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, TILE, TILE).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 255) return false; for (let k = 0; k < 3; k++) sum[k] += d[i + k]; }
  const name = rest.replaceAll('-', ' ');
  tiles.set(id, { id, kind: use === 'piso' ? 'floor' : 'wall', name: name[0].toUpperCase() + name.slice(1), image, color: `#${sum.map((v) => Math.round(v / (TILE * TILE)).toString(16).padStart(2, '0')).join('')}` });
  return true;
}

/** Antes do primeiro quadro. Arquivo que não abre ou está fora do formato fica de fora, e a cena usa o acabamento comum. */
export async function loadTiles(): Promise<void> {
  await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
    const id = path.slice(path.lastIndexOf('/') + 1, -4), img = new Image();
    img.src = url;
    try { await img.decode(); } catch { return; }
    if (!putTile(id, img)) console.warn(`Textura "${id}" fora do formato; ela não aparece na lista.`);
  }));
}
