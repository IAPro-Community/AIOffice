import { describe, expect, it } from 'vitest';
import { KEEP_LINES, addPage, cleanCode, eventLine, firstAfter, parseAgents, parseDecision, parseHistoryList, parseHistoryTranscript, parseReceipt, parseSession } from './model.ts';

const token = 'a'.repeat(43);

describe('página do celular', () => {
  it('limpa o código digitado e guarda só sessão bem formada', () => {
    expect(cleanCode(' 1234-5678 9')).toBe('12345678');
    expect(cleanCode('12ab')).toBe('12');
    expect(parseSession(JSON.stringify({ token, level: 'chat' }))).toEqual({ token, level: 'chat' });
    expect(parseSession(JSON.stringify({ token: 'curto', level: 'chat' }))).toBeNull();
    expect(parseSession(JSON.stringify({ token, level: 'dono' }))).toBeNull();
    expect(parseSession('{quebrado')).toBeNull();
    expect(parseSession(null)).toBeNull();
  });

  it('lê os agentes, tira os desligados e põe na frente quem pede aprovação', () => {
    const approval = { requestId: 'r', actionHash: 'h', kind: 'command', text: 'npm test', at: 1 };
    const agents = parseAgents({ agents: [
      { id: 'a', name: 'Zeca', provider: 'codex', status: 'idle', lastSeq: 3, capabilities: ['observe'] },
      { id: 'b', name: 'Ana', provider: 'claude-code', status: 'working', activity: 'lendo', lastSeq: 9, capabilities: ['observe', 'send_when_idle'] },
      { id: 'c', name: 'Bia', provider: 'claude-code', status: 'idle', lastSeq: 1, approval, capabilities: ['observe', 'decide'] },
      { id: 'd', name: 'Fora', provider: 'x', status: 'offline', lastSeq: 1, capabilities: [] },
      { id: 'e', name: 'Torto', status: 'voando' },
      'lixo',
    ] });
    expect(agents.map((agent) => agent.id)).toEqual(['c', 'b', 'a']);
    expect(agents[0]).toMatchObject({ canDecide: true, canSend: false, approval: { text: 'npm test' } });
    expect(agents[1]).toMatchObject({ canSend: true, canDecide: false, activity: 'lendo' });
    expect(parseAgents(undefined)).toEqual([]);
  });

  it('decidir exige o pedido de aprovação presente', () => {
    const [agent] = parseAgents({ agents: [{ id: 'a', name: 'A', status: 'idle', capabilities: ['decide'] }] });
    expect(agent.canDecide).toBe(false);
  });

  it('transforma eventos em frases simples e ignora os que não entende', () => {
    expect(eventLine({ seq: 1, at: 5, agentId: 'a', kind: 'message.agent', text: 'pronto' }, 'Ana')).toMatchObject({ who: 'Ana disse', text: 'pronto', mine: false, mono: false });
    expect(eventLine({ seq: 2, at: 5, kind: 'message.user', text: 'faça' }, 'Ana')).toMatchObject({ who: 'Você pediu', mine: true });
    expect(eventLine({ seq: 3, at: 5, kind: 'tool.result', text: 'x', tool: { name: 'Bash', ok: false, summary: 'saiu 1' } }, 'Ana')).toMatchObject({ who: 'Resultado de Bash: deu erro', text: 'saiu 1', mono: true });
    expect(eventLine({ seq: 4, at: 5, kind: 'file.change', file: { path: 'src/a.ts', added: 3 } }, 'Ana')).toMatchObject({ who: 'Alterou arquivo', text: 'src/a.ts (+3 −0)' });
    expect(eventLine({ seq: 5, at: 5, kind: 'command.receipt', receipt: { state: 'failed', reason: 'sem cota' } }, 'Ana')).toMatchObject({ who: 'Instrução enviada', text: 'Falhou. sem cota' });
    expect(eventLine({ seq: 6, at: 5, kind: 'status', status: 'working' }, 'Ana')).toMatchObject({ who: 'Estado: Trabalhando', text: '' });
    expect(eventLine({ seq: 7, at: 5, kind: 'inventado', text: 'x' }, 'Ana')).toBeNull();
    expect(eventLine({ kind: 'message.agent' }, 'Ana')).toBeNull();
    expect(eventLine({ seq: 8, at: 5, kind: 'message.agent', text: 'x'.repeat(9000) }, 'Ana')?.text.length).toBe(8001);
  });

  it('junta páginas sem repetir, recomeça quando a central pede e guarda só o fim', () => {
    const ev = (seq: number) => ({ seq, at: seq, kind: 'message.agent', text: `m${seq}` });
    let step = addPage({ next: 0, lines: [] }, { events: [ev(1), ev(2)], next: 2, more: true }, 'A');
    expect(step).toMatchObject({ more: true, grew: true, feed: { next: 2 } });
    step = addPage(step.feed, { events: [ev(2), ev(3)], next: 3, more: false }, 'A');
    expect(step.feed.lines.map((line) => line.seq)).toEqual([1, 2, 3]);
    expect(addPage(step.feed, { events: [], next: 3, more: false }, 'A').grew).toBe(false);
    const reset = addPage(step.feed, { events: [ev(1)], next: 1, more: false, reset: true }, 'A');
    expect(reset.feed.lines.map((line) => line.seq)).toEqual([1]);
    const many = addPage({ next: 0, lines: [] }, { events: Array.from({ length: KEEP_LINES + 30 }, (_, i) => ev(i + 1)), next: KEEP_LINES + 30, more: false }, 'A');
    expect(many.feed.lines).toHaveLength(KEEP_LINES);
    expect(many.feed.lines.at(-1)?.seq).toBe(KEEP_LINES + 30);
    expect(addPage(step.feed, 'lixo', 'A').feed).toBe(step.feed);
  });

  it('começa a leitura perto do fim', () => {
    expect(firstAfter(500)).toBe(440);
    expect(firstAfter(10)).toBe(0);
  });

  it('explica o recibo e reconhece o pedido de confirmação no computador', () => {
    expect(parseReceipt({ state: 'queued' })).toMatchObject({ words: 'Na fila', final: false, ok: true });
    expect(parseReceipt({ state: 'rejected', reason: 'sem permissão' })).toMatchObject({ words: 'Recusada: sem permissão', final: true, ok: false });
    expect(parseReceipt({ state: 'applied' })).toMatchObject({ final: true, ok: true });
    expect(parseReceipt({ state: 'voando' })).toBeNull();
    expect(parseDecision({ pendingLocalConfirmation: true, expiresAt: 9 })).toEqual({ expiresAt: 9 });
    expect(parseDecision({ state: 'applied' })).toBeNull();
  });

  it('preserva permissão de histórico na sessão e lê lista e conversa do histórico (só leitura)', () => {
    expect(parseSession({ token, level: 'view', history: true })).toEqual({ token, level: 'view', history: true });
    expect(parseSession({ token, level: 'view', history: false })).toEqual({ token, level: 'view' });

    const id = 'a'.repeat(32);
    const list = parseHistoryList({
      sessions: [
        { id, title: 'Revisão do painel', name: 'Claude 1', provider: 'claude-code', account: 'default', day: '2026-12-26', updatedAt: 1000, projectName: 'AiOffice' },
        { id: 'invalido', name: 'X', provider: 'codex', day: '2026-12-26', updatedAt: 1000 },
      ],
      total: 1,
      next: 1,
      more: false,
      tz: 'America/Sao_Paulo',
    });
    expect(list?.sessions).toHaveLength(1);
    expect(list?.sessions[0]).toMatchObject({ id, title: 'Revisão do painel', projectName: 'AiOffice' });

    const transcript = parseHistoryTranscript({
      id,
      revision: 'rev-1',
      readOnly: true,
      recentOnly: true,
      events: [
        { seq: 1, at: 100, agentId: 'a', kind: 'message.user', text: 'Oi' },
        { seq: 2, at: 200, agentId: 'a', kind: 'message.agent', text: 'Pronto.' },
      ],
      next: 2,
      more: false,
    }, 'Claude 1');
    expect(transcript?.revision).toBe('rev-1');
    expect(transcript?.lines.map((l) => l.text)).toEqual(['Oi', 'Pronto.']);
  });
});
