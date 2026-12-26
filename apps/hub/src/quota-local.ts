import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { QUOTA_WINDOW_KINDS, type QuotaAccount, type QuotaWindow, type QuotaWindowKind } from '@aioffice3/protocol';
import { hash32 } from './agents/types.ts';

const OLD = 30 * 60_000;
const number = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
function database<T>(file: string, query: (db: DatabaseSync) => T): T | undefined {
  try {
    if (!statSync(file).isFile()) return;
    const db = new DatabaseSync(file, { readOnly: true, allowExtension: false });
    try {
      db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY');
      return query(db);
    } finally { db.close(); }
  } catch { return; } // Uma ferramenta fechada, ocupada ou de outra versão não derruba as outras.
}

/** OpenCode pode ter as duas gerações do banco, com várias sessões repetidas. */
export function openCode(file: string): QuotaAccount | undefined {
  return database(file, db => {
    const selects = ['session_v2', 'session'].filter(t =>
      db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(t)
    ).map(t => 'SELECT id, time_updated, tokens_input, tokens_output FROM ' + t);
    if (!selects.length) return;
    const row = db.prepare(`WITH all_sessions AS (${selects.join(' UNION ALL ')}),
      ranked AS (SELECT *, row_number() OVER (PARTITION BY id ORDER BY time_updated DESC) AS rn FROM all_sessions)
      SELECT count(*) AS sessions, max(time_updated) AS lastAt,
        sum(tokens_input) AS input, sum(tokens_output) AS output FROM ranked WHERE rn=1`).get();
    const { sessions, lastAt, input, output } = row ?? {};
    if (!number(sessions) || !sessions || !number(lastAt) || !number(input) || !number(output) || input < 0 || output < 0) return;
    return { id: 'q_opencode', label: 'OpenCode', provider: 'opencode', readAt: 0, state: 'unknown', windows: [],
      activity: { sessions, lastAt, input, output } };
  });
}

const names = new Map(Object.entries({
  'openai-codex': 'Codex', anthropic: 'Claude', 'google-antigravity': 'Antigravity',
  opencode: 'OpenCode', 'github-copilot': 'Copilot', 'google-gemini-cli': 'Gemini', openrouter: 'OpenRouter',
}));
const periods = new Map<string, QuotaWindowKind>([
  ['5 hours', 'session'], ['5 hour', 'session'], ['7 day', 'week'], ['7 days', 'week'], ['weekly', 'week'], ['30 days', 'month'],
]);
const scopes = new Map<string, QuotaWindowKind>([['Claude 7 Day (Fable)', 'week_fable'], ['Claude 7 Day (Opus)', 'week_opus'], ['Claude 7 Day (Sonnet)', 'week_sonnet']]);

/** Identifica a origem sem presumir que contas de ferramentas distintas sejam a mesma. */
export function ompAccounts(file: string, now: number): QuotaAccount[] {
  return database(file, db => {
    const rows = db.prepare(`WITH readings AS (
      SELECT provider, account_key, label, window_label, used_fraction, recorded_at, resets_at,
        row_number() OVER (PARTITION BY provider, account_key, label, window_label ORDER BY recorded_at DESC, id DESC) AS rn
      FROM usage_history WHERE recorded_at BETWEEN ? AND ?)
      SELECT * FROM readings WHERE rn=1 ORDER BY provider, account_key, recorded_at DESC LIMIT 256`).all(now - 31 * 86400000, now);
    const byId = new Map<string, QuotaAccount>();
    for (const row of rows) {
      const { provider, account_key: key, label, window_label: period, used_fraction: used, recorded_at: at, resets_at: reset } = row;
      if (typeof provider !== 'string' || typeof key !== 'string' || !key || typeof label !== 'string' || typeof period !== 'string') continue;
      if (!number(at) || !number(reset) || reset <= now || !number(used) || used < 0 || used > 1) continue;
      const kind = scopes.get(label) ?? periods.get(period.toLowerCase());
      if (!kind) continue;
      if (provider === 'anthropic' && !scopes.has(label) && !['Claude 5 Hour', 'Claude 7 Day'].includes(label)) continue;
      const scope = provider === 'google-antigravity' ? new Map([['Gemini', 'Gemini'], ['Gemini (Argon)', 'Argon'], ['Claude & GPT (shared)', 'Claude + GPT']]).get(label) : '';
      if (scope === undefined) continue;
      const id = 'q_omp_' + hash32(JSON.stringify([provider, key, scope])).toString(36);
      let account = byId.get(id);
      if (!account) {
        const name = 'OMP · ' + (names.get(provider) ?? 'Outro') + (scope ? ' · ' + scope : '');
        const index = [...byId.values()].filter(a => a.label === name || a.label.startsWith(name + ' #')).length;
        account = { id, label: name + (index ? ' #' + (index + 1) : ''), provider: 'omp', windows: [], readAt: at, state: 'ok' };
        byId.set(id, account);
      }
      if (account.windows.some(w => w.kind === kind)) continue;
      account.windows.push({ kind, usedPercent: used === 1 ? 100 : Math.min(99.9, Math.round(used * 1000) / 10), resetsAt: reset });
      account.readAt = Math.min(at, account.readAt);
      if (now - account.readAt > OLD) account.state = 'stale';
    }
    return [...byId.values()];
  }) ?? [];
}

// Entrada opcional para provedores que só expõem o limite em relatórios externos.
// Não aceita texto livre da conta nem caminhos de arquivos no JSON.
const brands = new Map(Object.entries({
  opencode: 'OpenCode', gemini: 'Gemini', cursor: 'Cursor', copilot: 'Copilot', hermes: 'Hermes', muse: 'Muse',
  openrouter: 'OpenRouter', pi: 'Pi', cline: 'Cline', kimi: 'Kimi', deepseek: 'DeepSeek', grok: 'Grok',
  mistral: 'Mistral', devin: 'Devin', inception: 'Inception', openbot: 'OpenBot', acp: 'ACP',
}));
export function reports(dir: string, now: number): QuotaAccount[] {
  const out: QuotaAccount[] = [];
  let files;
  try { files = readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  for (const entry of files.filter(f => f.isFile() && f.name.endsWith('.json')).sort((a,b) => a.name.localeCompare(b.name)).slice(0, 48)) {
    try {
      const path = join(dir, entry.name);
      if (statSync(path).size > 65536) continue;
      const raw = JSON.parse(readFileSync(path, 'utf8'));
      const name = brands.get(raw.provider);
      if (!name || !number(raw.readAt) || raw.readAt <= 0 || raw.readAt > now || !Array.isArray(raw.windows)) continue;
      const windows: QuotaWindow[] = [];
      for (const w of raw.windows) {
        if (!QUOTA_WINDOW_KINDS.includes(w?.kind) || !number(w.usedPercent) || w.usedPercent < 0 || w.usedPercent > 100 ||
            !number(w.resetsAt) || w.resetsAt <= now || windows.some(x => x.kind === w.kind)) continue;
        windows.push({ kind: w.kind, usedPercent: w.usedPercent, resetsAt: w.resetsAt });
      }
      if (!windows.length) continue;
      const n = out.filter(a => a.provider === raw.provider).length;
      out.push({ id: 'q_file_' + hash32(entry.name).toString(36), label: n ? name + ' ' + (n + 1) : name,
        provider: raw.provider, windows, readAt: raw.readAt, state: now - raw.readAt > OLD ? 'stale' : 'ok', plan: 'Relatório local' });
    } catch { /* Um arquivo em atualização não interfere nos outros. */ }
  }
  return out;
}
