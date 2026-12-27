// Sons do escritório: o que pode tocar agora, com que volume, e o que a cena sugere tocar. Mesmas regras da 2.4.7.
// Puro: quem faz barulho é view/sound.ts.
import type { AgentStatus } from '@aioffice3/protocol';

/** `chime`: alguém precisa de você. `pop`: uma tarefa acabou. O resto é o ambiente. */
export type SoundKind = 'chime' | 'pop' | 'keys' | 'elevator' | 'pingpong' | 'table' | 'arcade';
export type SoundGroup = 'alerts' | 'keys' | 'elevator' | 'social';
export const SOUND_GROUPS: readonly SoundGroup[] = ['alerts', 'keys', 'elevator', 'social'];
export const GROUP_OF: Readonly<Record<SoundKind, SoundGroup>> = { chime: 'alerts', pop: 'alerts', keys: 'keys', elevator: 'elevator', pingpong: 'social', table: 'social', arcade: 'social' };
/** Tempo mínimo entre dois sons do mesmo canal, em milissegundos. */
export const MIN_GAP: Readonly<Record<SoundKind, number>> = { chime: 1200, pop: 1200, keys: 600, elevator: 1500, pingpong: 200, table: 200, arcade: 450 };
/** O sino e o estalo dividem o canal; a raquete e a mesa também. */
const CHANNEL: Readonly<Record<SoundKind, string>> = { chime: 'alerts', pop: 'alerts', keys: 'keys', elevator: 'elevator', pingpong: 'pingpong', table: 'pingpong', arcade: 'arcade' };
/** Teto de sons por segundo. O sino sempre passa. */
export const MAX_PER_SECOND = 7;

export interface SoundPrefs { /** 0 a 1. */ volume: number; alerts: boolean; keys: boolean; elevator: boolean; social: boolean }
export const SOUND_PREFS: Readonly<SoundPrefs> = { volume: 0.6, alerts: true, keys: true, elevator: true, social: true };
export function readSound(raw: unknown): SoundPrefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, bool = (k: SoundGroup): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : SOUND_PREFS[k]);
  return { volume: typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : SOUND_PREFS.volume, alerts: bool('alerts'), keys: bool('keys'), elevator: bool('elevator'), social: bool('social') };
}
/** O ouvido não é linear: assim o meio do controle soa como metade. */
export const loudness = (volume: number): number => Math.min(1, Math.max(0, volume)) ** 2;

export class SoundGate {
  private on = false;
  private prefs: SoundPrefs = { ...SOUND_PREFS };
  private readonly last = new Map<string, number>();
  private recent: number[] = [];

  configure(on: boolean, prefs: SoundPrefs): void { this.on = on; this.prefs = prefs; }
  allowed(kind: SoundKind): boolean { return this.on && this.prefs.volume > 0 && this.prefs[GROUP_OF[kind]]; }
  /** Força de 0 a 1 para tocar agora, ou `null` para ficar quieto. Com a aba escondida só o sino toca. */
  decide(kind: SoundKind, now: number, { hidden = false, gain = 1 }: { hidden?: boolean; gain?: number } = {}): number | null {
    if (!this.allowed(kind) || (hidden && kind !== 'chime')) return null;
    const ch = CHANNEL[kind], prev = this.last.get(ch);
    if (prev !== undefined && now - prev < MIN_GAP[kind]) return null;
    this.recent = this.recent.filter((t) => now - t < 1000);
    if (kind !== 'chime' && this.recent.length >= MAX_PER_SECOND) return null;
    const g = loudness(this.prefs.volume) * Math.min(1, Math.max(0, gain));
    if (g <= 0.0005) return null;
    this.last.set(ch, now); this.recent.push(now);
    return g;
  }
}

// ------------------------------------------------------------ avisos

/** Compara cada leitura com a anterior. Quem aparece agora, ou volta depois de sumir, não toca nada. */
export class StatusBell {
  private seen = new Map<string, AgentStatus>();
  next(list: readonly { id: string; status: AgentStatus }[]): 'chime' | 'pop' | null {
    let out: 'chime' | 'pop' | null = null;
    for (const { id, status } of list) {
      const was = this.seen.get(id);
      if (was === undefined || was === status || was === 'offline') continue;
      if (status === 'waiting_user') out = 'chime';
      else if (status === 'done' || (was === 'working' && status === 'idle')) out ??= 'pop';
    }
    this.seen = new Map(list.map((a) => [a.id, a.status]));
    return out;
  }
}

// ------------------------------------------------------------ ambiente

export interface Cue { kind: SoundKind; gain: number; pan: number; count?: number }
/** Lugar na tela: -1 na borda esquerda, 1 na direita. */
export interface Heard { x: number }
export interface Scene {
  /** Portas de elevador abertas, mesmo pouco. `seen`: à vista. */
  lifts: readonly (Heard & { id: string; seen: boolean })[];
  /** Só quem está à vista. */
  typing: readonly Heard[];
  /** `beat`: batidas da bola até aqui, zero entre um ponto e outro; `table`: a última foi na mesa. Sem elas, o ritmo vem do relógio. */
  rallies: readonly (Heard & { id: string; beat?: number; table?: boolean })[];
  arcades: readonly Heard[];
  /** Perto (1) ou longe (0,45): de longe tudo fica mais baixo. */
  near: number;
}
const KEYS_EVERY = 160, RALLY = 1100;
const panOf = (x: number): number => Math.max(-0.7, Math.min(0.7, x * 0.7));

export class SoundCues {
  private open = new Set<string>();
  private keysAt = -Infinity;
  private nextKeys = 0;
  private nextArcade = 0;
  private beats = new Map<string, number>();
  constructor(private readonly rng: () => number = Math.random) {}

  /** `now` em milissegundos. */
  next(now: number, s: Scene): Cue[] {
    const out: Cue[] = [];
    for (const l of s.lifts) if (!this.open.has(l.id)) out.push({ kind: 'elevator', gain: l.seen ? 1 : 0.5, pan: panOf(l.x) });
    this.open = new Set(s.lifts.map((l) => l.id));
    if (now - this.keysAt >= KEYS_EVERY) {
      this.keysAt = now;
      const n = s.typing.length;
      // Quanto mais gente digitando à vista, mais rajadas.
      if (n && now >= this.nextKeys && this.rng() <= Math.min(0.8, 0.3 + 0.12 * n)) {
        this.nextKeys = now + (700 + this.rng() * 1500) / Math.sqrt(Math.min(n, 6));
        out.push({ kind: 'keys', gain: s.near * Math.min(1, 0.6 + 0.1 * n), pan: panOf(s.typing.reduce((k, t) => k + t.x, 0) / n), count: 2 + Math.floor(this.rng() * 5) });
      }
    }
    const beats = new Map<string, number>(), beat = Math.floor(now / (RALLY / 2));
    for (const r of s.rallies) {
      const prev = this.beats.get(r.id), now = r.beat ?? beat;
      beats.set(r.id, now);
      if (prev !== undefined && prev !== now && now > 0) out.push({ kind: r.table ?? now % 2 === 1 ? 'table' : 'pingpong', gain: s.near, pan: panOf(r.x) });
    }
    this.beats = beats;
    if (s.arcades.length && now >= this.nextArcade) { this.nextArcade = now + 500 + this.rng() * 900; out.push({ kind: 'arcade', gain: s.near * 0.8, pan: panOf(s.arcades[0].x) }); }
    return out;
  }
}
