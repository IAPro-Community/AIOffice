/**
 * Cotas das IAs: quanto do plano de cada conta já foi usado.
 *
 * Usa registros locais e a consulta /usage do Antigravity. A CLI gerencia sua própria conexão. OpenCode Go usa uma chave opcional.
 * Fontes locais principais:
 * - Claude Code, cache: `cachedUsageUtilization` do `~/.claude.json` (renova quando o Claude Code consulta o uso);
 * - Claude Code, ao vivo: arquivos pequenos de `~/.habblaud/usage`, gravados pelo plugin do Claude Code ou pelo script de statusline;
 * - Codex: `rate_limits` dos arquivos de sessão (só renova enquanto alguma sessão do Codex roda).
 *
 * Da conta só saem os números, o nome do plano e um identificador embaralhado. E-mail e
 * identificador real nunca entram na resposta.
 */
import { existsSync, closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { QuotaAccount, QuotaWindow, QuotaWindowKind, QuotasResponse } from '@aioffice3/protocol';
import { ompAccounts, openCode, reports } from './quota-local.ts';
import { sessionFinder } from './agents/files.ts';
import { registered, type Profile } from './profiles.ts';
import { hash32 } from './agents/types.ts';

export interface QuotaSources {
  profiles?: Profile[];
  liveUsage?: Map<string, Reading>;
  openbotDir?: string;
  ompDb?: string;
  opencodeDb?: string;
  reportsDir?: string;
  go?: (now: number) => QuotaAccount[];
  antigravity?: (now: number) => QuotaAccount[];
  /** `~/.claude.json`. Ausente = fonte desligada. */
  claudeJson?: string;
  /** Pasta de configuração da mesma conta (`~/.claude`), para casar com os arquivos ao vivo. */
  claudeConfigDir?: string;
  /** Pasta dos arquivos ao vivo (`~/.habblaud/usage`). Ausente = fonte desligada. */
  liveDir?: string;
  /** Pasta de sessões do Codex (`~/.codex/sessions`). Ausente = fonte desligada. */
  codexDir?: string;
  /** `auto`: contas de demonstração só quando não há nenhuma real. */
  demo: 'auto' | 'always' | 'never';
}

export interface Quotas {
  read(now: number): QuotasResponse;
}

/** Leitura mais velha que isto aparece como antiga. */
export const QUOTA_STALE_MS = 30 * 60_000;
/** Intervalo mínimo entre duas leituras do disco. */
const READ_EVERY_MS = 10_000;
const LIVE_FILE_MAX = 64 * 1024;
const CLAUDE_JSON_MAX = 32 * 1024 * 1024;
/** O Codex só entra se alguma sessão dos últimos dias trouxer números. */
const CODEX_LOOK_BACK_MS = 31 * 24 * 3_600_000;
const CODEX_FILES = 40;
const CODEX_TAIL_BYTES = 512 * 1024;
const PLAN_MAX = 40;

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : undefined);
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

/** Data ISO, epoch em ms ou epoch em segundos -> epoch em ms. */
export function toEpochMs(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v < 1e12 ? Math.round(v * 1000) : Math.round(v);
  if (typeof v === 'string' && v.trim()) {
    const asNumber = Number(v);
    if (Number.isFinite(asNumber) && asNumber > 0) return toEpochMs(asNumber);
    const t = Date.parse(v);
    return Number.isNaN(t) ? undefined : t;
  }
  return undefined;
}

// Preserva o último décimo para não anunciar esgotamento antes dos 100%.
const percent = (n: number): number => n >= 100 ? 100 : Math.min(99.9, Math.round(Math.max(0, n) * 10) / 10);

/** Uma leitura de uma fonte, antes de decidir o que ainda vale. */
export interface Reading {
  readAt: number;
  windows: QuotaWindow[];
  plan?: string;
  exhausted?: boolean;
}

function claudeWindow(kind: QuotaWindowKind, raw: unknown): QuotaWindow | undefined {
  const w = rec(raw);
  const used = num(w?.utilization);
  if (!w || used === undefined) return undefined;
  const resetsAt = toEpochMs(w.resets_at ?? w.resetsAt);
  return { kind, usedPercent: percent(used), ...(resetsAt !== undefined ? { resetsAt } : {}) };
}

