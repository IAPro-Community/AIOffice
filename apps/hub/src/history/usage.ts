/** Totais da sessão em memória. Nunca usamos o conteúdo da conversa como métrica. */
export interface Usage {
  tokensIn: number;
  tokensOut: number;
  costUSD?: number;
  lastId?: string;
}
export const amount = (n: unknown): number => typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;

export function accumulate(s: { usage?: Usage }, id: string, input: number, output: number, cost?: number) {
  const totals = s.usage ??= { tokensIn: 0, tokensOut: 0 };
  if (id && totals.lastId === id) return;
  totals.lastId = id;
  totals.tokensIn += input;
  totals.tokensOut += output;
  if (cost !== undefined) totals.costUSD = (totals.costUSD ?? 0) + amount(cost);
}
