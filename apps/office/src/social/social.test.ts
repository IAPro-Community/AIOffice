import { mulberry32 } from '@aioffice/shared/hash.ts';
import { describe, expect, it } from 'vitest';
import { bondBetween, personaFor, type Persona } from './persona.ts';
import { betFor, MAX_BET, playRps, rpsResult } from './rps.ts';
import { START_COINS, TURN_REWARD, Wallets, type Store, type WalletAgent } from './wallet.ts';

const who = (...traits: Persona['traits']): Persona => ({ traits, sociability: 0.5, skill: 0.5, catchphrase: 'Bora!' });
const store = (): Store & { data: Map<string, string> } => { const data = new Map<string, string>(); return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }; };
const ag = (id: string, status: WalletAgent['status'], statusSince = 1): WalletAgent => ({ id, name: id.toUpperCase(), status, statusSince });

describe('personalidade', () => {
  it('é a mesma para a mesma semente, com 2 ou 3 traços sem repetir', () => {
    for (let s = 0; s < 300; s++) { const p = personaFor(s); expect(personaFor(s)).toEqual(p); expect([2, 3]).toContain(p.traits.length); expect(new Set(p.traits).size).toBe(p.traits.length); }
  });
  it('o vínculo vale para os dois lados, e existe dos dois tipos', () => {
    const seen = new Set<string | null>();
    for (let a = 1; a < 40; a++) for (let b = 1; b < 40; b++) { const v = bondBetween(a, b); expect(bondBetween(b, a)).toBe(v); seen.add(v); }
    expect(seen).toEqual(new Set([null, 'amizade', 'rivalidade']));
    expect(bondBetween(5, 5)).toBeNull();
  });
});

describe('jokenpô', () => {
  it('pedra ganha de tesoura, tesoura de papel, papel de pedra', () => { expect(rpsResult('rock', 'scissors')).toBe(1); expect(rpsResult('paper', 'scissors')).toBe(2); expect(rpsResult('paper', 'rock')).toBe(1); expect(rpsResult('rock', 'rock')).toBe(0); });
  it('ninguém aposta mais do que tem', () => {
    expect(betFor(who('apostas'), who(), 100, 3)).toBe(3);
    expect(betFor(who('apostas', 'competicao'), who(), 9999, 9999)).toBeLessThanOrEqual(MAX_BET);
    expect(betFor(who(), who(), 0, 100)).toBe(0);
    expect(betFor(who(), who('economia'), 100, 100)).toBe(5);
  });
  it('toda partida acaba, com um vencedor no máximo e o gesto certo na mão', () => {
    let wins = 0, ties = 0;
    for (let s = 0; s < 500; s++) {
      const { beats } = playRps(mulberry32(s), who('competicao'), who('apostas'), 10), end = beats.filter((b) => b.won !== undefined);
      expect(end.length).toBeLessThanOrEqual(1);
      if (!end.length) { ties++; continue; }
      wins++;
      const last = beats[beats.indexOf(end[0]) - 1].who;
      expect(rpsResult(last[0].held as 'rock', last[1].held as 'rock')).toBe(end[0].won === 0 ? 1 : 2);
    }
    expect(wins).toBeGreaterThan(ties);
  });
  it('a revanche não chama outra revanche', () => { for (let s = 0; s < 200; s++) expect(playRps(mulberry32(s), who('competicao'), who('competicao'), 10, true).rematch).toBe(false); });
});

describe('carteira', () => {
  it('abre com saldo e paga uma vez por pedido terminado', () => {
    const w = new Wallets(store());
    expect(w.sync([ag('a', 'working')], 10)).toEqual([]);
    expect(w.coins('a')).toBe(START_COINS);
    expect(w.sync([ag('a', 'idle', 20)], 20)).toEqual([{ id: 'a', paid: TURN_REWARD }]);
    expect(w.sync([ag('a', 'idle', 20)], 30)).toEqual([]);
    expect(w.coins('a')).toBe(START_COINS + TURN_REWARD);
  });
  it('parar para perguntar não paga', () => { const w = new Wallets(store()); w.sync([ag('a', 'working')], 1); expect(w.sync([ag('a', 'waiting_user', 2)], 2)).toEqual([]); });
  it('duas janelas não pagam o mesmo pedido em dobro', () => {
    const s = store(), one = new Wallets(s), two = new Wallets(s);
    for (const w of [one, two]) w.sync([ag('a', 'working')], 1);
    one.sync([ag('a', 'idle', 9)], 9); expect(two.sync([ag('a', 'idle', 9)], 9)).toEqual([]);
    expect(new Wallets(s).coins('a')).toBe(START_COINS + TURN_REWARD);
  });
  it('a partida move moedas sem criar nem deixar dívida', () => {
    const w = new Wallets(store()); w.sync([ag('a', 'idle'), ag('b', 'idle')], 1);
    expect(w.match('a', 'b', 30, 2)).toBe(30);
    expect(w.match('a', 'b', 500, 3)).toBe(70);
    expect(w.match('a', 'b', 10, 4)).toBe(0);
    expect([w.coins('a'), w.coins('b')]).toEqual([200, 0]);
    expect(w.get('a')).toMatchObject({ wins: 3, losses: 0, vs: { b: [3, 0] } });
    expect(w.get('b')?.ledger[1]).toMatchObject({ delta: -70, text: 'Perdeu para A no jokenpô' });
  });
  it('gravação estragada ou sem lugar para gravar não derruba nada', () => {
    const s = store(); s.setItem('aioffice3.wallets.v1', '{quebrado'); const w = new Wallets(s); w.sync([ag('a', 'idle')], 1); expect(w.coins('a')).toBe(START_COINS);
    const none = new Wallets(null); none.sync([ag('a', 'idle')], 1); expect(none.coins('a')).toBe(START_COINS);
  });
});
