import { describe, expect, it } from 'vitest';
import type { AgentSnapshot, AgentStatus, Capability } from '@aioffice3/protocol';
import { ACCESS_WORDS, accessWords, approvalDeadline, approvalTitle, canInterrupt, destinationBadge, inFeedFilter, parentIdOf, providerName, quickOrders, routeBrief, routeNote, sendOptions, since, whyNoSend } from './words.ts';

const agent = (status: AgentStatus, capabilities: Capability[]): AgentSnapshot => ({
  id: 'a1', key: { provider: 'codex', account: 'x', agent: 'a', session: 's' }, name: 'Teste', provider: 'codex',
  status, statusSince: 0, capabilities, appearanceSeed: 1, lastSeq: 0,
});

describe('o que a tela oferece a cada agente', () => {
  it('só observar: nenhuma opção de envio e o motivo cita o provedor', () => {
    const a = agent('working', ['observe']);
    expect(sendOptions(a)).toEqual([]);
    expect(whyNoSend(a)).toContain('Codex');
  });
  it('parado com envio: enviar agora', () => {
    expect(sendOptions(agent('idle', ['observe', 'send_when_idle'])).map((o) => o.mode)).toEqual(['now']);
  });
  it('trabalhando com envio só quando parado: nada, e explica', () => {
    const a = agent('working', ['observe', 'send_when_idle']);
    expect(sendOptions(a)).toEqual([]);
    expect(whyNoSend(a)).toContain('trabalhando');
  });
  it('trabalhando com fila e orientação: as duas opções', () => {
    expect(sendOptions(agent('working', ['observe', 'queue_next_turn', 'steer_mid_turn'])).map((o) => o.mode)).toEqual(['now', 'next_turn']);
  });
  it('desligado nunca recebe instrução, mesmo com capacidades', () => {
    expect(sendOptions(agent('offline', ['observe', 'send_when_idle', 'queue_next_turn']))).toEqual([]);
  });
});

describe('falar com agente real', () => {
  const idle = agent('idle', ['observe', 'send_when_idle', 'queue_next_turn']);
  it('conversa de outro: avisa que a instrução vai para uma cópia e que o original não vê', () => {
    const note = routeNote({ ...idle, delivery: { via: 'copy', access: ['talk', 'edit'] } });
    expect(note).toContain('cópia');
    expect(note).toContain('não vê');
    const brief = routeBrief({ ...idle, delivery: { via: 'copy', access: ['talk'] } });
    expect(brief.length).toBeLessThan(70);
    expect(brief).toContain('cópia');
    expect(routeBrief({ ...idle, delivery: { via: 'direct', access: ['talk'] } })).toBe('');
  });
  it('conversa aberta pela central: chega direto; sem entrega real, não há aviso', () => {
    expect(routeNote({ ...idle, delivery: { via: 'direct', access: ['talk'] } })).toContain('direto');
    expect(routeNote(idle)).toBe('');
  });
  it('os dois níveis dizem o limite: conversar não altera nada, editar não roda comandos', () => {
    expect(ACCESS_WORDS.talk.hint).toContain('Não altera nada');
    expect(ACCESS_WORDS.edit.hint).toContain('Não roda comandos');
  });
  it('conversa respondendo: explica que é só esperar', () => {
    const busy = { ...agent('working', ['observe', 'send_when_idle']), continues: 'cc_origem' };
    expect(sendOptions(busy)).toEqual([]);
    expect(whyNoSend(busy)).toContain('respondendo');
  });
});

describe('tempo em palavras', () => {
  it('fala em minutos, horas e dias', () => {
    expect(since(0, 30_000)).toBe('agora há pouco');
    expect(since(0, 5 * 60_000)).toBe('há 5 min');
    expect(since(0, 3 * 3_600_000)).toBe('há 3 h');
    expect(since(0, 2 * 86_400_000)).toBe('há 2 dias');
  });
});

