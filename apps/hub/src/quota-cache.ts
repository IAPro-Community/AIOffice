import type { QuotaAccount } from '@aioffice3/protocol';

const GAP = 5 * 60_000;
const MAX_AGE = 30 * 60_000;

// A primeira leitura inicia uma consulta em segundo plano, compartilhada por todas as telas.
export function cachedQuotaSource(
  run: () => Promise<string>,
  parse: (raw: string, now: number) => QuotaAccount[],
  empty: Pick<QuotaAccount, 'id' | 'provider' | 'label'>,
  clock: () => number,
) {
  let last: QuotaAccount[] = [];
  let next = 0, busy = false, failed = false;
  return (now: number): QuotaAccount[] => {
    if (!busy && now >= next) {
      busy = true;
      next = now + GAP;
      void run().then(raw => {
        const parsed = parse(raw, clock());
        if (!parsed.length) throw new Error('Sem leitura');
        last = parsed;
        failed = false;
      }).catch(() => { failed = true; }).finally(() => { busy = false; });
    }
    if (!last.length) return [{ ...empty, state: 'unknown', windows: [], readAt: 0 }];
    return last.map(a => {
      const old = now - a.readAt > MAX_AGE;
      const windows = a.windows.filter(w => w.resetsAt ? w.resetsAt > now : !old);
      return { ...a, windows, state: !windows.length ? 'unknown' : failed || old ? 'stale' : 'ok' };
    });
  };
}
