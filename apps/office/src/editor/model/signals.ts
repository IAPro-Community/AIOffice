// Sinais que a central manda junto de cada agente e o que a cena faz com eles: comando que terminou, evento do GitHub,
// tipo do trabalho e subagente. Mesmas regras da 2.4.7. Puro: sem DOM nem Three.
import type { ScreenMode } from '@aioffice/client/src/art/index.ts';
import type { ActivityKind, AgentStatus, GitHubEventKind } from '@aioffice3/protocol';
import { WAIT_FROM } from './habits.ts';

export interface Signals {
  id: string; status: AgentStatus; since?: number; parentId?: string;
  lastCommand?: { seq: number; at: number; ok: boolean; durationMs?: number };
  githubEvent?: { seq: number; at: number; kind: GitHubEventKind };
}
/** `ms`: quanto o comando durou. A central informa, também nos de segundo plano; sem isso, vale o tempo que o agente ficou esperando. */
export type News = { id: string; kind: 'command'; ok: boolean; ms: number } | { id: string; kind: 'github'; event: GitHubEventKind };

interface Seen { command: Mark; github: Mark; /** Desde quando está num comando, enquanto está. */ shell: number | null }
type Mark = { seq: number; at: number };
const NONE: Mark = { seq: 0, at: 0 };
const newer = (s: Mark | undefined, was: Mark): s is Mark => !!s && s.seq !== was.seq && s.at >= was.at;

/** Compara cada leitura com a anterior. O que já estava lá quando o agente aparece não anima nada. */
export class SignalFeed {
  private seen = new Map<string, Seen>();
  next(list: readonly Signals[]): News[] {
    const out: News[] = [], now = new Map<string, Seen>();
    for (const a of list) {
      const was = this.seen.get(a.id), cmd = a.lastCommand, git = a.githubEvent;
      if (was && newer(cmd, was.command)) out.push({ id: a.id, kind: 'command', ok: cmd.ok, ms: cmd.durationMs ?? (was.shell === null ? 0 : Math.max(0, cmd.at - Math.max(was.shell, was.command.at))) });
      if (was && newer(git, was.github)) out.push({ id: a.id, kind: 'github', event: git.kind });
      now.set(a.id, { command: cmd ?? was?.command ?? NONE, github: git ?? was?.github ?? NONE, shell: a.status === 'shell' ? a.since ?? was?.shell ?? null : null });
    }
    this.seen = now;
    return out;
  }
  clear(): void { this.seen.clear(); }
}
/** Agente roda comando curto o tempo todo: só o que fez esperar vira festa ou chuva. */
export const worthy = (n: { ms: number }): boolean => n.ms >= WAIT_FROM;

// ------------------------------------------------------------ festa e alarme

export const PARTY_MS = 12_000, ALARM_MS = 10 * 60_000;
export type PartyKind = 'pr_opened' | 'pr_merged' | 'release' | 'ci_passed';
export interface Mood { party: { kind: PartyKind; from: number; until: number; by: string } | null; alarm: { from: number; until: number; by: string } | null }
export const MOOD_TEXT: Readonly<Record<PartyKind | 'ci_failed', string>> = { pr_opened: 'PR aberto!', pr_merged: 'PR mergeado!', release: 'Release no ar!', ci_passed: 'CI verde de novo!', ci_failed: 'CI falhou' };

/** O clima de cada sala. A festa passa na frente do alarme, e ele volta quando ela acaba. */
export class Moods {
  private readonly all = new Map<string, Mood>();
  /** Devolve o que começou agora, se começou. */
  hear(room: string, event: GitHubEventKind, by: string, now: number): 'party' | 'alarm' | null {
    const m = this.at(room, now) ?? { party: null, alarm: null };
    if (event === 'push' || (event === 'ci_passed' && !m.alarm)) return null;
    if (event === 'ci_failed') { this.all.set(room, { party: null, alarm: { from: now, until: now + ALARM_MS, by } }); return 'alarm'; }
    this.all.set(room, { party: { kind: event, from: now, until: now + PARTY_MS, by }, alarm: event === 'ci_passed' ? null : m.alarm });
    return 'party';
  }
  at(room: string, now: number): Mood | null {
    const m = this.all.get(room);
    if (!m) return null;
    if (m.party && now >= m.party.until) m.party = null;
    if (m.alarm && now >= m.alarm.until) m.alarm = null;
    if (m.party || m.alarm) return m;
    this.all.delete(room);
    return null;
  }
  rooms(now: number): string[] { return [...this.all.keys()].filter((k) => this.at(k, now)); }
}
/** Papel picado por segundo: chuva forte no começo, rala no fim. `area` em metros quadrados. */
export function confettiRate(age: number, left: number, area: number): number {
  const base = Math.min(90, Math.max(18, area * 1.6));
  return left <= 0 ? 0 : base * (age < 1500 ? 2 : 1) * Math.min(1, left / 2000);
}