/** Janelas no formato do Claude Code: `{ five_hour, seven_day, seven_day_opus, seven_day_sonnet }`. */
export function claudeWindows(raw: unknown): QuotaWindow[] {
  const r = rec(raw);
  if (!r) return [];
  const pairs: [QuotaWindowKind, unknown][] = [['session', r.five_hour], ['week', r.seven_day], ['week_opus', r.seven_day_opus], ['week_sonnet', r.seven_day_sonnet], ['week_fable', r.seven_day_fable]];
  return pairs.flatMap(([kind, value]) => claudeWindow(kind, value) ?? []);
}

/** O que interessa do `~/.claude.json`. `key` identifica a conta só dentro da central. */
export function readingFromClaudeJson(raw: unknown, now: number): (Reading & { key?: string }) | undefined {
  const root = rec(raw);
  const cached = rec(root?.cachedUsageUtilization);
  const readAt = toEpochMs(cached?.fetchedAtMs ?? cached?.fetchedAt);
  if (!cached || readAt === undefined) return undefined;
  const plan = text(rec(root?.oauthAccount)?.planDisplayName);
  const current = text(rec(root?.oauthAccount)?.accountUuid);
  const key = text(cached.accountUuid);
  if (key && current && current !== key) return undefined; // troca de login: nunca vincular o cache anterior
  return {
    readAt: Math.min(now, readAt),
    windows: claudeWindows(cached.utilization),
    ...(plan ? { plan: plan.slice(0, PLAN_MAX) } : {}),
    ...(key ? { key } : {}),
  };
}

/** Um arquivo ao vivo: `{ configDir, fetchedAt, five_hour, seven_day }`. */
export function readingFromLiveFile(raw: unknown, now: number, mtime: number): (Reading & { configDir?: string }) | undefined {
  const r = rec(raw);
  if (!r) return undefined;
  const windows = claudeWindows(r);
  if (!windows.length) return undefined;
  const configDir = text(r.configDir);
  return { readAt: Math.min(now, toEpochMs(r.fetchedAt) ?? Math.round(mtime)), windows, ...(configDir ? { configDir } : {}) };
}

const CODEX_KIND: Record<number, QuotaWindowKind> = { 300: 'session', 10080: 'week', 43200: 'month' };

/** `rate_limits` de uma linha `token_count` do Codex. Só a cota padrão (`limit_id` "codex" ou ausente). */
export function readingFromCodexLimits(raw: unknown, readAt: number): Reading | undefined {
  const rl = rec(raw);
  if (!rl) return undefined;
  const limit = text(rl.limit_id);
  if (limit && limit !== 'codex') return undefined;
  const windows: QuotaWindow[] = [];
  for (const value of [rl.primary, rl.secondary]) {
    const w = rec(value);
    const minutes = num(w?.window_minutes), used = num(w?.used_percent);
    const kind = minutes !== undefined ? CODEX_KIND[minutes] : undefined;
    if (!w || !kind || used === undefined || windows.some((x) => x.kind === kind)) continue;
    const resetsAt = toEpochMs(w.resets_at);
    windows.push({ kind, usedPercent: percent(used), ...(resetsAt !== undefined ? { resetsAt } : {}) });
  }
  const exhausted = (rl.primary === null || rl.primary === undefined) && !!text(rl.rate_limit_reached_type);
  if (!windows.length && !exhausted) return undefined;
  // O Codex grava o plano em minúsculas ("plus"): só a primeira letra sobe.
  const plan = text(rl.plan_type);
  return { readAt, windows, ...(plan ? { plan: (plan.charAt(0).toUpperCase() + plan.slice(1)).slice(0, PLAN_MAX) } : {}), ...(exhausted ? { exhausted: true } : {}) };
}

