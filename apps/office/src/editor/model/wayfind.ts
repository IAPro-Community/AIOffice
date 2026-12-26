// Quadro de andares e placa de corredor: o que escrever em cada linha. Puro: sem DOM nem Three.
import { roomTitle, type DirectoryLine } from '../../app/contracts.ts';
import { passagesOf, roomColor, roleOf } from './rooms.ts';
import { HALF, roomAt, wallFrame, type OfficeScene, type Room, type WallItem, type Way } from './scene.ts';

export interface BoardLine extends DirectoryLine { /** Linha de "mais andares" quando não cabe tudo. */ more?: boolean }

/** Linhas que cabem no quadro, sempre com o andar aberto à vista. Sem lista: só o andar aberto. */
export function boardLines(lines: readonly DirectoryLine[], floorName: string, max = 8): BoardLine[] {
  if (!lines.length) return [{ label: '', name: floorName, here: true, count: 0 }];
  if (lines.length <= max) return [...lines];
  const room = max - 1, here = Math.max(0, lines.findIndex((l) => l.here)), from = Math.min(Math.max(0, here - (room >> 1)), lines.length - room);
  const cut = lines.slice(from, from + room), rest = lines.length - room;
  return [...cut, { label: '', name: rest === 1 ? 'mais 1 andar' : `mais ${rest} andares`, here: false, count: 0, more: true }];
}

/** A sala de que a placa fala: a de trás da parede; se for corredor ou nada, a da frente. */
export function plateRoom(doc: OfficeScene, it: WallItem): Room | undefined {
  const wall = doc.walls.find((w) => w.id === it.wallId);
  if (!wall) return undefined;
  const f = wallFrame(wall), at = (k: number): Room | undefined => roomAt(doc, f.ox + f.ux * it.at + f.nx * it.side * k, f.oz + f.uz * it.at + f.nz * it.side * k);
  const behind = at(-0.4);
  return behind && behind.role !== 'corridor' ? behind : at(0.4) ?? behind;
}
/** Nome na placa: o que a pessoa escreveu nela; sem isso, o da sala. */
export function plateText(it: WallItem, room?: Room, project?: string): string { return it.text?.trim() || (room ? roomTitle(room, project) : 'Sala'); }

export interface SignRow { way: Way | null; text: string; color: string }
const ORDER: Room['role'][] = ['cafe', 'meeting', 'project', 'lounge', 'reception', 'general'];

/** Linhas da placa de corredor: o que a pessoa escreveu, e o automático onde ela não mexeu. */
export function signRows(doc: OfficeScene, it: WallItem): SignRow[] {
  const auto = autoRows(doc, it);
  if (!it.rows) return auto;
  return [0, 1, 2].flatMap((i): SignRow[] => {
    const own = it.rows![i], text = own?.text?.trim() || auto[i]?.text;
    if (!text || own?.way === 'off') return [];
    return [{ way: own?.way === 'none' ? null : own?.way ?? auto[i]?.way ?? null, text, color: auto[i]?.color ?? '#8d97a5' }];
  });
}

/** Para onde fica cada tipo de sala, para quem lê a placa de frente. Até três linhas. */
export function autoRows(doc: OfficeScene, it: WallItem): SignRow[] {
  const wall = doc.walls.find((w) => w.id === it.wallId);
  if (!wall) return [];
  const f = wallFrame(wall), nx = f.nx * it.side, nz = f.nz * it.side, x = f.ox + f.ux * it.at, z = f.oz + f.uz * it.at;
  const here = roomAt(doc, x + nx * 0.4, z + nz * 0.4), out: SignRow[] = [];
  for (const role of ORDER) {
    const near = (doc.rooms ?? []).filter((r) => r.role === role && r !== here).map((r) => {
      const doors = passagesOf(doc, r).map((p) => ({ x: p.x, z: p.z }));
      const at = (doors.length ? doors : [{ x: (r.x + r.w / 2) * HALF, z: (r.z + r.d / 2) * HALF }]).map((p) => ({ ...p, l: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => a.l - b.l)[0];
      return { r, at };
    }).sort((a, b) => a.at.l - b.at.l);
    if (!near.length) continue;
    const { r, at } = near[0], dx = at.x - x, dz = at.z - z;
    // Direita de quem lê: a frente da placa é (nx, nz).
    const side = dx * nz - dz * nx, front = dx * nx + dz * nz;
    const way: Way = Math.abs(side) > 1 ? (side > 0 ? 'right' : 'left') : front > 1 ? 'down' : 'up';
    out.push({ way, text: near.length > 1 && role === 'project' ? 'Projetos' : r.name || roleOf(role).name, color: roomColor(r) });
    if (out.length === 3) break;
  }
  return out;
}
