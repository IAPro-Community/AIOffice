/**
 * Modelos puros para Histórico de sessões (D09), Meu dia (D10) e Replay do escritório (D11).
 * Alinhados aos endpoints locais da central: /api/history, /api/stats e /api/timeline.
 */
import type { ActivityKind, AgentStatus, TimelineEvent } from '@aioffice3/protocol';
import { providerName } from '../agents/words.ts';
import type { EditorAgent, RoomInfo } from './contracts.ts';

// ---------- D09: Histórico de sessões encerradas (7 dias) ----------

export interface HistorySessionCard {
  id: string;
  title: string;
  name: string;
  provider: string;
  account: string;
  day: string;
  updatedAt: number;
  projectId?: string;
  projectName?: string;
  /** Presente apenas quando a sessão ainda está ativa na central agora. */
  liveId?: string;
}

export interface HistoryListResponse {
  sessions: HistorySessionCard[];
  total: number;
  next: number;
  more: boolean;
  tz: string;
}

export interface HistoryTranscriptResponse {
  id: string;
  revision: string;
  readOnly: true;
  recentOnly: true;
  events: TimelineEvent[];
  next: number;
  more: boolean;
}

export interface HistoryDayGroup {
  day: string;
  label: string;
  sessions: HistorySessionCard[];
}

// ---------- D10: Meu dia (/api/stats) ----------

export const TIMED_STATUSES = ['waiting', 'working', 'idle', 'shell'] as const;
export type TimedStatus = (typeof TIMED_STATUSES)[number];

export type StatusMs = Record<TimedStatus, number>;

export interface StatsCounts {
  prompts: number;
  toolCalls: number;
  tasksDone: number;
  tokensIn: number;
  tokensOut: number;
  costUSD: number;
}

export interface StatsTotals {
  ms: StatusMs;
  counts: StatsCounts;
  sessions: number;
  subagents: number;
  waits: number;
  longestWaitMs: number;
}

export interface RoomDayStats extends StatsTotals {
  id: string;
  name: string;
}

export interface AccountDayStats extends StatsTotals {
  id: string;
  name: string;
  short: string;
  color: string;
}

export interface HourDayStats {
  t: number;
  hour: number;
  ms: StatusMs;
}

export interface WaitDayStats {
  agentId: string;
  agentName: string;
  roomId: string;
  roomName: string;
  account: string;
  start: number;
  end: number;
  ms: number;
  reason?: string;
  ongoing?: boolean;
}

export interface DayStats {
  day: string;
  tz: string;
  start: number;
  end: number;
  updatedAt?: number;
  totals: StatsTotals & {
    waitWallMs: number;
  };
  rooms: RoomDayStats[];
  accounts: AccountDayStats[];
  hours: HourDayStats[];
  waits: WaitDayStats[];
}

export interface HistoryDaysInfo {
  days: string[];
  today: string;
  tz: string;
  currentDays: string[];
  legacyDays: string[];
  warnings: string[];
}

export interface DayStatsResponse {
  tz: string;
  today: string;
  source: 'real' | 'legacy';
  serverTime: number;
  stats: DayStats;
  partialUsage?: boolean;
  warnings: string[];
}

// ---------- D11: Replay do escritório (/api/timeline) ----------

export type ReplaySpeed = 60 | 180 | 600;
export const REPLAY_SPEEDS: readonly ReplaySpeed[] = [60, 180, 600];

export interface ReplayFrameAgent {
  id: string;
  status: AgentStatus;
  statusSince: number;
  appearanceSeed: number;
  provider: string;
  parentId?: string;
  projectId?: string;
  projectName?: string;
  activityKind?: ActivityKind;
}

export interface ReplayFrame {
  seq: number;
  at: number;
  boot: boolean;
  end: boolean;
  agents: ReplayFrameAgent[];
}

export interface TimelinePageResponse {
  tz: string;
  today: string;
  day: string;
  source: 'real' | 'legacy';
  serverTime: number;
  frames: ReplayFrame[];
  next: number;
  more: boolean;
  skipped?: number;
  warnings: string[];
}

