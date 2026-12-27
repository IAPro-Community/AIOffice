import { describe, expect, it } from 'vitest';
import type { AgentSnapshot, QuotaAccount } from '@aioffice3/protocol';
import { ageWords, leftOf, levelOf, matchAgentsToQuotas, quotaAlerts, quotaCards, quotaSummary, quotaTopChips, resetWords, span, wallPages } from './quotas.ts';

const NOW = Date.UTC(2027, 0, 15, 8, 0, 0); // sexta-feira
const MIN = 60_000, HOUR = 60 * MIN;
const account = (over: Partial<QuotaAccount> = {}): QuotaAccount => ({ id: 'q_a', provider: 'claude-code', label: 'Claude', windows: [], state: 'ok', readAt: NOW - MIN, ...over });

describe('quanto resta', () => {
  it('arredonda, mas só mostra 0 quando acabou mesmo', () => {
    expect([leftOf(0), leftOf(41.3), leftOf(99.6), leftOf(100), leftOf(140), leftOf(-5)]).toEqual([100, 59, 1, 0, 0, 100]);
  });
  it('usa os mesmos limites da peça de parede', () => {
    expect([100, 26, 25, 11, 10, 1, 0].map(levelOf)).toEqual(['ok', 'ok', 'low', 'low', 'critical', 'critical', 'out']);
  });
});

describe('palavras', () => {
  it('tempo que falta', () => {
    expect([span(1), span(35 * MIN), span(2 * HOUR), span(2 * HOUR + 14 * MIN), span(24 * HOUR), span(76 * HOUR), span(48 * HOUR)]).toEqual(['1 min', '35 min', '2 h', '2 h 14', '1 dia', '3 d 4 h', '2 dias']);
  });
  it('idade da leitura', () => {
    expect([ageWords(30_000), ageWords(12 * MIN), ageWords(3 * HOUR + 5), ageWords(26 * HOUR), ageWords(50 * HOUR)]).toEqual(['lido agora', 'lido há 12 min', 'lido há 3 h', 'lido há 1 dia', 'lido há 2 dias']);
  });
  it('quando renova: hora no mesmo dia, dia da semana mais adiante', () => {
    expect(resetWords({ resetsAt: NOW + 2 * HOUR + 14 * MIN, level: 'ok' }, NOW, 'UTC')).toBe('renova em 2 h 14 (às 10:14)');
    expect(resetWords({ resetsAt: NOW + 30 * HOUR, level: 'out' }, NOW, 'UTC')).toBe('volta em 1 d 6 h (sábado às 14:00)');
    expect(resetWords({ level: 'ok' }, NOW, 'UTC')).toBe('');
  });
});

