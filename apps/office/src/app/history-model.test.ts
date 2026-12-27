import { describe, expect, it } from 'vitest';
import {
  buildHourBars,
  computeReplayStepDelay,
  daySourceMode,
  formatCostUsd,
  formatDayLabel,
  formatDuration,
  formatTokens,
  groupHistoryByDay,
  hasDayData,
  replayFrameToEditorAgents,
  todayKey,
  type DayStats,
  type HistorySessionCard,
  type ReplayFrame,
  type TimedStatus,
} from './history-model.ts';

describe('history-model', () => {
  it('formata durações, tokens e nunca trata custo 0 como gratuidade', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(42_000)).toBe('42 s');
    expect(formatDuration(15 * 60_000)).toBe('15 min');
    expect(formatDuration(95 * 60_000)).toBe('1 h 35 min');

    expect(formatTokens(0)).toBe('0');
    expect(formatTokens(850)).toBe('850');
    expect(formatTokens(2_400)).toBe('2,4 mil');
    expect(formatTokens(1_500_000)).toBe('1,5 mi');

    expect(formatCostUsd(0)).toBeNull();
    expect(formatCostUsd(-1)).toBeNull();
    expect(formatCostUsd(0.002)).toBe('< US$ 0,01');
    expect(formatCostUsd(1.45)).toBe('US$ 1,45');
  });

  it('agrupa sessões de histórico por dia com Hoje e Ontem e mantém ordem decrescente', () => {
    const cards: HistorySessionCard[] = [
      { id: '1', title: 'Ajustar botão', name: 'Claude', provider: 'claude-code', account: 'default', day: '2026-12-25', updatedAt: 100 },
      { id: '2', title: 'Revisar PR', name: 'Codex', provider: 'codex', account: 'default', day: '2026-12-26', updatedAt: 300, liveId: 'ag_1' },
      { id: '3', title: 'Corrigir teste', name: 'OMP', provider: 'omp', account: 'work', day: '2026-12-26', updatedAt: 200 },
    ];
    const groups = groupHistoryByDay(cards, '2026-12-26');
    expect(groups.map((g) => g.label)).toEqual(['Hoje', 'Ontem']);
    expect(groups[0].sessions.map((s) => s.id)).toEqual(['2', '3']);
    expect(groups[0].sessions[0].liveId).toBe('ag_1');
    expect(groups[0].sessions[1].liveId).toBeUndefined();
    expect(formatDayLabel('2026-12-20', '2026-12-26')).toContain('20/12');
  });

  it('calcula o dia de hoje no fuso da central, não em UTC', () => {
    // 21:58 de 26/12 em Brasília já é 27/12 em UTC.
    const late = Date.UTC(2026, 11, 27, 0, 58);
    expect(todayKey(late, 'America/Sao_Paulo')).toBe('2026-12-26');
    expect(todayKey(late, 'UTC')).toBe('2026-12-27');
    expect(todayKey(late, 'fuso-que-nao-existe')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(formatDayLabel('2026-12-26', todayKey(late, 'America/Sao_Paulo'))).toBe('Hoje');
  });

  it('distingue dias nos dois perfis (3.x e 2.x) sem misturar', () => {
    const info = { currentDays: ['2026-12-26', '2026-12-25'], legacyDays: ['2026-12-25', '2026-12-24'] };
    expect(daySourceMode('2026-12-26', info)).toBe('current-only');
    expect(daySourceMode('2026-12-25', info)).toBe('both');
    expect(daySourceMode('2026-12-24', info)).toBe('legacy-only');
  });

  it('monta barras por hora respeitando status visíveis e detecta dia vazio', () => {
    const stats: DayStats = {
      day: '2026-12-26',
      tz: 'America/Sao_Paulo',
      start: 0,
      end: 86_400_000,
      totals: {
        ms: { waiting: 60_000, working: 120_000, idle: 0, shell: 0 },
        counts: { prompts: 2, toolCalls: 5, tasksDone: 1, tokensIn: 1000, tokensOut: 500, costUSD: 0 },
        sessions: 1,
        subagents: 0,
        waits: 1,
        longestWaitMs: 60_000,
        waitWallMs: 60_000,
      },
      rooms: [],
      accounts: [],
      hours: [{ t: 0, hour: 10, ms: { waiting: 60_000, working: 120_000, idle: 0, shell: 0 } }],
      waits: [],
    };
    expect(hasDayData(stats)).toBe(true);

    const all = new Set<TimedStatus>(['waiting', 'working', 'idle', 'shell']);
    const full = buildHourBars(stats.hours, all);
    expect(full.bars).toHaveLength(24);
    expect(full.maxMs).toBe(180_000);
    expect(full.bars[10].segments).toHaveLength(2);

    const onlyWait = buildHourBars(stats.hours, new Set<TimedStatus>(['waiting']));
    expect(onlyWait.maxMs).toBe(60_000);
    expect(onlyWait.bars[10].segments).toHaveLength(1);
    expect(onlyWait.bars[10].segments[0].status).toBe('waiting');
  });

  it('calcula intervalo de replay por velocidade e respeita pausa em end e reinício em boot', () => {
    const f1: ReplayFrame = { seq: 1, at: 1_000_000, boot: true, end: false, agents: [] };
    const f2: ReplayFrame = { seq: 2, at: 1_060_000, boot: false, end: false, agents: [] }; // 60 s depois
    const f3: ReplayFrame = { seq: 3, at: 1_120_000, boot: false, end: true, agents: [] };
    const f4: ReplayFrame = { seq: 4, at: 5_000_000, boot: true, end: false, agents: [] };

    expect(computeReplayStepDelay(f1, f2, 60)).toBe(1000);
    expect(computeReplayStepDelay(f1, f2, 180)).toBe(333);
    expect(computeReplayStepDelay(f1, f2, 600)).toBe(100);
    expect(computeReplayStepDelay(f3, f4, 60)).toBe(900);
    expect(computeReplayStepDelay(f4, undefined, 60)).toBe(0);
  });

  it('converte quadro de replay em EditorAgent sem misturar IDs ao vivo e mapeia sala do projeto', () => {
    const frame: ReplayFrame = {
      seq: 5,
      at: 2_000_000,
      boot: false,
      end: false,
      agents: [
        { id: 'a1', status: 'working', statusSince: 1_900_000, appearanceSeed: 42, provider: 'claude-code', projectId: 'p_1', projectName: 'AiOffice', activityKind: 'edit' },
        { id: 'sub1', status: 'working', statusSince: 1_950_000, appearanceSeed: 7, provider: 'claude-code', parentId: 'a1', projectId: 'p_1', projectName: 'AiOffice' },
        { id: 'off1', status: 'offline', statusSince: 1_800_000, appearanceSeed: 9, provider: 'codex' },
      ],
    };
    const agents = replayFrameToEditorAgents(frame, [{ id: 'room-proj', name: 'Sala 1', role: 'project', projectId: 'p_1' }]);
    expect(agents).toHaveLength(2);
    expect(agents[0]).toMatchObject({
      id: 'replay:a1',
      seed: 42,
      status: 'working',
      roomId: 'room-proj',
      activityKind: 'edit',
    });
    expect(agents[1].parentId).toBe('replay:a1');

    // Quadro de encerramento limpa a cena de replay
    expect(replayFrameToEditorAgents({ ...frame, end: true })).toEqual([]);
  });
});
