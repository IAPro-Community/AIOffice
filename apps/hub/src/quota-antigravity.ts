import { cachedQuotaSource } from './quota-cache.ts';
import { execFile } from 'node:child_process';
import type { QuotaAccount, QuotaWindow } from '@aioffice3/protocol';

// O comando de consulta da CLI retorna grupos independentes. Nenhum texto bruto sai da central.
type Bucket = { window?: string; remaining_fraction?: number; reset_time?: string };
type Group = { name?: string; buckets?: Bucket[] };

export function parseUsage(raw: string, now: number): QuotaAccount[] {
  const res = JSON.parse(raw) as { status?: string; num_turns?: number; command?: { name?: string; data?: { groups?: Group[] } } };
  const groups = res?.command?.data?.groups;
  if (res?.command?.name !== 'usage' || res.status !== 'SUCCESS' || res.num_turns !== 0 || !Array.isArray(groups)) return [];
  const accounts: QuotaAccount[] = [];
  for (const [i, group] of groups.slice(0, 16).entries()) {
    if (!Array.isArray(group?.buckets)) continue;
    const windows: QuotaWindow[] = [];
    for (const b of group.buckets) {
      const kind = b?.window === '5h' ? 'session' : b?.window === 'weekly' ? 'week' : undefined;
      const left = b?.remaining_fraction;
      if (!kind || typeof left !== 'number' || !Number.isFinite(left) || left < 0 || left > 1 || windows.some(w => w.kind === kind)) continue;
      const resetsAt = typeof b.reset_time === 'string' ? Date.parse(b.reset_time) : NaN;
      if (b.reset_time && (!Number.isFinite(resetsAt) || resetsAt <= now)) continue;
      const usedPercent = left === 0 ? 100 : Math.min(99.9, Math.round((1 - left) * 1000) / 10);
      windows.push({ kind, usedPercent, ...(Number.isFinite(resetsAt) ? { resetsAt } : {}) });
    }
    const name = group.name?.toLowerCase();
    const family = name === 'gemini models' ? 'Gemini' : name === 'claude and gpt models' ? 'Claude + GPT' : 'Grupo ' + (i + 1);
    const id = 'q_ag_' + family.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    if (accounts.some(a => a.id === id)) continue;
    accounts.push({ id, provider: 'antigravity', label: 'Antigravity · ' + family, windows, readAt: now, state: windows.length ? 'ok' : 'unknown' });
  }
  return accounts;
}

// Sem shell, sem dados do navegador nos argumentos, sem executar dentro do projeto.
export function usageCommand(binary: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(binary, ['-p', '/usage', '--output-format', 'json', '--print-timeout', '12s'],
      { cwd: '/', timeout: 16_000, maxBuffer: 128 * 1024, encoding: 'utf8' },
      (error, stdout) => error ? reject(new Error('Consulta indisponível')) : resolve(stdout));
  });
}

export function antigravitySource(run: () => Promise<string>, clock = Date.now) {
  return cachedQuotaSource(run, parseUsage, { id: 'q_ag', provider: 'antigravity', label: 'Antigravity' }, clock);
}
