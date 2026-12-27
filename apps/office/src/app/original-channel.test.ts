import { describe, expect, it, vi } from 'vitest';
import {
  ORIGINAL_TEXT_MAX,
  buildOriginalAnswers,
  createOriginalChannel,
  formatOriginalInput,
  originalDeadline,
  parseOriginalReceipt,
  parseOriginalResponse,
  type OriginalQuestion,
} from './original-channel.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('canal da sessão original (D16, C07, C08)', () => {
  it('lê GET /api/original e descarta pedidos inválidos', () => {
    const parsed = parseOriginalResponse({
      agents: ['a1', '', 99],
      requests: [
        {
          id: 'req-1',
          agentId: 'a1',
          tool: 'Bash',
          input: '{"command":"npm test"}',
          expiresAt: 50_000,
          actionHash: 'h1',
        },
        {
          id: 'req-2',
          agentId: 'a2',
          tool: 'AskUserQuestion',
          input: '{"questions":[{"question":"Qual opção?","options":[{"label":"A"},{"label":"B"}]}]}',
          questions: [{ question: 'Qual opção?', options: ['A', 'B'], multiSelect: false }],
          expiresAt: 60_000,
          actionHash: 'h2',
        },
        { id: 'broken' },
      ],
    });
    expect(parsed?.agents).toEqual(['a1']);
    expect(parsed?.requests).toHaveLength(2);
    expect(parsed?.requests[1]?.questions?.[0]).toEqual({ question: 'Qual opção?', options: ['A', 'B'], multiSelect: false });
    expect(parseOriginalResponse(null)).toBeNull();
  });

  it('formata JSON integral como texto puro e valida recibos', () => {
    expect(formatOriginalInput('{"cmd":"echo <b>ok</b>"}')).toBe('{\n  "cmd": "echo <b>ok</b>"\n}');
    expect(formatOriginalInput('texto bruto')).toBe('texto bruto');
    expect(parseOriginalReceipt({ id: 'm1', agentId: 'a1', state: 'queued', at: 100 })).toEqual({
      id: 'm1', agentId: 'a1', state: 'queued', at: 100,
    });
    expect(parseOriginalReceipt({ id: 'm1', agentId: 'a1', state: 'inventado', at: 100 })).toBeNull();
    expect(originalDeadline(10_000, 10_000)).toContain('prazo acabou');
    expect(originalDeadline(45_000, 10_000)).toBe('Sem decisão em 35 s, vale o terminal original.');
  });

  it('valida respostas de AskUserQuestion (única, múltipla e texto livre em other)', () => {
    const questions: OriginalQuestion[] = [
      { question: 'Ambiente?', options: ['Dev', 'Homolog'], multiSelect: false },
      { question: 'Módulos?', options: ['API', 'Tela', 'Docs'], multiSelect: true },
    ];
    // Falta responder a segunda pergunta
    expect(buildOriginalAnswers(questions, [{ options: [0], other: '' }, { options: [], other: '' }]).ok).toBe(false);
    // Pergunta única não aceita opção + other juntos
    expect(buildOriginalAnswers(questions, [{ options: [0], other: 'Outro' }, { options: [1], other: '' }]).ok).toBe(false);
    // Resposta válida: other na primeira, múltiplas + other na segunda
    const ok = buildOriginalAnswers(questions, [
      { options: [], other: '  Local  ' },
      { options: [2, 0, 2], other: 'Extras' },
    ]);
    expect(ok).toEqual({
      ok: true,
      answers: [
        { question: 0, options: [], other: 'Local' },
        { question: 1, options: [0, 2], other: 'Extras' },
      ],
    });
  });

  it('oculta controles quando GET /api/original devolve 404 (AIOFFICE_V3_TALK=off)', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: 'não existe' }, 404));
    const channel = createOriginalChannel({ enabled: true, fetchImpl: fetchMock, pollIntervalMs: 0 });
    const snap = await channel.refresh();
    expect(snap).toEqual({ available: false, agents: [], requests: [] });
    expect(channel.canSendTo('a1')).toBe(false);
    // Não repete GET depois de desabilitado pelo 404
    await channel.refresh();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    channel.dispose();
  });

  it('envia mensagem, consulta recibo sem reenviar e trata 409/429', async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      calls.push({ url: input, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : undefined });
      if (input === '/api/original') {
        return jsonResponse({ agents: ['agent-1'], requests: [] });
      }
      if (input === '/api/messages') {
        const parsed = JSON.parse(String(init?.body));
        if (parsed.text === 'cheia') return jsonResponse({ error: 'Fila cheia.' }, 429);
        if (parsed.text === 'offline') return jsonResponse({ error: 'Ponte indisponível.' }, 409);
        return jsonResponse({ id: parsed.id, agentId: parsed.agentId, state: 'queued', at: 1000 }, 201);
      }
      if (input.startsWith('/api/messages/')) {
        return jsonResponse({ id: 'msg-12345678', agentId: 'agent-1', state: 'delivered', at: 2000 }, 200);
      }
      return jsonResponse({}, 404);
    });

    const channel = createOriginalChannel({ enabled: true, fetchImpl: fetchMock, pollIntervalMs: 0 });
    await channel.refresh();
    expect(channel.canSendTo('agent-1')).toBe(true);
    expect(channel.canSendTo('agent-2')).toBe(false);

    const r1 = await channel.sendMessage('msg-12345678', 'agent-1', 'Olá sessão original');
    expect(r1.state).toBe('queued');
    const r2 = await channel.getReceipt('msg-12345678');
    expect(r2.state).toBe('delivered');

    await expect(channel.sendMessage('msg-87654321', 'agent-1', 'cheia')).rejects.toMatchObject({ status: 429 });
    await expect(channel.sendMessage('msg-99999999', 'agent-1', 'offline')).rejects.toMatchObject({ status: 409 });
    await expect(channel.sendMessage('msg-longlong', 'agent-1', 'x'.repeat(ORIGINAL_TEXT_MAX + 1))).rejects.toMatchObject({ status: 400 });

    // POST /api/messages foi chamado apenas uma vez por envio explícito (nenhum reenvio automático)
    expect(calls.filter((c) => c.url === '/api/messages' && c.method === 'POST')).toHaveLength(3);
    channel.dispose();
  });

  it('envia decisão de permissão/pergunta e recarrega ao receber 409', async () => {
    let originalGets = 0;
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (input === '/api/original') {
        originalGets += 1;
        return jsonResponse({
          agents: [],
          requests: originalGets === 1
            ? [{ id: 'p1', agentId: 'agent-no-msg', tool: 'Bash', input: '{"command":"ls"}', expiresAt: Date.now() + 60_000, actionHash: 'hash1' }]
            : [],
        });
      }
      if (input === '/api/permissions/p1/decision' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        if (body.actionHash === 'stale') return jsonResponse({ error: 'Pedido mudou.' }, 409);
        return jsonResponse({ ok: true }, 200);
      }
      return jsonResponse({}, 404);
    });

    const channel = createOriginalChannel({ enabled: true, fetchImpl: fetchMock, pollIntervalMs: 0 });
    await channel.refresh();
    // Pedido pendente aparece mesmo quando o agente não está em `agents` (sem ponte de mensagens)
    expect(channel.canSendTo('agent-no-msg')).toBe(false);
    expect(channel.requestsFor('agent-no-msg')).toHaveLength(1);

    await expect(channel.decide('p1', { agentId: 'agent-no-msg', actionHash: 'stale', behavior: 'allow' })).rejects.toMatchObject({ status: 409 });
    expect(originalGets).toBe(2);
    expect(channel.requestsFor('agent-no-msg')).toHaveLength(0);
    channel.dispose();
  });
});
