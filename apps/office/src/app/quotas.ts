/**
 * Cotas das IAs do lado da tela: busca na central a cada 30 s e transforma os números em
 * palavras. As regras de leitura (o que é "atenção", o que é "acabou") são as mesmas da
 * peça de parede do editor, para a parede e o painel nunca discordarem.
 */
import { QUOTA_CRITICAL_LEFT, QUOTA_LOW_LEFT, type AgentSnapshot, type QuotaAccount, type QuotaWindow, type QuotaWindowKind } from '@aioffice3/protocol';
import type { OfficeApi } from './api.ts';

/** `out`: acabou. `none`: sem número que ainda valha. */
export type QuotaLevel = 'ok' | 'low' | 'critical' | 'out' | 'none';

export interface QuotaBar {
  kind: QuotaWindowKind;
  /** "Sessão de 5 h", "Semana". */
  label: string;
  /** Quanto resta, de 0 a 100. */
  left: number;
  level: QuotaLevel;
  /** Quando renova (epoch em ms), se a ferramenta informou. */
  resetsAt?: number;
  /** Só vale para um modelo (Opus, Sonnet): não para a conta inteira. */
  perModel: boolean;
}

export interface QuotaCard {
  id: string;
  label: string;
  provider: string;
  profiles?: string[];
  plan?: string;
  activity?: QuotaAccount['activity'];
  hasReading: boolean;
  demo: boolean;
  /** O pior limite que para a conta inteira. */
  level: QuotaLevel;
  /** O limite que aperta primeiro, se houver número. */
  tight?: QuotaBar;
  bars: QuotaBar[];
  /** Há quanto tempo a ferramenta gravou os números (ms). */
  age: number;
  /** A leitura é antiga: o número pode ter mudado. */
  old: boolean;
}

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Mesmo limite da central: depois disto a leitura aparece como antiga. */
export const QUOTA_OLD_MS = 30 * MIN;

export const WINDOW_WORDS: Record<QuotaWindowKind, string> = { session: 'Sessão de 5 h', week: 'Semana', month: '30 dias', billing: 'Ciclo mensal', week_fable: 'Semana, só Fable', week_opus: 'Semana, só Opus', week_sonnet: 'Semana, só Sonnet' };
export const LEVEL_WORDS: Record<QuotaLevel, string> = { ok: 'Folgado', low: 'Atenção', critical: 'Quase no fim', out: 'Acabou', none: 'Sem número' };
const RANK: Record<QuotaLevel, number> = { none: 0, ok: 1, low: 2, critical: 3, out: 4 };

export function levelOf(left: number): QuotaLevel {
  return left <= 0 ? 'out' : left <= QUOTA_CRITICAL_LEFT ? 'critical' : left <= QUOTA_LOW_LEFT ? 'low' : 'ok';
}

/** Quanto resta, arredondado. Um resto mínimo não vira 0: só é 0 quando acabou mesmo. */
export function leftOf(usedPercent: number): number {
  const raw = Math.min(100, Math.max(0, 100 - usedPercent));
  return raw > 0 && raw < 1 ? 1 : Math.round(raw);
}

function bar(w: QuotaWindow, gone: boolean): QuotaBar {
  const left = gone ? 0 : leftOf(w.usedPercent);
  return { kind: w.kind, label: WINDOW_WORDS[w.kind], left, level: levelOf(left), ...(w.resetsAt !== undefined ? { resetsAt: w.resetsAt } : {}), perModel: w.kind !== 'session' && w.kind !== 'week' && w.kind !== 'month' && w.kind !== 'billing' };
}