// ---------- Formatação e helpers puros ----------

export const STATUS_LABELS: Record<TimedStatus, string> = {
  waiting: 'Esperando você',
  working: 'Trabalhando',
  idle: 'Livre',
  shell: 'Comando',
};

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 s';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec} s`;
  const totalMin = Math.floor(totalSec / 60);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${totalMin} min`;
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}

export function formatTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} mi`;
  if (n >= 10_000) return `${Math.round(n / 1000)} mil`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1).replace('.', ',')} mil`;
  return String(Math.round(n));
}

/** Nunca trata 0 como gratuidade: retorna null quando não há custo informado. */
export function formatCostUsd(usd: number): string | null {
  if (!Number.isFinite(usd) || usd <= 0) return null;
  if (usd < 0.01) return '< US$ 0,01';
  return `US$ ${usd.toFixed(2).replace('.', ',')}`;
}

export function formatClockFull(epochMs: number): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return '--:--:--';
  const d = new Date(epochMs);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatClockShort(epochMs: number): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return '--:--';
  const d = new Date(epochMs);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function parseDayParts(dayKey: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Dia de hoje (AAAA-MM-DD) no fuso da central ou, sem ele, no deste computador. Nunca em UTC: das 21h à meia-noite de Brasília o dia de hoje aparecia como "Ontem". */
export function todayKey(now: number = Date.now(), tz?: string): string {
  const parts = (zone?: string) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...(zone ? { timeZone: zone } : {}) }).formatToParts(new Date(now));
  let list: Intl.DateTimeFormatPart[];
  try { list = parts(tz); } catch { list = parts(); }
  const get = (type: string) => list.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatDayLabel(dayKey: string, todayKey: string): string {
  if (dayKey === todayKey) return 'Hoje';
  const a = parseDayParts(dayKey);
  const b = parseDayParts(todayKey);
  if (a && b) {
    const dayUtc = Date.UTC(a[0], a[1] - 1, a[2]);
    const todayUtc = Date.UTC(b[0], b[1] - 1, b[2]);
    const diffDays = Math.round((dayUtc - todayUtc) / 86_400_000);
    if (diffDays === -1) return 'Ontem';
    const d = new Date(Date.UTC(a[0], a[1] - 1, a[2], 12));
    const fmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(d);
    return fmt.charAt(0).toUpperCase() + fmt.slice(1);
  }
  return dayKey;
}

export function groupHistoryByDay(sessions: readonly HistorySessionCard[], todayKey: string): HistoryDayGroup[] {
  const map = new Map<string, HistorySessionCard[]>();
  for (const s of sessions) {
    const key = s.day || 'sem-data';
    let list = map.get(key);
    if (!list) {
      list = [];
      map.set(key, list);
    }
    list.push(s);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, list]) => ({
      day,
      label: day === 'sem-data' ? 'Outros' : formatDayLabel(day, todayKey),
      sessions: list.slice().sort((a, b) => b.updatedAt - a.updatedAt),
    }));
}

/** Verifica se o dia existe nos dois perfis (3.x e 2.x), apenas no legado ou apenas no atual. */
export function daySourceMode(day: string, info: Pick<HistoryDaysInfo, 'currentDays' | 'legacyDays'>): 'both' | 'legacy-only' | 'current-only' {
  const hasCurrent = info.currentDays.includes(day);
  const hasLegacy = info.legacyDays.includes(day);
  if (hasCurrent && hasLegacy) return 'both';
  if (hasLegacy) return 'legacy-only';
  return 'current-only';
}

export function sumVisibleMs(ms: StatusMs, visible: ReadonlySet<TimedStatus>): number {
  let total = 0;
  for (const k of TIMED_STATUSES) if (visible.has(k)) total += Math.max(0, ms[k] || 0);
  return total;
}

export interface HourBarView {
  hour: number;
  label: string;
  totalMs: number;
  segments: { status: TimedStatus; ms: number; pct: number }[];
}

export function buildHourBars(hours: readonly HourDayStats[], visible: ReadonlySet<TimedStatus>): { bars: HourBarView[]; maxMs: number } {
  const byHour = new Map<number, HourDayStats>();
  for (const h of hours) byHour.set(h.hour, h);
  let maxMs = 0;
  const raw = Array.from({ length: 24 }, (_, hour) => {
    const row = byHour.get(hour);
    const ms: StatusMs = row ? row.ms : { waiting: 0, working: 0, idle: 0, shell: 0 };
    const totalMs = sumVisibleMs(ms, visible);
    if (totalMs > maxMs) maxMs = totalMs;
    return { hour, ms, totalMs };
  });
  const scale = maxMs > 0 ? maxMs : 1;
  const bars: HourBarView[] = raw.map(({ hour, ms, totalMs }) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}h`,
    totalMs,
    segments: TIMED_STATUSES
      .filter((st) => visible.has(st) && (ms[st] || 0) > 0)
      .map((st) => ({ status: st, ms: ms[st], pct: (ms[st] / scale) * 100 })),
  }));
  return { bars, maxMs };
}

