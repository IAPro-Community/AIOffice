/**
 * Personagens que o usuário montou: nome e aparência no lugar do que o sorteio daria.
 * Puro: sem DOM, sem central. Ficam gravados junto do prédio, então valem em toda janela.
 *
 * O personagem é do projeto. Quem o usa é uma sessão de cada vez: quando ela sai do escritório,
 * a próxima sessão do mesmo projeto chega com ele. Agente sem projeto não passa o dele a ninguém.
 */
import { NAME_MAX, PART_KEYS, nameKey, parseAppearanceParts, parseCharacterName, parseSeed, partsKey, type AppearanceParts, type PartKey } from '@aioffice/shared/appearance.ts';
import type { Appearance } from '@aioffice/client/src/art/index.ts';
import type { AgentSnapshot } from '@aioffice3/protocol';
import { projectOf } from './building.ts';

export { NAME_MAX };
export const CHARACTER_MAX = 200;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

export interface Character {
  id: string;
  /** Projeto dono (`projectOf`); vazio em agente sem projeto. */
  project: string;
  /** Agente que o usa agora, ou que usou por último. */
  owner: string;
  name: string;
  seed: number;
  /** Só o que difere do sorteio desta semente. */
  parts?: AppearanceParts;
  /** Quando foi montado. */
  at: number;
}
/** O que sai do editor de personagem. */
export interface Draft { name: string; seed: number; parts?: AppearanceParts }
/** Agente como a tela mostra: com o nome e a aparência que o usuário deu. */
export type DressedAgent = AgentSnapshot & { parts?: AppearanceParts; character?: string; given?: string };

type Someone = Pick<AgentSnapshot, 'id' | 'name' | 'status' | 'projectId' | 'projectName' | 'continues'>;

/** Lê a lista gravada; item fora do formato é descartado. */
export function readCharacters(raw: unknown): Character[] {
  const out: Character[] = [];
  for (const c of Array.isArray(raw) ? raw as Record<string, unknown>[] : []) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID.test(c.id) || out.some((o) => o.id === c.id) || out.length >= CHARACTER_MAX) continue;
    const name = parseCharacterName(c.name), seed = parseSeed(c.seed), parts = c.parts === undefined ? {} : parseAppearanceParts(c.parts);
    if (!name || seed === null || !parts || typeof c.project !== 'string' || c.project.length > 200 || typeof c.owner !== 'string' || !c.owner || c.owner.length > 200) continue;
    out.push({ id: c.id, project: c.project, owner: c.owner, name, seed, ...(partsKey(parts).replace(/,/g, '') ? { parts } : {}), at: typeof c.at === 'number' && Number.isFinite(c.at) ? c.at : 0 });
  }
  return out;
}

export const characterOf = (list: readonly Character[] | undefined, agentId: string): Character | undefined => list?.find((c) => c.owner === agentId);

/** Por que este nome não pode ser usado por este agente, ou `null` se pode. */
export function nameProblem(list: readonly Character[], agents: readonly Someone[], agent: Someone, raw: string): string | null {
  if (!raw.trim()) return 'Dê um nome ao personagem.';
  const name = parseCharacterName(raw);
  if (!name) return `Use um nome de até ${NAME_MAX} letras, sem caracteres especiais invisíveis.`;
  const key = nameKey(name), place = (a: Someone | undefined): string => a?.projectName || (a && projectOf(a)) || 'outro projeto';
  const other = agents.find((a) => a.id !== agent.id && a.status !== 'offline' && nameKey(characterOf(list, a.id)?.name ?? a.name) === key);
  if (other) return `${name} já está no escritório, em ${place(other)}. Escolha outro nome.`;
  const kept = list.find((c) => c.owner !== agent.id && nameKey(c.name) === key);
  if (kept) return `${name} já é um personagem de ${place(agents.find((a) => projectOf(a) === kept.project))}. Escolha outro nome.`;
  return null;
}

/** Grava (ou troca) o personagem deste agente; `null` volta ao sorteio. */
export function withCharacter(list: readonly Character[], agent: Someone, draft: Draft | null, id: string, at: number): Character[] {
  const old = characterOf(list, agent.id), rest = list.filter((c) => c.owner !== agent.id);
  if (!draft) return rest;
  const parts = draft.parts && Object.keys(draft.parts).length ? { parts: draft.parts } : {};
  // Cheio: sai o mais antigo.
  const kept = rest.length < CHARACTER_MAX ? rest : [...rest].sort((a, b) => b.at - a.at).slice(0, CHARACTER_MAX - 1);
  return [...kept, { id: old?.id ?? id, project: projectOf(agent), owner: agent.id, name: draft.name, seed: draft.seed, ...parts, at }];
}

/**
 * Personagem cujo dono saiu passa para outra sessão do mesmo projeto que ainda não tem um.
 * `gone` diz se o dono saiu de verdade: uma falha de um instante na lista não troca ninguém.
 * `beside` diz quem já trabalhava ao lado do dono: esse continua com a cara que tem.
 * Devolve a mesma lista quando nada muda.
 */
