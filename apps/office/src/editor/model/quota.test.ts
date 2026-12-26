import type { QuotaAccount } from '@aioffice3/protocol';
import { describe, expect, it } from 'vitest';
import { SHOP } from './catalog.ts';
import { STARTERS, STYLES } from './presets.ts';
import { quotaMood, quotaViews, span } from './quota.ts';
import { canHang } from './scene.ts';

const NOW = 1_800_000_000_000, MIN = 60_000, HOUR = 60 * MIN;
const acc = (o: Partial<QuotaAccount> = {}): QuotaAccount => ({ id: 'a', provider: 'claude-code', label: 'Claude', state: 'ok', readAt: NOW - MIN, windows: [{ kind: 'session', usedPercent: 20, resetsAt: NOW + 134 * MIN }, { kind: 'week', usedPercent: 57, resetsAt: NOW + 84 * HOUR }], ...o });
const one = (o: Partial<QuotaAccount> = {}, now = NOW) => quotaViews([acc(o)], now)[0];

describe('cotas na parede', () => {
  it('o tubo mostra o que resta do limite que aperta primeiro', () => {
    const v = one();
    expect(v.main).toEqual({ kind: 'week', left: 43, state: 'ok', back: 'renova em 3 d 12 h' });
    expect(v.rest).toEqual([{ kind: 'session', left: 80, state: 'ok', back: 'renova em 2 h 14' }]);
    expect(v.old).toBe('');
  });
  it('limite de um modelo só não esvazia o tubo da conta', () => {
    const v = one({ windows: [{ kind: 'week', usedPercent: 40 }, { kind: 'week_opus', usedPercent: 100 }] });
    expect(v.main).toMatchObject({ kind: 'week', left: 60, state: 'ok', back: '' }); expect(v.rest[0].state).toBe('out');
  });
  it('sem leitura geral, mostra o modelo separado e mantém o tubo neutro', () => {
    const v = one({ windows: [{ kind: 'week_sonnet', usedPercent: 100 }] });
    expect(v.main.state).toBe('none');
    expect(v.rest).toMatchObject([{ kind: 'week_sonnet', state: 'out' }]);
    expect(quotaMood([v])).toBe('none');
  });
  it('faixas: pouco, quase no fim, acabou', () => {
    for (const [used, left, state] of [[74, 26, 'ok'], [75, 25, 'low'], [90, 10, 'critical'], [99.6, 1, 'critical'], [100, 0, 'out']] as const) expect(one({ windows: [{ kind: 'week', usedPercent: used, resetsAt: NOW + HOUR }] }).main).toMatchObject({ left, state });
    expect(one({ windows: [{ kind: 'week', usedPercent: 100, resetsAt: NOW + HOUR }] }).main.back).toBe('volta em 1 h');
  });
  it('janela que já virou some; sem nenhuma, não inventa número', () => {
    expect(one({}, NOW + 3 * HOUR)).toMatchObject({ main: { kind: 'week' }, rest: [] });
    const v = one({}, NOW + 90 * HOUR);
    expect(v.main).toEqual({ kind: null, left: null, state: 'none', back: '' });
    expect(one({ windows: [], state: 'unknown' }).main.left).toBeNull();
  });
  it('conta esgotada mostra acabou, até a janela virar', () => {
    const w = [{ kind: 'week' as const, usedPercent: 100, resetsAt: NOW + HOUR }];
    expect(one({ exhausted: true, windows: w }).main.state).toBe('out');
    expect(one({ exhausted: true, windows: [] }).main).toMatchObject({ left: 0, state: 'out' });
    expect(one({ exhausted: true, windows: w }, NOW + 2 * HOUR).main.state).toBe('none');
  });
  it('leitura velha avisa há quanto tempo', () => {
    expect(one({ readAt: NOW - 29 * MIN }).old).toBe('');
    expect(one({ readAt: NOW - 45 * MIN }).old).toBe('lido há 45 min');
    expect(one({ readAt: NOW - 50 * HOUR, state: 'stale' }).old).toBe('lido há 2 dias');
  });
  it('tempo que falta', () => { expect([5_000, 59 * MIN, HOUR, 125 * MIN, 24 * HOUR, 49 * HOUR].map(span)).toEqual(['1 min', '59 min', '1 h', '2 h 05', '1 dia', '2 d 1 h']); });
  it('cada conta tem a sua cor, e a luz segue a pior', () => {
    const v = quotaViews([acc(), acc({ id: 'b' }), acc({ id: 'c', provider: 'codex', windows: [{ kind: 'week', usedPercent: 95 }] })], NOW);
    expect(new Set(v.map((k) => k.color)).size).toBe(3);
    expect(quotaMood(v)).toBe('critical'); expect(quotaMood([])).toBe('none');
  });
  it('as duas peças estão na loja, e os modelos com cara de empresa já trazem uma', () => {
    for (const id of ['quota_wall', 'quota_board']) expect(SHOP.some((d) => d.id === id), id).toBe(true);
    for (const id of ['terreo', 'projetos', 'salas', 'andar']) { const d = STARTERS.find((s) => s.id === id)!.build(STYLES[0]), it = d.wallItems.find((i) => i.catalogId === 'quota_wall'); expect(it, id).toBeDefined(); expect(canHang(d, it!), id).toBe(true); }
  });
});

it('o quadro distingue consumo local, cota mensal e limite de um modelo', () => {
  expect(one({ windows: [], readAt: 0, state: 'unknown', activity: { sessions: 1, input: 25, output: 2, lastAt: NOW } })).toMatchObject({ usageOnly: true, old: '', main: { state: 'none', left: null } });
  expect(one({ windows: [{ kind: 'week_fable', usedPercent: 100 }, { kind: 'month', usedPercent: 23 }] }).main).toMatchObject({ kind: 'month', left: 77 });
});

it('mostra a cota mensal do Go quando é o menor saldo', () => {
  expect(one({ windows: [{ kind: 'week', usedPercent: 20 }, { kind: 'billing', usedPercent: 91 }] }).main)
    .toMatchObject({ kind: 'billing', state: 'critical', left: 9 });
});
