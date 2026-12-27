// Jeito da cena que cada navegador guarda para si: relógio, agitação, nomes, balões e luz de sala vazia.
// Também as regras de tempo que vieram da 2.4.7. Puro: sem DOM nem Three.
import type { TimeOfDay } from './scene.ts';
import { WINGS, type WingMode } from './annex.ts';
import { readChoice, readSlots, SLOTS, type SeasonChoice, type Slot } from './season.ts';
import { readSound, SOUND_PREFS, type SoundPrefs } from './sound.ts';

export type Bubbles = 'all' | 'important' | 'none';
export type Liveliness = 'calm' | 'normal' | 'lively';
export interface Habits {
  /** A luz do escritório segue a hora deste aparelho. Desligado: vale a escolhida no andar. */
  clock: boolean;
  liveliness: Liveliness;
  names: boolean;
  bubbles: Bubbles;
  /** Sala sem ninguém fica de luz apagada. */
  dim: boolean;
  /** Sala que nasce para projeto sem sala: só em andar como veio do modelo, em todos, ou nunca. */
  wing: WingMode;
  /** Cenário de época: fixo, ou por data e horário. */
  season: SeasonChoice;
  /** No automático, as datas comemorativas também trocam o cenário. */
  holidays: boolean;
  slots: readonly Slot[];
  /** Vem desligado: barulho só com pedido. */
  sound: boolean;
  sounds: Readonly<SoundPrefs>;
}
export const HABITS: Readonly<Habits> = { clock: true, liveliness: 'normal', names: true, bubbles: 'important', dim: true, wing: 'new', season: 'auto', holidays: true, slots: SLOTS, sound: false, sounds: SOUND_PREFS };
export const BUBBLES: readonly Bubbles[] = ['important', 'all', 'none'];
export const LIVELINESS: readonly Liveliness[] = ['normal', 'lively', 'calm'];

/** O que veio gravado; campo estranho volta ao padrão. */
export function readHabits(raw: unknown): Habits {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bool = (k: 'clock' | 'names' | 'dim' | 'holidays' | 'sound'): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : HABITS[k]);
  return {
    clock: bool('clock'), names: bool('names'), dim: bool('dim'), holidays: bool('holidays'), sound: bool('sound'),
    season: readChoice(o.season), slots: readSlots(o.slots), sounds: readSound(o.sounds),
    wing: WINGS.find((v) => v === o.wing) ?? HABITS.wing,
    liveliness: LIVELINESS.find((v) => v === o.liveliness) ?? HABITS.liveliness,
    bubbles: BUBBLES.find((v) => v === o.bubbles) ?? HABITS.bubbles,
  };
}

/** Luz de cada hora. O amanhecer usa a mesma luz do entardecer. */
export function timeAt(hour: number): TimeOfDay {
  if (hour < 5 || hour >= 19) return 'night';
  return hour < 7 || hour >= 17 ? 'dusk' : 'day';
}
/** Hora em decimais. `?hora=21:30` no endereço finge outra hora, para conferir a luz. */
export function hourOf(now: Date, search = ''): number {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(new URLSearchParams(search).get('hora') ?? '');
  if (m && Number(m[1]) < 24 && Number(m[2] ?? 0) < 60) return Number(m[1]) + Number(m[2] ?? 0) / 60;
  return now.getHours() + now.getMinutes() / 60;
}

// ------------------------------------------------------------ espera de um comando

const MIN = 60_000;
/** Comando curto não conta como espera. */
export const WAIT_FROM = 10_000;
export type Wait = 'popcorn' | 'restless' | 'cobweb' | 'nap';
/** O que faz quem espera um comando terminar, pelo tempo de espera. `null`: ainda é cedo. */
export function waitOf(ms: number): Wait | null {
  if (ms < WAIT_FROM) return null;
  return ms < 3 * MIN ? 'popcorn' : ms < 10 * MIN ? 'restless' : ms < 25 * MIN ? 'cobweb' : 'nap';
}
/** `45 s`, `3 min`, `1 h 05`. */
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
/** Em "só importantes", o balão da espera aparece ao começar e volta de tempo em tempo. */
export function waitShown(ms: number): boolean {
  const t = ms - WAIT_FROM;
  return t >= 0 && (t < 6000 || t % 30_000 < 4000);
}
/** Livre há tanto tempo que já dá sono. */
export const DROWSY = 10 * MIN;

/** Quanto dura cada pausa: na cena animada todo mundo troca de lugar mais vezes. */
export const LINGER: Record<Liveliness, number> = { calm: 2.4, normal: 1, lively: 0.5 };