export function hasDayData(stats: DayStats): boolean {
  const m = stats.totals.ms;
  const c = stats.totals.counts;
  return (
    m.waiting + m.working + m.idle + m.shell > 0 ||
    c.prompts + c.toolCalls + c.tasksDone > 0 ||
    stats.rooms.length > 0 ||
    stats.waits.length > 0
  );
}

// ---------- Replay helpers ----------

const MIN_FRAME_DELAY_MS = 45;
const MAX_FRAME_DELAY_MS = 1400;
const END_PAUSE_DELAY_MS = 900;

/**
 * Calcula o intervalo real até o próximo quadro respeitando velocidade (60x/180x/600x),
 * pausa de encerramento (`end`) e reinício (`boot`) sem travar horas em lacunas longas.
 */
export function computeReplayStepDelay(current: ReplayFrame, next: ReplayFrame | undefined, speed: ReplaySpeed): number {
  if (!next) return 0;
  if (current.end) return END_PAUSE_DELAY_MS;
  const gapMs = next.at - current.at;
  if (!Number.isFinite(gapMs) || gapMs <= 0) return MIN_FRAME_DELAY_MS;
  // Se a central reiniciou depois de um intervalo grande, não ficar parado na pausa.
  if (next.boot && gapMs > 60_000) return END_PAUSE_DELAY_MS;
  const scaled = Math.round(gapMs / speed);
  return Math.max(MIN_FRAME_DELAY_MS, Math.min(MAX_FRAME_DELAY_MS, scaled));
}

/**
 * Converte um quadro gravado em agentes para a cena 3D sem misturar com o estado ao vivo.
 * Filtra agentes offline e tenta associar cada agente à sala do projeto correspondente no andar.
 */
export function replayFrameToEditorAgents(frame: ReplayFrame, floorRooms: readonly RoomInfo[] = []): EditorAgent[] {
  if (frame.end) return [];
  const roomByProject = new Map<string, string>();
  for (const room of floorRooms) {
    if (room.projectId && !roomByProject.has(room.projectId)) roomByProject.set(room.projectId, room.id);
  }
  return frame.agents
    .filter((a) => a.status !== 'offline')
    .map((a): EditorAgent => {
      const prov = providerName(a.provider);
      const label = a.projectName ? `${prov} · ${a.projectName}` : prov;
      return {
        id: `replay:${a.id}`,
        name: label,
        seed: a.appearanceSeed,
        status: a.status,
        since: a.statusSince,
        projectId: a.projectId,
        projectName: a.projectName,
        roomId: a.projectId ? roomByProject.get(a.projectId) : undefined,
        parentId: a.parentId ? `replay:${a.parentId}` : undefined,
        activityKind: a.activityKind,
      };
    });
}