export function quotaCards(accounts: readonly QuotaAccount[], now: number): QuotaCard[] {
  return accounts.map((a) => {
    // Entre duas leituras a janela pode ter virado: o número velho não vale mais.
    const live = a.windows.filter((w) => w.resetsAt === undefined || w.resetsAt > now);
    const wide = live.filter((w) => w.kind === 'session' || w.kind === 'week' || w.kind === 'month' || w.kind === 'billing');
    const tightWindow = wide.sort((x, y) => y.usedPercent - x.usedPercent)[0];
    // "Acabou" só vale enquanto nenhuma janela virou depois da leitura.
    const gone = !!a.exhausted && live.length === a.windows.length;
    const bars = live.map((w) => bar(w, gone && w === tightWindow));
    const tight = tightWindow ? bars[live.indexOf(tightWindow)] : undefined;
    const age = Math.max(0, now - a.readAt);
    return {
      id: a.id, label: a.label, provider: a.provider, ...(Array.isArray(a.profiles) ? { profiles: [...a.profiles] } : {}), ...(a.plan ? { plan: a.plan } : {}), demo: !!a.demo,
      level: tight ? tight.level : gone ? 'out' : 'none',
      ...(tight ? { tight } : {}),
      bars, age, hasReading: a.readAt > 0, old: a.readAt > 0 && (a.state === 'stale' || age > QUOTA_OLD_MS),
      ...(a.activity ? { activity: a.activity } : {}),
    };
  });
}

/**
 * "resta 22%", "acabou". Em leitura antiga vira "resta até 22%": dentro da mesma janela o uso só
 * sobe, então o número velho é o teto do que ainda pode restar.
 */
export function leftWords(b: Pick<QuotaBar, 'left' | 'level'>, old: boolean): string {
  return b.level === 'out' ? 'acabou' : `resta ${old ? 'até ' : ''}${b.left}%`;
}

/** Tempo que falta, do jeito que se fala: "35 min", "2 h 14", "3 d 4 h". */
export function span(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / MIN));
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return m % 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m / 60} h`;
  const h = Math.ceil(m / 60), d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} ${d === 1 ? 'dia' : 'dias'}`;
}