describe('rodar comandos com aprovação', () => {
  const copy = (extra: Partial<AgentSnapshot> = {}): AgentSnapshot => ({
    ...agent('waiting_user', ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt', 'decide']),
    provider: 'claude-code', continues: 'a0', delivery: { via: 'direct', access: ['talk', 'edit', 'run'] }, ...extra,
  });
  const ask = { requestId: 'r1', actionHash: 'h1', kind: 'command' as const, text: 'npm test', at: 0 };

  it('o terceiro nível diz que cada ação espera o seu OK', () => {
    expect(ACCESS_WORDS.run.short).toBe('Rodar comandos');
    expect(ACCESS_WORDS.run.hint).toContain('espera o seu OK');
    expect(ACCESS_WORDS.run.tag).toContain('aprovação');
    expect(ACCESS_WORDS.talk.tag).toBe('');
  });
  it('no Codex, conversar avisa que a leitura alcança fora da pasta; no Claude, não muda', () => {
    expect(accessWords('talk', 'codex').hint).toContain('fora da pasta');
    expect(accessWords('talk', 'codex').hint).toContain('Não altera nada');
    expect(accessWords('talk', 'claude-code')).toBe(ACCESS_WORDS.talk);
    expect(accessWords('edit', 'claude-code').short).toBe('Editar arquivos');
    expect(accessWords('edit', 'claude-code')).toBe(ACCESS_WORDS.edit);
    expect(accessWords('run', 'codex')).toBe(ACCESS_WORDS.run);
  });
  it('o título do pedido fala do tipo de ação', () => {
    expect(approvalTitle({ kind: 'command' })).toContain('comando');
    expect(approvalTitle({ kind: 'file' })).toContain('arquivo');
    expect(approvalTitle({ kind: 'other' })).toContain('isto');
  });
  it('o prazo conta em minutos e avisa quando acaba', () => {
    expect(approvalDeadline({ expiresAt: 15 * 60_000 }, 0)).toContain('15 minutos');
    expect(approvalDeadline({ expiresAt: 50_000 }, 0)).toContain('1 minuto,');
    expect(approvalDeadline({ expiresAt: 1000 }, 2000)).toContain('acabou');
    expect(approvalDeadline({})).toContain('negada');
  });
  it('com pedido aberto dá para interromper, e a frase avisa que o texto novo espera', () => {
    const a = copy({ approval: ask });
    expect(canInterrupt(a)).toBe(true);
    expect(routeNote(a)).toContain('espera a sua decisão');
    expect(canInterrupt(copy({ status: 'idle' }))).toBe(false);
    expect(canInterrupt({ ...copy({ approval: ask }), capabilities: ['observe'] })).toBe(false);
    expect(canInterrupt(copy({ status: 'working' }))).toBe(true);
  });
  it('pedido pronto que roda comando só aparece quando o agente tem esse nível', () => {
    expect(quickOrders(copy()).map((o) => o.label)).toContain('Rodar testes');
    expect(quickOrders(copy({ delivery: { via: 'direct', access: ['talk', 'edit'] } })).map((o) => o.label)).not.toContain('Rodar testes');
    expect(quickOrders(agent('idle', ['observe', 'send_when_idle'])).every((o) => !o.needs)).toBe(true);
  });
  it('filtro da conversa: pedidos de aprovação aparecem nos dois lados', () => {
    expect(inFeedFilter('tool.call', 'all')).toBe(true);
    expect(inFeedFilter('message.agent', 'talk')).toBe(true);
    expect(inFeedFilter('tool.call', 'talk')).toBe(false);
    expect(inFeedFilter('terminal', 'tools')).toBe(true);
    expect(inFeedFilter('message.user', 'tools')).toBe(false);
    expect(inFeedFilter('approval.requested', 'talk') && inFeedFilter('approval.requested', 'tools')).toBe(true);
    expect(inFeedFilter('status', 'talk') || inFeedFilter('status', 'tools')).toBe(false);
  });
});

describe('novos provedores, subagentes e destino explícito', () => {
  it('traduz omp, antigravity e opencode', () => {
    expect(providerName('omp')).toBe('OMP');
    expect(providerName('antigravity')).toBe('Antigravity');
    expect(providerName('opencode')).toBe('OpenCode');
  });

  it('identifica subagente e explica destino explícito antes do envio', () => {
    const sub = { ...agent('working', ['observe']), provider: 'claude-code', parentId: 'pai-1' } as AgentSnapshot;
    expect(parentIdOf(sub)).toBe('pai-1');
    expect(destinationBadge(sub)).toEqual({ label: 'Subagente · somente observação', tone: 'observe' });
    expect(whyNoSend(sub)).toContain('subagente');

    const copy = { ...agent('idle', ['observe', 'send_when_idle']), delivery: { via: 'copy' as const, access: ['talk' as const] } };
    expect(destinationBadge(copy)?.tone).toBe('copy');
    const direct = { ...agent('idle', ['observe', 'send_when_idle']), delivery: { via: 'direct' as const, access: ['talk' as const] } };
    expect(destinationBadge(direct)?.tone).toBe('direct');
    const obs = { ...agent('idle', ['observe']), provider: 'omp' };
    expect(destinationBadge(obs)).toEqual({ label: 'Somente observação (OMP)', tone: 'observe' });
    expect(destinationBadge({ ...agent('idle', ['observe']), demo: true })).toBeNull();
  });
});
