// Prova da cena, fora do programa: abre com `npm run dev` em /src/editor/lab/index.html.
// Endereço: ?arte=<id da folha> (sem isso, manequim), &hora=day|dusk|night, &estilo=0..5, &dpr= &w= &h=, &visual=light|min.
import '../ui/style.css';
import { checkSheet, SHEET_FORMAT, SHEET_H, SHEET_W } from '../model/sheet.ts';
import type { Quality } from '../model/pulse.ts';
import type { TimeOfDay } from '../model/scene.ts';
import { putSheet, sheetOf } from '../view/sheets.ts';
import { Stage } from '../view/stage.ts';
import { loadTiles, putTile, tilesFor } from '../view/tiles.ts';
import { mannequinSheet } from './mannequin.ts';
import { census, crowd, pace } from './pace.ts';
import { proof } from './proof.ts';

const q = new URLSearchParams(location.search), host = document.getElementById('palco')!, note = document.getElementById('nota')!;
if (q.has('dpr')) Object.defineProperty(window, 'devicePixelRatio', { value: Number(q.get('dpr')), configurable: true });
if (q.has('w')) Object.assign(host.style, { width: `${q.get('w')}px`, height: `${q.get('h')}px` });

const dummy = document.createElement('canvas'); dummy.width = SHEET_W; dummy.height = SHEET_H;
dummy.getContext('2d')!.putImageData(new ImageData(mannequinSheet(), SHEET_W, SHEET_H), 0, 0);
putSheet({ format: SHEET_FORMAT, id: 'manequim', name: 'Manequim' }, dummy);

/** Confere um PNG de folha; aceita endereço da mesma origem ou data URL. */
async function check(url: string): Promise<string[]> {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  return checkSheet(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}
/** Textura de mentira, com a emenda e o sentido visíveis. */
function fakeTile(id: string, a: string, b: string): void {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!; g.fillStyle = a; g.fillRect(0, 0, 64, 64); g.fillStyle = b;
  for (let y = 0; y < 64; y += 8) { g.fillRect(0, y + 7, 64, 1); g.fillRect((y * 5) % 64, y, 1, 7); }
  putTile(id, c);
}

const stage = new Stage(host);
stage.adapt = false;
if (q.has('visual')) stage.setQuality(q.get('visual') as Quality);
await loadTiles();
const art = q.get('arte') ?? 'manequim', begin = (): void => {
  const step = proof(stage, (q.get('hora') ?? 'day') as TimeOfDay, art, Number(q.get('estilo') ?? 0));
  stage.live = true; stage.onFrame = (dt) => step(dt);
  note.textContent = sheetOf(art) ? `Folha: ${art}` : `Folha "${art}" não existe ou não serve: boneco de reserva.`;
};
Object.assign(window, { stage, crowd, pace, census, check, fakeTile, tilesFor });
if (sheetOf(art, begin) !== undefined) begin();