/** A última linha com `rate_limits` de um pedaço de arquivo de sessão do Codex. */
export function lastCodexReading(chunk: string, fallbackAt: number): Reading | undefined {
  let end = chunk.length;
  for (;;) {
    const at = chunk.lastIndexOf('"rate_limits"', end);
    if (at < 0) return undefined;
    const from = chunk.lastIndexOf('\n', at) + 1;
    const nl = chunk.indexOf('\n', at);
    try {
      const line = rec(JSON.parse(chunk.slice(from, nl < 0 ? chunk.length : nl)));
      const payload = rec(line?.payload);
      const limits = payload?.rate_limits ?? rec(payload?.info)?.rate_limits ?? line?.rate_limits;
      const found = readingFromCodexLimits(limits, toEpochMs(line?.timestamp) ?? fallbackAt);
      if (found) return found;
    } catch {
      // Linha cortada pelo começo do pedaço lido, ou que não é JSON: tenta a anterior.
    }
    if (from <= 0) return undefined;
    end = from - 1;
  }
}

/**
 * Junta leituras da mesma conta: cada janela vem da leitura mais nova que a tem.
 * Janela cujo reinício já passou sai (o número antigo não vale mais e o novo é desconhecido).
 */
export function settle(base: Pick<QuotaAccount, 'id' | 'provider' | 'label' | 'demo'>, readings: Reading[], now: number): QuotaAccount | undefined {
  if (!readings.length) return undefined;
  const newestFirst = [...readings].sort((a, b) => b.readAt - a.readAt);
  const newest = newestFirst[0] as Reading;
  const windows: QuotaWindow[] = [];
  const seen = new Set<QuotaWindowKind>();
  let readAt = newest.readAt;
  let highestUsage = -1;
  for (const reading of newestFirst) {
    for (const w of reading.windows) {
      // A renovação mais recente também invalida leituras antigas sem data de reinício.
      if (seen.has(w.kind)) continue;
      seen.add(w.kind);
      if (w.resetsAt !== undefined && w.resetsAt <= now) continue;
      windows.push(w);
      // A idade do painel acompanha o limite geral que ele mostra, mesmo entre fontes.
      if ((w.kind === 'session' || w.kind === 'week' || w.kind === 'month' || w.kind === 'billing') &&
          (w.usedPercent > highestUsage || (w.usedPercent === highestUsage && w.kind === 'session'))) {
        highestUsage = w.usedPercent;
        readAt = reading.readAt;
      }
    }
  }
  const order: QuotaWindowKind[] = ['session', 'week', 'month', 'billing', 'week_opus', 'week_sonnet', 'week_fable'];
  windows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const plan = newestFirst.find((r) => r.plan)?.plan;
  const exhausted = newest.exhausted === true || highestUsage >= 100;
  const state: QuotaAccount['state'] = !windows.length && !exhausted ? 'unknown' : now - readAt > QUOTA_STALE_MS ? 'stale' : 'ok';
  return { ...base, ...(plan ? { plan } : {}), windows, state, ...(exhausted ? { exhausted: true } : {}), readAt };
}

const accountId = (provider: string, key: string): string => `q_${provider.replace(/[^a-z0-9]/g, '')}_${hash32(key).toString(36)}`;

/** Contas de demonstração: números que mudam devagar, sempre marcadas. */
export function demoQuotas(now: number): QuotaAccount[] {
  const hour = 3_600_000;
  const wave = (period: number, low: number, high: number): number => percent(low + ((now % period) / period) * (high - low));
  const nextHour = (Math.floor(now / hour) + 1) * hour;
  return [
    {
      id: 'q_demo_claude', provider: 'claude-code', label: 'Claude (demo)', plan: 'Plano de exemplo', state: 'ok', readAt: now - 60_000, demo: true,
      windows: [{ kind: 'session', usedPercent: wave(5 * hour, 8, 74), resetsAt: nextHour + 2 * hour }, { kind: 'week', usedPercent: 41, resetsAt: nextHour + 70 * hour }],
    },
    {
      id: 'q_demo_codex', provider: 'codex', label: 'Codex (demo)', plan: 'Plano de exemplo', state: 'ok', readAt: now - 4 * 60_000, demo: true,
      windows: [{ kind: 'session', usedPercent: wave(5 * hour, 55, 96), resetsAt: nextHour }, { kind: 'week', usedPercent: 78, resetsAt: nextHour + 30 * hour }],
    },
  ];
}

