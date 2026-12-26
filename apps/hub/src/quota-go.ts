import { readFile } from 'node:fs/promises';
import type { QuotaAccount, QuotaWindow } from '@aioffice3/protocol';
import { cachedQuotaSource } from './quota-cache.ts';

// https://opencode.ai/docs/console/go/#usage
const go = { id: 'q_go', provider: 'opencode', label: 'OpenCode Go' };
const periods = [['rolling', 'session'], ['weekly', 'week'], ['monthly', 'billing']] as const;

function parseGo(raw: string, now: number): QuotaAccount[] {
  const usage = JSON.parse(raw)?.usage;
  const windows: QuotaWindow[] = [];
  for (const [name, kind] of periods) {
    const w = usage?.[name];
    if (w?.status !== 'ok' && w?.status !== 'rate-limited') continue;
    const resetsAt = typeof w.resetsAt === 'string' ? Date.parse(w.resetsAt) : NaN;
    if (!(resetsAt > now) || !Number.isInteger(w.percent) || w.percent < 0 || w.percent > 100) continue;
    windows.push({ kind, usedPercent: w.percent, resetsAt });
  }
  return windows.length ? [{ ...go, windows, readAt: now, state: 'ok' }] : [];
}

// Sem configuração não há consulta. A chave não passa por variáveis de ambiente nem pela tela.
export function goSource(file: string, request = fetch, clock = Date.now) {
  return cachedQuotaSource(async () => {
    const key = (await readFile(file, 'utf8')).trim();
    if (!key || /\s/.test(key)) throw Error('Chave indisponível');
    const res = await request('https://opencode.ai/inference/go/v1/usage', {
      headers: { Authorization: 'Bearer ' + key },
      redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw Error('Consulta indisponível');
    }
    return res.text();
  }, parseGo, go, clock);
}
