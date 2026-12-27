/**
 * Cliente HTTP local para Histórico (D09), Meu dia (D10) e Replay (D11).
 * Usa somente GET locais na central; trata 404 (central sem o módulo) e 409 (revisão mudou).
 */
import type {
  DayStatsResponse,
  HistoryDaysInfo,
  HistoryListResponse,
  HistoryTranscriptResponse,
  ReplayFrame,
  TimelinePageResponse,
} from './history-model.ts';

export class HistoryApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' }, signal });
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined;
  }
  if (!res.ok || !body) {
    const msg =
      body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : `A central respondeu ${res.status}.`;
    throw new HistoryApiError(res.status, msg);
  }
  return body as T;
}

export interface HistoryClient {
  listSessions(params: { q?: string; provider?: string; account?: string; offset?: number; limit?: number }): Promise<HistoryListResponse>;
  readSession(id: string, params: { after?: number; limit?: number; revision?: string }): Promise<HistoryTranscriptResponse>;
  statsDays(): Promise<HistoryDaysInfo>;
  stats(day: string, source?: 'real' | 'legacy'): Promise<DayStatsResponse>;
  timelineDays(): Promise<HistoryDaysInfo>;
  timelinePage(day: string, params: { after?: number; limit?: number; source?: 'real' | 'legacy' }, signal?: AbortSignal): Promise<TimelinePageResponse>;
}

export function createHistoryClient(): HistoryClient {
  return {
    listSessions({ q, provider, account, offset = 0, limit = 30 }) {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (provider) sp.set('provider', provider);
      if (account) sp.set('account', account);
      sp.set('offset', String(offset));
      sp.set('limit', String(limit));
      return getJson<HistoryListResponse>(`/api/history?${sp.toString()}`);
    },
    readSession(id, { after = 0, limit = 100, revision }) {
      const sp = new URLSearchParams();
      sp.set('after', String(after));
      sp.set('limit', String(limit));
      if (revision) sp.set('revision', revision);
      return getJson<HistoryTranscriptResponse>(`/api/history/${encodeURIComponent(id)}?${sp.toString()}`);
    },
    statsDays() {
      return getJson<HistoryDaysInfo>('/api/stats/days');
    },
    stats(day, source) {
      const sp = new URLSearchParams({ day });
      if (source) sp.set('source', source);
      return getJson<DayStatsResponse>(`/api/stats?${sp.toString()}`);
    },
    timelineDays() {
      return getJson<HistoryDaysInfo>('/api/timeline/days');
    },
    timelinePage(day, { after = 0, limit = 120, source }, signal) {
      const sp = new URLSearchParams({ day, after: String(after), limit: String(limit) });
      if (source) sp.set('source', source);
      return getJson<TimelinePageResponse>(`/api/timeline?${sp.toString()}`, signal);
    },
  };
}

/**
 * Carrega todos os quadros paginados de um dia seguindo `next` em `after`.
 * Limite de segurança de páginas evita laço infinito se a central responder fora do esperado.
 */
export async function loadReplayDay(
  client: HistoryClient,
  day: string,
  source: 'real' | 'legacy' | undefined,
  onProgress?: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<{ frames: ReplayFrame[]; skipped: number; source: 'real' | 'legacy'; warnings: string[] }> {
  const frames: ReplayFrame[] = [];
  let after = 0;
  let skipped = 0;
  let resolvedSource: 'real' | 'legacy' = source ?? 'real';
  let warnings: string[] = [];
  for (let page = 0; page < 80; page += 1) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    const res = await client.timelinePage(day, { after, limit: 120, source }, signal);
    resolvedSource = res.source;
    warnings = res.warnings ?? warnings;
    if (typeof res.skipped === 'number') skipped = res.skipped;
    if (res.frames.length) frames.push(...res.frames);
    onProgress?.(frames.length);
    if (!res.more || res.next <= after) break;
    after = res.next;
  }
  return { frames, skipped, source: resolvedSource, warnings };
}
