/**
 * Carteiras dos agentes, com moedas de mentira. Quem chega entra com um saldo, ganha a cada pedido
 * terminado e ganha ou perde no jokenpô. Fica no navegador; sem ele (aba anônima), só na memória.
 *
 * Cada mudança relê o que está gravado antes de escrever: duas janelas abertas não apagam uma à outra
 * nem pagam o mesmo pedido duas vezes.
 */
import type { AgentStatus } from '@aioffice3/protocol';

export const START_COINS = 100;
/** Pedido terminado. */
export const TURN_REWARD = 5;
export const WALLETS_KEY = 'aioffice3.wallets.v1';
const LEDGER_MAX = 12, PAID_MAX = 40, WALLET_MAX = 400, FORGET_MS = 3 * 24 * 3_600_000, SEEN_MS = 10 * 60_000;

export interface LedgerEntry { at: number; delta: number; text: string }
export interface Wallet {
  name: string; coins: number;
  /** Tudo que ganhou trabalhando, com o saldo da chegada. */
  earned: number;
  wins: number; losses: number;
  /** Contra cada adversário: vitórias e derrotas. */
  vs: Record<string, [number, number]>;
  /** Pedidos já pagos (o instante em que cada um terminou). */
  paid: number[];
  /** O mais recente primeiro. */
  ledger: LedgerEntry[];
  seenAt: number;
}
export interface Store { getItem(key: string): string | null; setItem(key: string, value: string): void }
export interface WalletAgent { id: string; name: string; status: AgentStatus; statusSince: number }

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function readWallets(text: string | null): Map<string, Wallet> {
  const out = new Map<string, Wallet>();
  let raw: unknown;
  try { raw = JSON.parse(text ?? 'null'); } catch { return out; }
  if (!obj(raw) || raw.v !== 1 || !obj(raw.wallets)) return out;
  for (const [id, w] of Object.entries(raw.wallets).slice(0, WALLET_MAX)) {
    if (!obj(w) || typeof w.coins !== 'number' || !Number.isFinite(w.coins)) continue;
    const vs: Wallet['vs'] = {};
    if (obj(w.vs)) for (const [k, v] of Object.entries(w.vs)) if (Array.isArray(v)) vs[k] = [num(v[0]), num(v[1])];
    out.set(id, {
      name: typeof w.name === 'string' ? w.name : id, coins: Math.max(0, Math.floor(w.coins)), earned: num(w.earned), wins: num(w.wins), losses: num(w.losses), vs,
      paid: Array.isArray(w.paid) ? w.paid.filter((p): p is number => typeof p === 'number') : [],
      ledger: Array.isArray(w.ledger) ? w.ledger.filter((e): e is LedgerEntry => obj(e) && typeof e.text === 'string' && typeof e.at === 'number' && typeof e.delta === 'number').slice(0, LEDGER_MAX) : [],
      seenAt: num(w.seenAt),
    });
  }
  return out;
}

export class Wallets {
  private map: Map<string, Wallet>;
  /** Último estado visto de cada agente nesta janela: só paga o que ela viu terminar. */
  private readonly was = new Map<string, AgentStatus>();

  constructor(private readonly store: Store | null) { this.map = this.load(new Map()); }

  get(id: string): Wallet | undefined { return this.map.get(id); }
  coins(id: string): number { return this.map.get(id)?.coins ?? 0; }

  /** Lista nova de agentes: abre a carteira de quem chegou e paga quem acabou um pedido. Devolve quem ganhou. */
  sync(agents: readonly WalletAgent[], now: number): { id: string; paid: number }[] {
    const due: WalletAgent[] = [], fresh: WalletAgent[] = [], keep: WalletAgent[] = [];
    for (const a of agents) {
      if (a.status === 'offline') continue;
      const w = this.map.get(a.id), before = this.was.get(a.id);
      this.was.set(a.id, a.status);
      if (!w) fresh.push(a);
      else if (w.name !== a.name || now - w.seenAt > SEEN_MS) keep.push(a);
      if ((before === 'working' || before === 'shell') && (a.status === 'idle' || a.status === 'done')) due.push(a);
    }
    if (!due.length && !fresh.length && !keep.length) return [];
    const paid: { id: string; paid: number }[] = [];
    this.edit((map) => {
      for (const a of fresh) if (!map.has(a.id)) map.set(a.id, { name: a.name, coins: START_COINS, earned: START_COINS, wins: 0, losses: 0, vs: {}, paid: [], ledger: [{ at: now, delta: START_COINS, text: 'Chegou ao escritório' }], seenAt: now });
      for (const a of keep) { const w = map.get(a.id); if (w) { w.name = a.name; w.seenAt = now; } }
      for (const a of due) {
        const w = map.get(a.id);
        if (!w || w.paid.includes(a.statusSince)) continue;
        w.paid = [...w.paid, a.statusSince].slice(-PAID_MAX);
        w.coins += TURN_REWARD; w.earned += TURN_REWARD;
        note(w, { at: now, delta: TURN_REWARD, text: 'Terminou um pedido' });
        paid.push({ id: a.id, paid: TURN_REWARD });
      }
      for (const [id, w] of map) if (now - w.seenAt > FORGET_MS && !this.was.has(id)) map.delete(id);
      if (map.size > WALLET_MAX) for (const [id] of [...map].sort((a, b) => a[1].seenAt - b[1].seenAt).slice(0, map.size - WALLET_MAX)) map.delete(id);
    });
    return paid;
  }

  /** Fim de uma partida: anota o placar e passa as moedas. Ninguém fica devendo. Devolve quanto mudou de mãos. */
  match(winner: string, loser: string, bet: number, now: number, what = 'no jokenpô'): number {
    let v = 0;
    if (winner === loser) return v;
    this.edit((map) => {
      const w = map.get(winner), l = map.get(loser);
      if (!w || !l) return;
      w.wins++; l.losses++;
      (w.vs[loser] ??= [0, 0])[0]++; (l.vs[winner] ??= [0, 0])[1]++;
      v = Math.max(0, Math.min(Math.floor(bet), l.coins));
      if (v) { l.coins -= v; w.coins += v; }
      note(w, { at: now, delta: v, text: `Ganhou de ${l.name} ${what}` });
      note(l, { at: now, delta: v ? -v : 0, text: `Perdeu para ${w.name} ${what}` });
    });
    return v;
  }

  private load(fallback: Map<string, Wallet>): Map<string, Wallet> {
    if (!this.store) return fallback;
    try { return readWallets(this.store.getItem(WALLETS_KEY)); } catch { return fallback; }
  }
  private edit(work: (map: Map<string, Wallet>) => void): void {
    this.map = this.load(this.map);
    work(this.map);
    try { this.store?.setItem(WALLETS_KEY, JSON.stringify({ v: 1, wallets: Object.fromEntries(this.map) })); } catch { /* Sem espaço: segue só na memória. */ }
  }
}
function note(w: Wallet, e: LedgerEntry): void { w.ledger = [e, ...w.ledger].slice(0, LEDGER_MAX); }

export function browserStore(): Store | null {
  try { localStorage.getItem(WALLETS_KEY); return localStorage; } catch { return null; }
}