export function handedOver(list: readonly Character[], agents: readonly Someone[], gone: (ownerId: string) => boolean, beside: (ownerId: string, agentId: string) => boolean = () => false): readonly Character[] {
  const live = agents.filter((a) => a.status !== 'offline'), here = new Set(live.map((a) => a.id)), dressed = new Set(list.map((c) => c.owner));
  const heirs = live.filter((a) => !dressed.has(a.id) && !a.continues && projectOf(a)).sort((a, b) => (a.id < b.id ? -1 : 1));
  let next: Character[] | null = null;
  for (const c of [...list].sort((a, b) => b.at - a.at)) {
    if (!c.project || here.has(c.owner) || !gone(c.owner)) continue;
    const at = heirs.findIndex((a) => projectOf(a) === c.project && !beside(c.owner, a.id));
    if (at < 0) continue;
    const [heir] = heirs.splice(at, 1);
    next = (next ?? [...list]).map((k) => (k.id === c.id ? { ...k, owner: heir.id } : k));
  }
  return next ?? list;
}

/** A lista de agentes com o nome e a aparência que o usuário deu a cada um. */
export function dress(agents: readonly AgentSnapshot[], list: readonly Character[] | undefined): DressedAgent[] {
  if (!list?.length) return agents as DressedAgent[];
  const by = new Map(list.map((c) => [c.owner, c]));
  return agents.map((a): DressedAgent => {
    const c = by.get(a.id);
    return c ? { ...a, name: c.name, given: a.name, appearanceSeed: c.seed, ...(c.parts ? { parts: c.parts, character: `custom:${c.id}` } : {}) } : a;
  });
}

// ---- As peças do editor ----

/** Peças que diferem da aparência sorteada pela semente, em ordem fixa. */
export function changedParts(base: Appearance, edited: Appearance): AppearanceParts {
  const out: Record<string, string> = {};
  for (const k of PART_KEYS) {
    const v = edited[k];
    if (v !== undefined && v !== base[k]) out[k] = v;
  }
  return out as AppearanceParts;
}

export interface EditorRow { key: PartKey; label: string; kind: 'style' | 'color' }
const color = (key: PartKey, label = 'Cor'): EditorRow => ({ key, label, kind: 'color' });
const style = (key: PartKey, label = 'Estilo'): EditorRow => ({ key, label, kind: 'style' });
export const EDITOR_GROUPS: readonly { title: string; rows: readonly EditorRow[] }[] = [
  { title: 'Pele', rows: [color('skin', 'Tom')] },
  { title: 'Cabelo', rows: [style('hairStyle'), color('hair')] },
  { title: 'Barba', rows: [style('facialHair')] },
  { title: 'Olhos', rows: [color('eyes')] },
  { title: 'Parte de cima', rows: [style('topStyle'), color('top'), color('topAccent', 'Detalhe')] },
  { title: 'Parte de baixo', rows: [style('bottomStyle'), color('bottom')] },
  { title: 'Sapatos', rows: [color('shoes')] },
  { title: 'Acessório', rows: [style('accessory', 'Tipo'), color('accessoryColor')] },
];

const STYLE_LABELS: Partial<Record<PartKey, Readonly<Record<string, string>>>> = {
  hairStyle: {
    short: 'Curto', buzz: 'Raspado', spiky: 'Espetado', side_part: 'Repartido', curly: 'Cacheado', afro: 'Black power', bob: 'Chanel', long: 'Longo',
    ponytail: 'Rabo de cavalo', bun: 'Coque', pigtails: 'Maria-chiquinha', mohawk: 'Moicano', bald: 'Careca', wavy: 'Ondulado',
  },
  topStyle: { tshirt: 'Camiseta', hoodie: 'Moletom', shirt_tie: 'Camisa e gravata', sweater: 'Suéter', jacket: 'Jaqueta', blouse: 'Blusa', polo: 'Polo' },
  bottomStyle: { pants: 'Calça', shorts: 'Bermuda', skirt: 'Saia' },
  accessory: { none: 'Nenhum', glasses: 'Óculos', sunglasses: 'Óculos escuros', headphones: 'Fone', cap: 'Boné', beanie: 'Gorro', earrings: 'Brincos', bow: 'Laço' },
  facialHair: { none: 'Sem barba', stubble: 'Por fazer', beard: 'Barba', mustache: 'Bigode', goatee: 'Cavanhaque' },
};
export const styleLabel = (key: PartKey, value: string): string => STYLE_LABELS[key]?.[value] ?? value;
/** Sem acessório não há cor de acessório para escolher. */
export const rowVisible = (r: EditorRow, a: Pick<Appearance, 'accessory'>): boolean => !(r.key === 'accessoryColor' && a.accessory === 'none');
