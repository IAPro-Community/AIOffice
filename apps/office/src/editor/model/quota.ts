// Cotas das IAs: o que o painel da parede escreve. Sem número lido, diz que não leu; nunca chuta.
import { QUOTA_CRITICAL_LEFT, QUOTA_LOW_LEFT, type QuotaAccount, type QuotaWindow, type QuotaWindowKind } from '@aioffice3/protocol';

/** `out`: acabou. `none`: sem número que ainda valha. */
export type QuotaState = 'ok' | 'low' | 'critical' | 'out' | 'none';
export interface QuotaGauge {
  kind: QuotaWindowKind | null;
  /** Quanto resta, de 0 a 100. */
  left: number | null;
  state: QuotaState;
  /** "renova em 2 h 14", ou "volta em…" quando acabou. Vazio: a hora não é conhecida. */
  back: string;
}
export interface QuotaView {
  id: string; name: string; color: string;
  /** O limite que aperta primeiro: é ele que enche o tubo. */
  main: QuotaGauge;
  rest: QuotaGauge[];
  /** "lido há 3 h". Vazio: leitura recente. */
  old: string;
  demo: boolean;
  usageOnly?: boolean;
}

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, OLD = 30 * MIN;
export const STATE_COLOR: Record<QuotaState, string> = { ok: '#5fe0a0', low: '#ffb020', critical: '#ff5a4f', out: '#ff5a4f', none: '#8fa0bd' };
const COLORS: Record<string, string> = { 'claude-code': '#ff7d3c', codex: '#1fd6a6', antigravity: '#82aaff', opencode: '#e5ddc7', omp: '#bc94f9', gemini: '#4f8dff', hermes: '#a678ff', openbot: '#ffd23f', muse: '#ff6fb5' };
const SPARE = ['#4fc3ff', '#c08bff', '#ff8fc0', '#c6e04f', '#4f8dff', '#ffd23f'];

/** Tempo que falta, do jeito que se fala. */
export function span(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / MIN));
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return m % 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m / 60} h`;
  const h = Math.ceil(m / 60), d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} ${d === 1 ? 'dia' : 'dias'}`;
}
function ago(ms: number): string {
  if (ms < HOUR) return `lido há ${Math.floor(ms / MIN)} min`;
  if (ms < DAY) return `lido há ${Math.floor(ms / HOUR)} h`;
  const d = Math.floor(ms / DAY);
  return `lido há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}
function gauge(w: QuotaWindow, now: number, gone = false): QuotaGauge {
  const raw = gone ? 0 : Math.min(100, Math.max(0, 100 - w.usedPercent)), left = raw > 0 && raw < 1 ? 1 : Math.round(raw);
  const state = left <= 0 ? 'out' : left <= QUOTA_CRITICAL_LEFT ? 'critical' : left <= QUOTA_LOW_LEFT ? 'low' : 'ok';
  return { kind: w.kind, left, state, back: w.resetsAt === undefined ? '' : `${state === 'out' ? 'volta' : 'renova'} em ${span(w.resetsAt - now)}` };
}

export function quotaViews(accounts: readonly QuotaAccount[], now: number): QuotaView[] {
  const used = new Set<string>();
  return accounts.map((a) => {
    const color = [COLORS[a.provider], ...SPARE].find((c) => c && !used.has(c)) ?? SPARE[0];
    used.add(color);
    // Entre duas leituras a janela pode ter virado: o número velho não vale mais.
    const live = a.windows.filter((w) => w.resetsAt === undefined || w.resetsAt > now);
    // Limite de um modelo só não para a conta inteira, então não manda no tubo.
    const wide = live.filter((w) => w.kind === 'session' || w.kind === 'week' || w.kind === 'month' || w.kind === 'billing');
    const tight = wide.sort((x, y) => y.usedPercent - x.usedPercent)[0];
    // A janela que zerou pode ter virado depois da leitura; aí "acabou" também não vale mais.
    const gone = !!a.exhausted && live.length === a.windows.length;
    const main: QuotaGauge = tight ? gauge(tight, now, gone) : { kind: null, left: gone ? 0 : null, state: gone ? 'out' : 'none', back: '' };
    const late = now - a.readAt;
    return { id: a.id, name: a.label, color, main, rest: live.filter((w) => w !== tight).map((w) => gauge(w, now)), old: a.readAt > 0 && (a.state === 'stale' || late > OLD) ? ago(Math.max(MIN, late)) : '', demo: !!a.demo, ...(a.activity && !tight ? { usageOnly: true } : {}) };
  });
}

/** O pior estado do painel: decide a cor da luz que ele joga na sala. */
export function quotaMood(views: readonly QuotaView[]): QuotaState {
  for (const s of ['out', 'critical', 'low', 'ok'] as const) if (views.some((v) => v.main.state === s)) return s;
  return 'none';
}
