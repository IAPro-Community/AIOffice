// Nomes e balões acima dos bonecos sem um tapar o outro. Puro: em pixels da tela.

/** Um nome na tela. `x`: meio; `y`: linha de baixo; `z`: quem tem mais fica no lugar e os outros sobem. */
export interface Tag { x: number; y: number; w: number; h: number; z: number }
/** Espaço entre dois nomes, e o máximo que um nome se afasta da cabeça do dono. */
export const TAG_GAP = 2, TAG_LIFT = 84;

/** Quanto cada nome sobe, na ordem recebida. `null`: não há lugar por perto, e é melhor sumir do que virar borrão. `z` de `KEEP` em diante nunca some. */
export const KEEP = 1000;
export function spread(tags: readonly Tag[]): (number | null)[] {
  const out: (number | null)[] = tags.map(() => 0), put: Tag[] = [];
  const hit = (a: Tag, y: number, b: Tag): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + TAG_GAP && y > b.y - b.h - TAG_GAP && b.y > y - a.h - TAG_GAP;
  for (const i of tags.map((_, k) => k).filter((k) => tags[k].w > 0 && tags[k].h > 0).sort((a, b) => tags[b].z - tags[a].z || a - b)) {
    const t = tags[i];
    let y = t.y, wall: Tag | undefined;
    while (t.y - y <= TAG_LIFT && (wall = put.find((b) => hit(t, y, b)))) y = wall.y - wall.h - TAG_GAP;
    if (t.y - y > TAG_LIFT) { if (t.z < KEEP) { out[i] = null; continue; } y = t.y; }
    out[i] = t.y - y; put.push({ ...t, y });
  }
  return out;
}