describe('cartões das contas', () => {
  it('quando a janela geral vira, o limite do Opus fica só nos detalhes', () => {
    const cards = quotaCards([account({ windows: [
      { kind: 'session', usedPercent: 20, resetsAt: NOW },
      { kind: 'week_opus', usedPercent: 100 },
    ] })], NOW);
    expect(quotaSummary(cards, NOW).level).toBe('none');
    expect(cards[0]?.bars).toMatchObject([{ kind: 'week_opus', level: 'out' }]);
  });
  it('o limite que aperta manda; limite de um modelo só não manda', () => {
    const [card] = quotaCards([account({
      plan: 'Plano',
      windows: [{ kind: 'session', usedPercent: 30, resetsAt: NOW + HOUR }, { kind: 'week', usedPercent: 80, resetsAt: NOW + 50 * HOUR }, { kind: 'week_opus', usedPercent: 97 }],
    })], NOW);
    expect(card?.level).toBe('low');
    expect(card?.tight).toMatchObject({ kind: 'week', left: 20, label: 'Semana' });
    expect(card?.bars.map((b) => [b.kind, b.left, b.level, b.perModel])).toEqual([['session', 70, 'ok', false], ['week', 20, 'low', false], ['week_opus', 3, 'critical', true]]);
    expect(card?.old).toBe(false);
  });
  it('janela que virou depois da leitura some, em vez de mostrar número velho', () => {
    const [card] = quotaCards([account({ windows: [{ kind: 'session', usedPercent: 95, resetsAt: NOW - 1 }, { kind: 'week', usedPercent: 10, resetsAt: NOW + HOUR }] })], NOW);
    expect(card?.bars.map((b) => b.kind)).toEqual(['week']);
    expect(card?.level).toBe('ok');
  });
  it('sem número: nunca vira 0%', () => {
    const [card] = quotaCards([account({ state: 'unknown' })], NOW);
    expect([card?.level, card?.tight, card?.bars]).toEqual(['none', undefined, []]);
  });
  it('acabou: vale enquanto nenhuma janela virou', () => {
    const [blocked] = quotaCards([account({ exhausted: true })], NOW);
    expect(blocked?.level).toBe('out');
    const [full] = quotaCards([account({ exhausted: true, windows: [{ kind: 'session', usedPercent: 100, resetsAt: NOW + HOUR }, { kind: 'week', usedPercent: 40, resetsAt: NOW + 9 * HOUR }] })], NOW);
    expect([full?.level, full?.tight?.left, full?.bars[1]?.left]).toEqual(['out', 0, 60]);
    const [turned] = quotaCards([account({ exhausted: true, windows: [{ kind: 'session', usedPercent: 100, resetsAt: NOW - 1 }, { kind: 'week', usedPercent: 40, resetsAt: NOW + 9 * HOUR }] })], NOW);
    expect([turned?.level, turned?.tight?.kind]).toEqual(['ok', 'week']);
  });
  it('leitura antiga fica marcada', () => {
    expect(quotaCards([account({ state: 'stale', readAt: NOW - 47 * HOUR })], NOW)[0]).toMatchObject({ old: true, age: 47 * HOUR });
    expect(quotaCards([account({ readAt: NOW - 31 * MIN })], NOW)[0]?.old).toBe(true);
  });
});

describe('resumo do botão', () => {
  const tightCodex = account({ id: 'q_b', provider: 'codex', label: 'Codex', windows: [{ kind: 'session', usedPercent: 93, resetsAt: NOW + 35 * MIN }] });
  it('mostra a conta mais apertada', () => {
    const s = quotaSummary(quotaCards([account({ windows: [{ kind: 'week', usedPercent: 50 }] }), tightCodex], NOW), NOW);
    expect([s.level, s.text]).toEqual(['critical', 'resta 7%']);
    expect(s.title).toContain('Codex, sessão de 5 h: resta 7%, renova em 35 min');
  });
  it('conta real vem antes da demonstração', () => {
    const s = quotaSummary(quotaCards([account({ windows: [{ kind: 'week', usedPercent: 50 }] }), { ...tightCodex, demo: true }], NOW), NOW);
    expect([s.level, s.text]).toEqual(['ok', 'resta 50%']);
  });
  it('leitura antiga: o número é o teto do que resta', () => {
    const s = quotaSummary(quotaCards([{ ...tightCodex, state: 'stale', readAt: NOW - 47 * HOUR, windows: [{ kind: 'week', usedPercent: 75, resetsAt: NOW + 20 * HOUR }] }], NOW), NOW);
    expect([s.level, s.text]).toEqual(['low', 'resta até 25%']);
    expect(s.title).toContain('semana: resta até 25%');
    expect(s.title).toContain('(lido há 1 dia)');
  });
  it('sem número e sem conta', () => {
    expect(quotaSummary(quotaCards([account({ state: 'unknown' })], NOW), NOW)).toMatchObject({ level: 'none', text: 'sem leitura' });
    expect(quotaSummary([], NOW).title).toContain('nenhuma leitura neste computador');
    expect(quotaSummary(quotaCards([account({ exhausted: true })], NOW), NOW)).toMatchObject({ level: 'out', text: 'acabou' });
  });
});

