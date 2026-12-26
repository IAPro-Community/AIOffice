// Cenário de época: qual vale agora, por data comemorativa, por horário ou fixo. Mesmas regras da 2.4.7.
// Puro: sem DOM nem Three. O cenário é só jeito de mostrar, o andar gravado nunca muda por causa dele.

export const SEASONS = ['none', 'garden', 'sunset', 'aurora', 'christmas', 'halloween', 'new-year', 'carnival', 'easter', 'valentine', 'festa-junina', 'independence'] as const;
export type Season = (typeof SEASONS)[number];
export type SeasonChoice = 'auto' | Season;
export const SEASON_NAMES: Record<Season, string> = {
  none: 'Original', garden: 'Jardim', sunset: 'Pôr do sol', aurora: 'Aurora', christmas: 'Natal', halloween: 'Halloween', 'new-year': 'Ano-Novo',
  carnival: 'Carnaval', easter: 'Páscoa', valentine: 'Dia dos Namorados', 'festa-junina': 'Festa Junina', independence: 'Independência',
};

/** Hora local em HH:mm; cada faixa vale até começar a próxima. */
export interface Slot { start: string; season: Season }
export const SLOT_NAMES = ['Amanhecer', 'Dia', 'Fim de tarde', 'Noite'] as const;
export const SLOTS: readonly Slot[] = [{ start: '06:00', season: 'garden' }, { start: '10:00', season: 'none' }, { start: '17:00', season: 'sunset' }, { start: '20:00', season: 'aurora' }];

const isSeason = (v: unknown): v is Season => SEASONS.includes(v as Season);
const minutes = (v: string): number => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
/** Quatro faixas, com hora que existe e em ordem crescente. */
export function goodSlots(v: unknown): v is Slot[] {
  if (!Array.isArray(v) || v.length !== SLOTS.length) return false;
  let last = -1;
  for (const s of v as Partial<Slot>[]) {
    if (!s || typeof s.start !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start) || !isSeason(s.season) || minutes(s.start) <= last) return false;
    last = minutes(s.start);
  }
  return true;
}
export const readSlots = (v: unknown): Slot[] => (goodSlots(v) ? v : SLOTS).map(({ start, season }) => ({ start, season }));
export const readChoice = (v: unknown): SeasonChoice => (isSeason(v) ? v : 'auto');

const dayOf = (y: number, m: number, d: number): number => Math.floor(Date.UTC(y, m, d) / 86_400_000);
/** Domingo de Páscoa pela conta de Meeus. */
function easter(year: number): number {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), v = h + l - 7 * m + 114;
  return dayOf(year, Math.floor(v / 31) - 1, (v % 31) + 1);
}
/** Data comemorativa do dia, no calendário brasileiro. */
export function holidayOf(date: Date): Season | null {
  const m = date.getMonth() + 1, d = date.getDate(), from = dayOf(date.getFullYear(), m - 1, d) - easter(date.getFullYear());
  if (from >= -50 && from <= -47) return 'carnival';
  if (from >= -2 && from <= 0) return 'easter';
  if ((m === 12 && d >= 27) || (m === 1 && d <= 2)) return 'new-year';
  if (m === 10) return 'halloween';
  if (m === 11 || m === 12) return 'christmas';
  if (m === 6 && d >= 15) return 'festa-junina';
  if ((m === 2 && d === 14) || (m === 6 && d === 12)) return 'valentine';
  return m === 9 && d === 7 ? 'independence' : null;
}
/** Cenário fixo ganha de tudo; no automático, data comemorativa ganha do horário. */
export function seasonAt(date: Date, choice: SeasonChoice, holidays = true, slots: readonly Slot[] = SLOTS): Season {
  if (choice !== 'auto') return choice;
  const feast = holidays ? holidayOf(date) : null;
  if (feast) return feast;
  const now = date.getHours() * 60 + date.getMinutes();
  // Antes da primeira faixa ainda vale a última, da noite anterior.
  let on = slots[slots.length - 1];
  for (const s of slots) if (minutes(s.start) <= now) on = s;
  return on.season;
}
/** `?data=2026-06-24` e `?hora=21:30` no endereço fingem outro momento, para conferir o cenário. */
export function momentOf(now: Date, search = ''): Date {
  const q = new URLSearchParams(search), out = new Date(now), d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q.get('data') ?? ''), t = /^(\d{1,2})(?::(\d{2}))?$/.exec(q.get('hora') ?? '');
  if (d && Number(d[2]) >= 1 && Number(d[2]) <= 12 && Number(d[3]) >= 1 && Number(d[3]) <= new Date(Number(d[1]), Number(d[2]), 0).getDate()) out.setFullYear(Number(d[1]), Number(d[2]) - 1, Number(d[3]));
  if (t && Number(t[1]) < 24 && Number(t[2] ?? 0) < 60) out.setHours(Number(t[1]), Number(t[2] ?? 0), 0, 0);
  return out;
}

// ------------------------------------------------------------ o que muda na cena

export type Costume = 'santa' | 'witch' | 'pumpkin' | 'vampire';
export function costumeOf(season: Season, seed: number): Costume | undefined {
  if (season === 'christmas') return 'santa';
  return season === 'halloween' ? (['witch', 'pumpkin', 'vampire'] as const)[(seed >>> 0) % 3] : undefined;
}
export type Prop = 'tree' | 'gift' | 'pumpkin' | 'ghost' | 'flower' | 'crystal' | 'star';
/** Enfeite no lugar de uma planta: a primeira planta alta de cada sala e todo vasinho. O espaço que ela ocupa não muda. */
export function propOf(season: Season, plant: 'plant_tall' | 'plant_small', nth = 0): Prop | null {
  switch (season) {
    case 'none': case 'sunset': return null;
    case 'christmas': return plant === 'plant_tall' ? 'tree' : 'gift';
    case 'halloween': return plant === 'plant_tall' && nth % 3 === 0 ? 'ghost' : 'pumpkin';
    case 'aurora': return 'crystal';
    case 'new-year': return 'star';
    default: return 'flower';
  }
}
/** Trechos livres para o enfeite do alto da parede: tira de `parts` o que está em `busy`. Pedaço curto demais fica sem nada. */
export function freeRuns(parts: readonly (readonly [number, number])[], busy: readonly (readonly [number, number])[], least = 0.6): [number, number][] {
  let runs = parts.map(([a, b]): [number, number] => [a, b]);
  for (const [a, b] of busy) runs = runs.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]]));
  return runs.filter(([x, y]) => y - x >= least);
}
