import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentSnapshot, Command, Receipt, ReceiptState, TimelineEvent } from '@aioffice3/protocol';
import type { AgentTalk, AgentsSource } from './contracts.ts';
import { balloonText, lingerMs, talkOf, withSceneTalk } from './scene-talk.ts';

const T = Date.UTC(2027, 0, 15, 8, 0, 0);
const order = (over: Partial<Command> = {}): Command => ({ id: 'c1', type: 'instruction.send', agentId: 'ana', mode: 'now', text: 'Revise o frete', ...over });
const receipt = (state: ReceiptState, over: Partial<Receipt> = {}): Receipt => ({ commandId: 'c1', state, at: T, history: [{ state: 'accepted', at: T }], ...over });

function rig() {
  const hub = { now: receipt('accepted') as Receipt | Error, agents: ['ana'], logs: {} as Record<string, TimelineEvent[]>, sends: 0 };
  const shown = new Map<string, AgentTalk>();
  const source: AgentsSource = {
    link: 'hub', stale: () => false, subscribe: () => () => {},
    list: () => hub.agents.map((id) => ({ id, lastSeq: 1 }) as AgentSnapshot),
    timeline: async (id, after) => { const events = (hub.logs[id] ?? []).filter((e) => e.seq > after); return { events, next: events.at(-1)?.seq ?? after, more: false }; },
    send: async () => { hub.sends += 1; if (hub.now instanceof Error) throw hub.now; return hub.now; },
    receipt: async () => { if (hub.now instanceof Error) throw hub.now; return hub.now; },
  };
  const says = (agentId: string, seq: number, text: string, at = T + 1000): void => { (hub.logs[agentId] ??= []).push({ seq, at, agentId, kind: 'message.agent', text }); };
  return { hub, shown, says, talk: withSceneTalk(source, (id, t) => { if (t) shown.set(id, t); else shown.delete(id); }) };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T); });
afterEach(() => { vi.useRealTimers(); });
const pass = (s: number): Promise<unknown> => vi.advanceTimersByTimeAsync(s * 1000);

describe('texto do balão', () => {
  it('tira a formatação e corta o que não cabe', () => {
    expect(balloonText('## Pronto\n\n- **Frete** em `cart.ts`\n- veja [a página](http://x/y)', 200)).toBe('Pronto Frete em cart.ts veja a página');
    expect(balloonText('```js\nx()\n```\nFeito.', 200)).toBe('Feito.');
    expect(balloonText('a'.repeat(50), 10)).toHaveLength(10);
  });
  it('só mostra o motivo quando deu errado', () => {
    expect(talkOf('Oi', receipt('failed', { reason: 'Sem saldo.' }), '')).toEqual({ said: 'Oi', state: 'Falhou: Sem saldo.', tone: 'bad' });
    expect(talkOf('Oi', receipt('queued', { reason: 'x' }), '')).toMatchObject({ state: 'Na fila', tone: 'open' });
  });
  it('dá mais tempo para resposta longa, com teto', () => {
    const t = talkOf('Oi', receipt('applied'), 'ok');
    expect(lingerMs({ ...t, reply: 'a'.repeat(220) })).toBeGreaterThan(lingerMs(t));
    expect(lingerMs({ ...t, reply: 'a'.repeat(9000) })).toBe(40_000);
  });
});

describe('a ordem na cena', () => {
  it('mostra o pedido, o estado, a resposta, e some depois', async () => {
    const { hub, shown, says, talk } = rig();
    says('ana', 1, 'fala antiga', T - 5000);
    await talk.send(order());
    expect(shown.get('ana')).toEqual({ said: 'Revise o frete', state: 'Recebida pela central', tone: 'open' });
    hub.now = receipt('delivered'); await pass(1);
    expect(shown.get('ana')).toMatchObject({ state: 'Entregue ao agente', tone: 'open' });
    expect(shown.get('ana')?.reply).toBeUndefined();
    hub.now = receipt('applied'); await pass(1);
    says('ana', 2, 'Frete **corrigido**.'); await pass(1);
    expect(shown.get('ana')).toMatchObject({ state: 'Concluída', tone: 'done', reply: 'Frete corrigido.' });
    await pass(60);
    expect(shown.size).toBe(0);
    expect(hub.sends).toBe(1);
  });
  it('o balão vai para a cópia só quando ela está na lista, sem as falas antigas dela', async () => {
    const { hub, shown, says, talk } = rig();
    await talk.send(order());
    hub.now = receipt('delivered', { continuedAs: 'copia' });
    says('copia', 1, 'fala do histórico', T - 9000); says('copia', 2, 'Olhei o frete.');
    await pass(1);
    expect([...shown.keys()]).toEqual(['ana']);
    hub.agents.push('copia'); await pass(1);
    expect([...shown.keys()]).toEqual(['copia']);
    expect(shown.get('copia')?.reply).toBe('Olhei o frete.');
  });
  it('a ordem mais nova fica com o balão', async () => {
    const { shown, talk } = rig();
    await talk.send(order());
    await talk.send(order({ id: 'c2', text: 'Agora o cupom' }));
    await pass(3);
    expect(shown.get('ana')?.said).toBe('Agora o cupom');
  });
  it('falha no envio: tira o balão e devolve o erro ao painel, sem repetir', async () => {
    const { hub, shown, talk } = rig();
    hub.now = new Error('A central não respondeu.');
    await expect(talk.send(order())).rejects.toThrow('A central não respondeu.');
    await pass(60);
    expect(shown.size).toBe(0);
    expect(hub.sends).toBe(1);
  });
  it('central que some no meio: avisa em vez de ficar "na fila" para sempre', async () => {
    const { hub, shown, talk } = rig();
    await talk.send(order());
    hub.now = new Error('fora'); await pass(21);
    expect(shown.get('ana')).toMatchObject({ tone: 'bad', state: 'Sem notícia da central sobre este pedido' });
  });
  it('interromper não vira balão', async () => {
    const { shown, talk } = rig();
    await talk.send({ id: 'c3', type: 'session.interrupt', agentId: 'ana' });
    expect(shown.size).toBe(0);
  });
});