export function createQuotas(sources: QuotaSources): Quotas {
  const finders = new Map<string, ReturnType<typeof sessionFinder>>();
  const fileCache = new Map<string, { stamp: string; value: unknown }>();
  let readAt = -Infinity;
  let real: QuotaAccount[] = [];

  /** Relê só quando o arquivo muda. `load` nunca recebe arquivo maior que o limite. */
  function cached<T>(file: string, maxBytes: number, load: (file: string, size: number, mtime: number) => T): T | undefined {
    let stamp: string, size: number, mtime: number;
    try {
      const stat = statSync(file);
      if (!stat.isFile() || stat.size > maxBytes) return undefined;
      size = stat.size;
      mtime = stat.mtimeMs;
      stamp = `${size}:${mtime}`;
    } catch {
      fileCache.delete(file);
      return undefined;
    }
    const hit = fileCache.get(file);
    if (hit && hit.stamp === stamp) return hit.value as T;
    let value: T | undefined;
    try {
      value = load(file, size, mtime);
    } catch {
      value = undefined;
    }
    fileCache.set(file, { stamp, value });
    return value;
  }

  function links(provider: string, roots: string[]) {
    const profiles = sources.profiles?.filter(p => p.provider === provider && roots.includes(p.root)).map(p => p.account);
    return profiles?.length ? { profiles } : {};
  }

  function claudeAccounts(now: number, dirs: string[]): QuotaAccount[] {
    const mainDir = sources.claudeConfigDir ? resolve(sources.claudeConfigDir) : undefined;
    const main: Reading[] = [];
    const others = new Map<string, Reading[]>();
    const groups = new Map<string, string>();
    const identities = new Map<string, string>();
    if (sources.claudeJson) {
      const reading = cached(sources.claudeJson, CLAUDE_JSON_MAX, (file) => readingFromClaudeJson(JSON.parse(readFileSync(file, 'utf8')), now));
      if (reading) {
        main.push(reading);
        if (reading.key) identities.set(reading.key, mainDir ?? 'principal');
      }
    }
    for (const dir of dirs) {
      const file = sources.profiles?.find(p => p.provider === 'claude-code' && p.root === dir)?.claudeJson ?? join(dir, '.claude.json');
      const reading = cached(file, CLAUDE_JSON_MAX, file => readingFromClaudeJson(JSON.parse(readFileSync(file, 'utf8')), now));
      const linked = reading?.key ? identities.get(reading.key) : undefined;
      if (reading && linked) {
        groups.set(dir, linked);
        (others.get(linked) ?? main).push(reading);
        continue;
      }
      const batch = reading ? [reading] : [];
      if (reading?.key) identities.set(reading.key, dir);
      others.set(dir, batch);
    }
    for (const [root, reading] of sources.liveUsage ?? []) {
      const key = groups.get(root) ?? root;
      if (key === mainDir) main.push(reading);
      else others.set(key, [...(others.get(key) ?? []), reading]);
    }
    if (sources.liveDir) {
      let names: string[] = [];
      try {
        names = readdirSync(sources.liveDir).filter((n) => n.endsWith('.json')).sort();
      } catch {
        // Sem pasta de coleta do Claude Code. O cache ainda pode fornecer uma leitura.
      }
      for (const name of names.slice(0, 16)) {
        const reading = cached(join(sources.liveDir, name), LIVE_FILE_MAX, (file, _size, mtime) => readingFromLiveFile(JSON.parse(readFileSync(file, 'utf8')), now, mtime));
        if (!reading) continue;
        const path = reading.configDir ? resolve(reading.configDir) : name;
        const dir = groups.get(path) ?? path;
        if (mainDir !== undefined && dir === mainDir) main.push(reading);
        else others.set(dir, [...(others.get(dir) ?? []), reading]);
      }
    }
    const out: QuotaAccount[] = [];
    const add = (key: string, readings: Reading[]): void => {
      const botIndex = sources.profiles ? sources.profiles.filter(p => p.provider === 'claude-code' && p.bot).findIndex(p => p.root === key) : dirs.indexOf(key);
      const label = botIndex >= 0 ? 'Claude · OpenBot ' + (botIndex + 1) : out.length ? `Claude ${out.length + 1}` : 'Claude';
      if (!readings.length && (botIndex >= 0 || sources.profiles?.some(p => p.provider === 'claude-code' && p.root === key && existsSync(p.dir)))) readings = [{ windows: [], readAt: 0 }];
      const account = settle({ id: accountId('claude-code', key), provider: 'claude-code', label }, readings, now);
      if (account) out.push({ ...account, ...links('claude-code', [key, ...[...groups].filter(([, target]) => target === key).map(([root]) => root)]) });
    };
    add(mainDir ?? 'principal', main);
    for (const [dir, readings] of others) add(dir, readings);
    return out;
  }

  function codexAccount(now: number, dir: string, label = 'Codex'): QuotaAccount | undefined {
    const codexFinder = finders.get(dir) ?? sessionFinder(dir, 3);
    finders.set(dir, codexFinder);
    const base = { ...links('codex', sources.profiles?.filter(p => p.provider === 'codex' && p.dir === dir).map(p => p.root) ?? []), id: accountId('codex', label === 'Codex' ? 'principal' : dir), provider: 'codex', label };
    // O arquivo mexido por último com números é a leitura mais nova.
    for (const { file } of codexFinder.recent(now, now - CODEX_LOOK_BACK_MS, CODEX_FILES)) {
      const reading = cached(file, Number.MAX_SAFE_INTEGER, (path, size, mtime) => {
        const start = Math.max(0, size - CODEX_TAIL_BYTES);
        const buf = Buffer.allocUnsafe(size - start);
        const fd = openSync(path, 'r');
        let got = 0;
        try {
          while (got < buf.length) {
            const n = readSync(fd, buf, got, buf.length - got, start + got);
            if (n <= 0) break;
            got += n;
          }
        } finally {
          closeSync(fd);
        }
        return lastCodexReading(buf.toString('utf8', 0, got), Math.round(mtime));
      });
      if (reading) return settle(base, [{ ...reading, readAt: Math.min(now, reading.readAt) }], now);
    }
    return label === 'Codex' && (!sources.profiles || !existsSync(dir)) ? undefined : { ...base, windows: [], state: 'unknown', readAt: 0 };
  }

  return {
    read(now) {
      if (now - readAt >= READ_EVERY_MS || now < readAt) {
        readAt = now;
        const bots = sources.profiles?.filter(p => !p.primary).map(p => ({ provider: p.provider === 'codex' ? 'codex' : 'claude', dir: p.root }))
          ?? (sources.openbotDir ? registered(sources.openbotDir) : []);
        const dirs = (provider: string) => bots.filter(b => b.provider === provider).map(b => b.dir);
        const codex = sources.codexDir ? codexAccount(now, sources.codexDir) : undefined;
        const extra = dirs('codex').map((dir, i) => {
          const profile = sources.profiles?.find(p => p.provider === 'codex' && p.root === dir);
          return codexAccount(now, profile?.dir ?? join(dir, 'sessions'), profile && !profile.bot ? 'Codex ' + (i + 2) : 'Codex · OpenBot ' + (i + 1));
        });
        const local = sources.reportsDir ? reports(sources.reportsDir, now) : [];
        const code = sources.opencodeDb ? openCode(sources.opencodeDb) : undefined;
        const plan = local.find(a => a.provider === 'opencode');
        if (code && plan?.provider && code.activity) plan.activity = code.activity;
        real = [
          ...claudeAccounts(now, dirs('claude')), ...(codex ? [codex] : []),
          ...(code && !plan ? [code] : []), ...local,
          ...extra.filter((c): c is QuotaAccount => !!c),
          ...(sources.ompDb ? ompAccounts(sources.ompDb, now) : []),
        ];
      }
      const accounts = [...(sources.antigravity?.(now) ?? []), ...(sources.go?.(now) ?? []), ...real];
      const demo = sources.demo === 'always' || (sources.demo === 'auto' && !accounts.length);
      return { accounts: [...accounts, ...(demo ? demoQuotas(now) : [])], now };
    },
  };
}