describe('avisos', () => {
  const at = (used: number, over: Partial<QuotaAccount> = {}) => quotaCards([account({ windows: [{ kind: 'session', usedPercent: used, resetsAt: NOW + HOUR }], ...over })], NOW);
  it('não avisa na primeira leitura', () => {
    const first = quotaAlerts(null, at(95), NOW);
    expect(first.alerts).toEqual([]);
    expect([...first.seen]).toEqual([['q_a:session', 'critical']]);
  });
  it('avisa só quando piora', () => {
    const start = quotaAlerts(null, at(50), NOW).seen;
    const low = quotaAlerts(start, at(80), NOW);
    expect(low.alerts).toEqual([{ level: 'low', text: 'Claude, sessão de 5 h: resta 20%, renova em 1 h (às ' + new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(NOW + HOUR)) + ').' }]);
    expect(quotaAlerts(low.seen, at(82), NOW).alerts).toEqual([]);
    const critical = quotaAlerts(low.seen, at(92), NOW);
    expect(critical.alerts.map((a) => a.level)).toEqual(['critical']);
    expect(quotaAlerts(critical.seen, at(100), NOW).alerts[0]?.text).toContain('a cota acabou');
    expect(quotaAlerts(critical.seen, at(10), NOW).alerts).toEqual([]);
  });
  it('janela nova que já chega apertada avisa; leitura antiga, demonstração e limite de um modelo não', () => {
    const start = quotaAlerts(null, [], NOW).seen;
    expect(quotaAlerts(start, at(95), NOW).alerts).toHaveLength(1);
    expect(quotaAlerts(start, at(95, { state: 'stale' }), NOW).alerts).toEqual([]);
    expect(quotaAlerts(start, at(95, { demo: true }), NOW).alerts).toEqual([]);
    expect(quotaAlerts(start, quotaCards([account({ windows: [{ kind: 'week_opus', usedPercent: 99 }] })], NOW), NOW).alerts).toEqual([]);
  });
});

it('exibe 30 dias e não transforma consumo de tokens em cota', () => {
  const cards = quotaCards([
    account({ windows: [{ kind: 'month', usedPercent: 22 }, { kind: 'week_fable', usedPercent: 100 }] }),
    account({ id: 'b', provider: 'opencode', state: 'unknown', readAt: 0, activity: { input: 500, output: 10, sessions: 1, lastAt: NOW } }),
  ], NOW);
  expect(cards[0]?.tight).toMatchObject({ label: '30 dias', left: 78 });
  expect(cards[1]).toMatchObject({ level: 'none', old: false, hasReading: false });
  expect(quotaSummary(cards, NOW).text).toBe('resta 78%');
});

it('distribui todas as leituras pela parede, sem esconder as outras IAs atrás de contas repetidas', () => {
  const accounts = ['codex','codex','omp','antigravity','antigravity','opencode','claude-code','omp','omp'].map((provider,i) => account({ id: String(i), provider }));
  const pages = wallPages(accounts);
  expect(pages.map(p => p.length)).toEqual([4,4,1]);
  expect(pages[0]?.map(a => a.provider)).toEqual(['antigravity','opencode','claude-code','codex']);
  expect(new Set(pages.flat().map(a => a.id)).size).toBe(9);
});

it('distingue ciclo mensal do Go de um limite de 30 dias', () => {
  const [card] = quotaCards([account({ provider: 'opencode', windows: [
    { kind: 'billing', usedPercent: 91 }, { kind: 'week', usedPercent: 47 },
  ] })], NOW);
  expect(card?.tight).toMatchObject({ label: 'Ciclo mensal', perModel: false, left: 9, level: 'critical' });
});