// ------------------------------------------------------------ tipo do trabalho

export const KIND_WORD: Readonly<Record<ActivityKind, string>> = { think: 'Pensando', message: 'Escrevendo a resposta', read: 'Lendo', edit: 'Editando', search: 'Procurando', shell: 'Rodando um comando', delegate: 'Passando para um subagente', tool: 'Usando uma ferramenta', wait: 'Esperando você' };
const SCREEN: Readonly<Record<ActivityKind, ScreenMode>> = { think: 'code', message: 'docs', read: 'docs', edit: 'code', search: 'search', shell: 'terminal', delegate: 'chat', tool: 'browser', wait: 'alert' };
/** O que o monitor mostra. `seated`: o dono já está na cadeira. `ms`: há quanto tempo está neste estado. */
export function screenOf(status: AgentStatus, kind: ActivityKind | undefined, seated: boolean, ms: number, activity?: string): ScreenMode {
  if (status === 'waiting_user') return 'alert';
  if (!seated) return 'idle';
  if (status === 'shell') return ms >= WAIT_FROM ? 'progress' : 'terminal';
  return status !== 'working' ? 'idle' : kindOf(kind, activity) === 'web' ? 'browser' : SCREEN[kind ?? 'think'];
}
const TESTS = /(?:^|[\s"'`(])(?:--)?(?:testes?|tests?|testar|testando|testing|unittest|vitest|jest|pytest|playwright|phpunit|mocha|rspec)(?=$|[\s"'`),:!?…]|\.(?:\s|$))/iu;
/** Mexer em arquivo de teste, ou instalar a ferramenta, não é rodar os testes. */
const NOT_RUN = /^(?:cd|ls|cat|mkdir|rm|cp|mv|git|gh|rg|grep|sed|awk|head|tail|find|touch|echo|diff|wc)\s|\s(?:i|install|add|ci)(?:\s|$)/iu;
/** Vale para a frase ("Rodar os testes") e para o comando inteiro ("cd app && npm test"). */
export function runsTests(activity: string): boolean {
  return activity.replace(/^[^:]*terminal:\s*/iu, '').split(/&&|\|\||[;|\n]/).map((p) => p.trim().replace(/^\$\s*/, '')).some((p) => !NOT_RUN.test(p) && TESTS.test(p));
}
/**
 * Testes e página da web são casos de comando, leitura, busca ou ferramenta que a 2.4.7 já separava. A central manda o tipo geral
 * e a frase do que o agente faz; a frase desempata. Sem palavra clara, fica o ícone do tipo geral.
 */
export function kindOf(kind: ActivityKind | undefined, activity = ''): ActivityKind | 'test' | 'web' | undefined {
  if (kind === 'shell' && runsTests(activity)) return 'test';
  if ((kind === 'read' || kind === 'search' || kind === 'tool') && /(^|[^\p{L}\p{N}])(na web|da web|web_?search|web_?fetch|browser|navegador)($|[^\p{L}\p{N}])/iu.test(activity)) return 'web';
  return kind;
}

// ------------------------------------------------------------ subagente

/** Subagente que acabou: entrega o resultado a quem pediu e vai embora. */
export const finished = (a: { parentId?: string; status: AgentStatus }): boolean => !!a.parentId && (a.status === 'done' || a.status === 'idle');
/** A central repete o nome do pai; o selo já diz que é subagente. */
export const shortName = (a: { name: string; parentId?: string }): string => (a.parentId ? a.name.replace(/^Subagente\s*·\s*/, '') || a.name : a.name);