/** "lido agora", "lido há 12 min", "lido há 3 h", "lido há 2 dias". */
export function ageWords(ms: number): string {
  if (ms < 2 * MIN) return 'lido agora';
  if (ms < HOUR) return `lido há ${Math.floor(ms / MIN)} min`;
  if (ms < DAY) return `lido há ${Math.floor(ms / HOUR)} h`;
  const d = Math.floor(ms / DAY);
  return `lido há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

/** "renova em 2 h 14 (às 01:30)" ou, depois de amanhã, "(sábado às 14:00)". Vazio se a hora não é conhecida. */
export function resetWords(b: Pick<QuotaBar, 'resetsAt' | 'level'>, now: number, timeZone?: string): string {
  if (b.resetsAt === undefined) return '';
  const at = new Date(b.resetsAt), away = b.resetsAt - now;
  const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(at);
  const day = away < 20 * HOUR ? '' : `${new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone }).format(at)} `;
  return `${b.level === 'out' ? 'volta' : 'renova'} em ${span(away)} (${day}às ${clock})`;
}

export interface QuotaSummary {
  level: QuotaLevel;
  /** Texto curto do botão: "resta 22%", "acabou", "sem leitura". */
  text: string;
  /** Frase inteira, para a dica e para leitores de tela. */
  title: string;
}

/** O aperto maior entre todas as contas: é o que o botão da barra de cima mostra. */
export function quotaSummary(cards: readonly QuotaCard[], now: number): QuotaSummary {
  const real = cards.some((c) => !c.demo) ? cards.filter((c) => !c.demo) : cards;
  const worst = [...real].filter((c) => c.level !== 'none').sort((a, b) => RANK[b.level] - RANK[a.level] || (a.tight?.left ?? 0) - (b.tight?.left ?? 0))[0];
  if (!worst) return { level: 'none', text: 'sem leitura', title: real.length ? 'Cotas das IAs: nenhuma conta com número válido agora.' : 'Cotas das IAs: nenhuma leitura neste computador ainda.' };
  const t = worst.tight;
  const text = worst.level === 'out' || !t ? 'acabou' : leftWords(t, worst.old);
  const back = t ? resetWords(t, now) : '';
  const what = t ? `${t.label.toLowerCase()}: ${leftWords(t, worst.old)}` : 'sem cota agora';
  return { level: worst.level, text, title: `Cotas das IAs. O mais apertado é ${worst.label}, ${what}${back ? `, ${back}` : ''}${worst.old ? ` (${ageWords(worst.age)})` : ''}.` };
}

/**
 * Avisos de quem piorou desde a última olhada: entrou em "atenção", "quase no fim" ou "acabou".
 * Devolve também o retrato novo, para a próxima comparação. Leitura antiga não avisa: o número pode não valer mais.
 */
export function quotaAlerts(before: ReadonlyMap<string, QuotaLevel> | null, cards: readonly QuotaCard[], now: number): { seen: Map<string, QuotaLevel>; alerts: { level: QuotaLevel; text: string }[] } {
  const seen = new Map<string, QuotaLevel>();
  const alerts: { level: QuotaLevel; text: string }[] = [];
  for (const card of cards) {
    for (const b of card.bars) {
      if (b.perModel) continue;
      const key = `${card.id}:${b.kind}`;
      seen.set(key, b.level);
      const was = before?.get(key);
      if (!before || card.old || card.demo || RANK[b.level] < RANK.low || (was !== undefined && RANK[b.level] <= RANK[was])) continue;
      const back = resetWords(b, now);
      alerts.push({ level: b.level, text: `${card.label}, ${b.label.toLowerCase()}: ${b.level === 'out' ? 'a cota acabou' : `resta ${b.left}%`}${back ? `, ${back}` : ''}.` });
    }
  }
  return { seen, alerts };
}

export interface QuotasSource {
  accounts(): readonly QuotaAccount[];
  /** Relógio da central agora (epoch em ms). */
  now(): number;
  /** Ainda não chegou nenhuma resposta. */
  loading(): boolean;
  /** A central parou de responder; os números podem estar velhos. */
  stale(): boolean;
  subscribe(listener: () => void): () => void;
  refresh(): Promise<void>;
}

const POLL_MS = 30_000;

export function createQuotasSource(api: Pick<OfficeApi, 'quotas'>): QuotasSource {
  let accounts: readonly QuotaAccount[] = [];
  let skew = 0;
  let loading = true;
  let failures = 0;
  let stale = false;
  let busy = false;
  const listeners = new Set<() => void>();

  async function refresh(): Promise<void> {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const res = await api.quotas();
      accounts = Array.isArray(res?.accounts) ? res.accounts : [];
      skew = typeof res?.now === 'number' && Number.isFinite(res.now) ? res.now - Date.now() : 0;
      failures = 0;
      stale = false;
      loading = false;
    } catch {
      failures += 1;
      if (failures >= 2) stale = true;
      loading = false;
    } finally {
      busy = false;
    }
    // Avisa sempre: mesmo com os mesmos números, o tempo até renovar mudou.
    listeners.forEach((fn) => fn());
  }

  void refresh();
  setInterval(() => void refresh(), POLL_MS);
  document.addEventListener('visibilitychange', () => void refresh());

  return {
    accounts: () => accounts,
    now: () => Date.now() + skew,
    loading: () => loading,
    stale: () => stale,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh,
  };
}

export interface QuotaTopChip {
  id: string;
  provider: string;
  shortLabel: string;
  text: string;
  level: QuotaLevel;
}

const SHORT_PROVIDER: Record<string, string> = {
  'claude-code': 'Claude',
  codex: 'Codex',
  antigravity: 'AGY',
  opencode: 'OpenCode',
  omp: 'OMP',
  gemini: 'Gemini',
  openbot: 'OpenBot',
};

function shortAccountLabel(card: QuotaCard): string {
  const clean = card.label.trim();
  if (clean && clean.length <= 12) return clean;
  const base = SHORT_PROVIDER[card.provider] ?? clean.slice(0, 10);
  const tag = /#\d+\b/.exec(clean)?.[0];
  return tag ? `${base} ${tag}` : base;
}

/** Resumo por conta para exibir direto na barra superior em telas largas, sem nunca somar contas. */
export function quotaTopChips(cards: readonly QuotaCard[], max = 3): { chips: QuotaTopChip[]; overflow: number } {
  const pool = cards.some((c) => !c.demo) ? cards.filter((c) => !c.demo) : cards;
  const numbered = pool.filter((c) => c.level !== 'none');
  const sorted = [...numbered].sort((a, b) => RANK[b.level] - RANK[a.level] || (a.tight?.left ?? 0) - (b.tight?.left ?? 0));
  // Mostra primeiro a conta mais apertada de cada provedor diferente; depois completa com as restantes.
  const picked: QuotaCard[] = [];
  const seenProvider = new Set<string>();
  for (const c of sorted) {
    if (picked.length >= max) break;
    if (!seenProvider.has(c.provider)) {
      seenProvider.add(c.provider);
      picked.push(c);
    }
  }
  for (const c of sorted) {
    if (picked.length >= max) break;
    if (!picked.includes(c)) picked.push(c);
  }
  const chips: QuotaTopChip[] = picked.map((c) => {
    const t = c.tight;
    const text = c.level === 'out' || !t ? '0%' : `${c.old ? '≤' : ''}${t.left}%`;
    return {
      id: c.id,
      provider: c.provider,
      shortLabel: shortAccountLabel(c),
      text,
      level: c.level,
    };
  });
  return { chips, overflow: Math.max(0, sorted.length - chips.length) };
}

/** A primeira vista reserva espaço para as ferramentas mais usadas. As demais páginas
 * conservam as contas separadas e nunca somam leituras de origens diferentes. */
export function wallPages(accounts: readonly QuotaAccount[]) {
  const first: QuotaAccount[] = [];
  for (const provider of ['antigravity', 'opencode', 'claude-code', 'codex']) {
    const account = accounts.find(a => !a.demo && a.provider === provider);
    if (account) first.push(account);
  }
  const ordered = [...first, ...accounts.filter(a => !first.includes(a))];
  const pages: QuotaAccount[][] = [];
  for (let i = 0; i < ordered.length; i += 4) pages.push(ordered.slice(i, i + 4));
  return pages;
}

export interface AgentQuotaLink {
  agent: AgentSnapshot;
  /** Conta única correspondente (`q.id` e `q.label`). Ausente quando não há correspondência única. */
  account?: { id: string; label: string };
}

export interface AgentQuotaMatchResult {
  /** Agentes online vinculados unicamente a cada `q.id`. */
  byAccountId: Map<string, AgentSnapshot[]>;
  /** Lista completa de agentes online com a conta correspondente (ou sem vínculo). */
  links: AgentQuotaLink[];
  /** Agentes online sem correspondência única de conta. */
  unlinked: AgentSnapshot[];
}

/**
 * Cruza cada agente online com as cotas por `q.provider === agent.provider && q.profiles?.includes(agent.key.account)`.
 * Sem correspondência única, mantém o agente sem vínculo; nunca soma janelas nem deduz vínculo pelo nome.
 */
export function matchAgentsToQuotas(
  accounts: readonly QuotaAccount[],
  agents: readonly AgentSnapshot[],
): AgentQuotaMatchResult {
  const byAccountId = new Map<string, AgentSnapshot[]>();
  const links: AgentQuotaLink[] = [];
  const unlinked: AgentSnapshot[] = [];

  for (const q of accounts) {
    byAccountId.set(q.id, []);
  }

  for (const agent of agents) {
    if (agent.status === 'offline') continue;
    const accountKey = agent.key?.account;
    const matches = typeof accountKey === 'string' && accountKey.length > 0
      ? accounts.filter((q) =>
        !!q.demo === !!agent.demo &&
        q.provider === agent.provider &&
        Array.isArray(q.profiles) &&
        q.profiles.includes(accountKey),
      )
      : [];
    if (matches.length === 1) {
      const hit = matches[0];
      const bucket = byAccountId.get(hit.id);
      if (bucket) bucket.push(agent);
      links.push({ agent, account: { id: hit.id, label: hit.label } });
    } else {
      unlinked.push(agent);
      links.push({ agent });
    }
  }

  return { byAccountId, links, unlinked };
}