it('monta chips separados por conta para o topo priorizando provedores distintos sem somar contas', () => {
  const cards = quotaCards([
    account({ id: 'c1', provider: 'claude-code', label: 'Claude Pessoal', windows: [{ kind: 'session', usedPercent: 38 }] }),
    account({ id: 'c2', provider: 'omp', label: 'OMP · Codex #2', windows: [{ kind: 'week', usedPercent: 85 }], state: 'stale', readAt: NOW - 45 * MIN }),
    account({ id: 'c2b', provider: 'omp', label: 'OMP · Codex #1', windows: [{ kind: 'week', usedPercent: 80 }], state: 'stale', readAt: NOW - 45 * MIN }),
    account({ id: 'c3', provider: 'antigravity', label: 'Antigravity', windows: [{ kind: 'session', usedPercent: 100 }], exhausted: true }),
    account({ id: 'c5', provider: 'omp', label: 'OMP Demo', demo: true, windows: [{ kind: 'session', usedPercent: 99 }] }),
  ], NOW);
  const top = quotaTopChips(cards, 3);
  expect(top.overflow).toBe(1);
  expect(top.chips.map((c) => `${c.shortLabel}:${c.text}:${c.level}`)).toEqual([
    'Antigravity:0%:out',
    'OMP #2:≤15%:low',
    'Claude:62%:ok',
  ]);
});

describe('vínculo de agentes por conta (D17 / C15)', () => {
  const mkAgent = (id: string, provider: string, acc: string, over: Partial<AgentSnapshot> = {}): AgentSnapshot => ({
    id,
    key: { provider, account: acc, agent: id, session: id },
    name: `Agente ${id}`,
    provider,
    status: 'working',
    statusSince: NOW,
    capabilities: ['observe'],
    appearanceSeed: 1,
    lastSeq: 1,
    ...over,
  });

  it('casa cada agente por provider e profiles.includes(key.account) sem misturar contas nem deduzir pelo nome', () => {
    const accounts: QuotaAccount[] = [
      account({ id: 'q-c1', provider: 'claude-code', label: 'Claude 1', profiles: ['default', 'shared'] }),
      account({ id: 'q-c2', provider: 'claude-code', label: 'Claude 2', profiles: ['work'] }),
      account({ id: 'q-x1', provider: 'codex', label: 'Codex 1', profiles: ['default'] }),
      account({ id: 'q-x2', provider: 'codex', label: 'Codex 2', profiles: ['work'] }),
      account({ id: 'q-dup', provider: 'claude-code', label: 'Claude Duplicado', profiles: ['ambiguo'] }),
      account({ id: 'q-dup2', provider: 'claude-code', label: 'Claude Duplicado 2', profiles: ['ambiguo'] }),
    ];
    const agents: AgentSnapshot[] = [
      mkAgent('a1', 'claude-code', 'default'),
      mkAgent('a2', 'claude-code', 'shared'),
      mkAgent('a3', 'claude-code', 'work'),
      mkAgent('a4', 'codex', 'work'),
      mkAgent('a5', 'claude-code', 'ambiguo'),
      mkAgent('a6', 'omp', 'default'),
      mkAgent('a7', 'claude-code', 'default', { status: 'offline' }),
    ];

    const res = matchAgentsToQuotas(accounts, agents);
    expect(res.byAccountId.get('q-c1')?.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(res.byAccountId.get('q-c2')?.map((a) => a.id)).toEqual(['a3']);
    expect(res.byAccountId.get('q-x1')?.map((a) => a.id)).toEqual([]);
    expect(res.byAccountId.get('q-x2')?.map((a) => a.id)).toEqual(['a4']);
    expect(res.unlinked.map((a) => a.id)).toEqual(['a5', 'a6']);
    expect(res.links.map((l) => [l.agent.id, l.account?.label ?? null])).toEqual([
      ['a1', 'Claude 1'],
      ['a2', 'Claude 1'],
      ['a3', 'Claude 2'],
      ['a4', 'Codex 2'],
      ['a5', null],
      ['a6', null],
    ]);
  });
});
