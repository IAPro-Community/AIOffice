// Replay do dia dentro do escritório: o que muda na cena enquanto ela mostra o passado. Mesmas regras da 2.4.7.
// Puro: sem DOM nem Three. Quem carrega os quadros e desenha a barra é a tela do Histórico.
import type { AgentSnapshot } from '@aioffice3/protocol';
import { placeAgents, projectOf, roomTags, spotStats, type BuildingDoc } from '../../app/building.ts';
import type { RoomInfo, RoomTag } from '../../app/contracts.ts';

/** O que a barra do replay sabe e a cena não tem como adivinhar. Tudo opcional: sem isto, a cena se vira com a lista. */
export interface ReplayHow { /** Está em replay, mesmo com a lista vazia. */ replay?: boolean; /** Hora do quadro. */ at?: number; speed?: number; playing?: boolean }
export interface Past { id: string; since?: number; status?: string; projectId?: string; projectName?: string }

/** Os bonecos do passado chegam com este começo no identificador: nunca se confundem com os de agora. */
export const PAST = 'replay:';
export const isPast = (id: string): boolean => id.startsWith(PAST);

/** Quantas vezes mais rápido se anda. O dia corre a 60×, 180× ou 600×; o passo cresce com a raiz disso, senão ninguém vê as pernas. */
export const paceOf = (speed: number): number => (speed > 0 ? Math.min(16, Math.max(1, Math.round(Math.sqrt(speed) * 0.75))) : 0);
/** Pulo maior que isto não é o dia correndo: alguém arrastou a barra, ou o computador ficou desligado. */
export const LEAP = 20 * 60_000;

/** O relógio do replay. Idade de espera, sono e luz seguem ele, não a hora de agora. */
export class ReplayClock {
  at = 0;
  pace = paceOf(180);
  private readonly seen = new Map<string, number>();
  /** Recebe um quadro. Devolve `true` quando foi um pulo: todo mundo já aparece no lugar, sem andar. */
  next(list: readonly Past[], how: ReplayHow = {}): boolean {
    const was = this.at, last = list.reduce((m, a) => Math.max(m, a.since ?? 0), 0);
    // Sem a hora do quadro, vale a mudança mais nova que ele traz. Alguém com data anterior à que tinha: voltou no tempo.
    const back = how.at === undefined ? list.some((a) => (a.since ?? Infinity) < (this.seen.get(a.id) ?? -Infinity)) : how.at < was;
    this.at = how.at ?? (back ? last : Math.max(was, last));
    // Guarda também quem saiu: é o que mostra a volta no tempo depois de um quadro vazio.
    if (back) this.seen.clear();
    for (const a of list) if (a.since !== undefined) this.seen.set(a.id, a.since);
    this.pace = how.playing === false ? 0 : paceOf(how.speed ?? 180);
    return !was || back || this.at - was > LEAP;
  }
  reset(): void { this.at = 0; this.seen.clear(); this.pace = paceOf(180); }
}

/**
 * Quem fica em qual sala naquela hora: as mesmas regras do escritório ao vivo, só com a gente do quadro.
 * O projeto que hoje tem sala neste prédio (`homes`) volta para ela; projeto que já não existe pega uma sala livre.
 */
export class PastRooms {
  /** Placas daquela hora: quantos havia, se alguém esperava, e o projeto que ocupava a sala. */
  tags: RoomTag[] = [];
  private readonly claims = new Map<string, string>();
  private readonly at = new Map<string, string>();
  place(rooms: readonly RoomInfo[], list: readonly Past[], homes: ReadonlyMap<string, string> = new Map()): void {
    const floor = 'replay', b: BuildingDoc = { schemaVersion: 1, name: '', floors: [{ officeId: floor, name: '', rooms: [...rooms], role: 'general' }], pins: {}, waitInReception: true };
    const people = list as readonly AgentSnapshot[];
    for (const a of people) {
      const project = projectOf(a), home = homes.get(project), key = `${floor}/${home}`;
      if (home && !this.claims.has(project) && ![...this.claims.values()].includes(key)) this.claims.set(project, key);
    }
    const placed = placeAgents(b, people, this.claims);
    this.at.clear();
    if (rooms.length) for (const [id, p] of placed) if (p.roomId) this.at.set(id, p.roomId);
    this.tags = roomTags(b, floor, spotStats(b, people, placed, this.claims));
  }
  of(id: string): string | undefined { return this.at.get(id); }
}
