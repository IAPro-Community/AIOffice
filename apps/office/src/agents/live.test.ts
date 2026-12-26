import { describe, expect, it } from 'vitest';
import { LIVE_FRESH_MS, advanceTrail, emptyTrail, liveStepTitle, liveView, type LiveFrame } from './live.ts';

const frame = (seq: number, kind: LiveFrame['kind'], text: string, commandId = 'c1', at = 1000 + seq): LiveFrame => ({ seq, kind, text, commandId, at });

describe('sessão ao vivo: juntar as leituras', () => {
  it('acrescenta só o que é novo e guarda o próximo número', () => {
    let trail = advanceTrail(emptyTrail(), { events: [frame(1, 'tool.call', 'ler arquivo')], next: 1, reset: false });
    trail = advanceTrail(trail, { events: [frame(1, 'tool.call', 'ler arquivo'), frame(2, 'tool.result', 'ok')], next: 2, reset: false });
    expect(trail.frames.map((f) => f.seq)).toEqual([1, 2]);
    expect(trail.next).toBe(2);
  });

  it('a prévia nova troca a anterior', () => {
    let trail = advanceTrail(emptyTrail(), { events: [frame(1, 'draft', 'Olá')], next: 1, reset: false });
    trail = advanceTrail(trail, { events: [frame(2, 'draft', 'Olá, tudo')], next: 2, reset: false });
    trail = advanceTrail(trail, { events: [frame(3, 'message.agent', 'Olá, tudo certo.')], next: 3, reset: false });
    expect(trail.frames.map((f) => f.kind)).toEqual(['message.agent']);
  });

  it('reinício da central limpa o que havia', () => {
    const before = advanceTrail(emptyTrail(), { events: [frame(7, 'status', 'antigo')], next: 7, reset: false });
    const after = advanceTrail(before, { events: [frame(1, 'status', 'novo')], next: 1, reset: true });
    expect(after.frames.map((f) => f.text)).toEqual(['novo']);
    expect(after.next).toBe(1);
  });

  it('resposta torta não muda nada', () => {
    const trail = advanceTrail(emptyTrail(), { events: [frame(1, 'status', 'a')], next: 1, reset: false });
    expect(advanceTrail(trail, null)).toBe(trail);
    expect(advanceTrail(trail, { events: 'x', next: 3 })).toBe(trail);
    expect(advanceTrail(trail, { events: [{ seq: 2, kind: 'outro', text: 'x', commandId: 'c', at: 1 }, { seq: 'a' }], next: 2, reset: false }).frames).toHaveLength(1);
  });

  it('não cresce sem limite', () => {
    const events = Array.from({ length: 90 }, (_, i) => frame(i + 1, 'tool.call', `passo ${i + 1}`));
    const trail = advanceTrail(emptyTrail(), { events, next: 90, reset: false });
    expect(trail.frames).toHaveLength(40);
    expect(trail.frames.at(-1)?.seq).toBe(90);
  });
});

describe('sessão ao vivo: o que mostrar', () => {
  const trail = advanceTrail(emptyTrail(), { events: [frame(1, 'tool.call', 'ler', 'velho'), frame(2, 'tool.call', 'buscar'), frame(3, 'tool.result', 'achou'), frame(4, 'draft', 'Encontrei')], next: 4, reset: false });

  it('mostra a prévia e os passos da instrução mais recente', () => {
    const view = liveView(trail, 2000, ['c1'], []);
    expect(view?.draft).toBe('Encontrei');
    expect(view?.steps.map((s) => s.text)).toEqual(['buscar', 'achou']);
  });

  it('some quando a instrução termina', () => {
    expect(liveView(trail, 2000, [], ['c1'])).toBeNull();
  });

  it('sem recibo aberto, só vale o que é recente', () => {
    expect(liveView(trail, 1004 + LIVE_FRESH_MS, [], [])).not.toBeNull();
    expect(liveView(trail, 1005 + LIVE_FRESH_MS, [], [])).toBeNull();
    expect(liveView(trail, 1005 + LIVE_FRESH_MS, ['c1'], [])).not.toBeNull();
  });

  it('some quando a central avisa que o turno acabou', () => {
    const ended = advanceTrail(trail, { events: [frame(5, 'message.agent', 'Pronto.'), frame(6, 'status', 'Turno concluído.')], next: 6, reset: false });
    expect(liveView(ended, 2000, ['c1'], [])).toBeNull();
    const working = advanceTrail(trail, { events: [frame(5, 'status', 'Lendo o projeto')], next: 5, reset: false });
    expect(liveView(working, 2000, ['c1'], [])?.steps.at(-1)?.text).toBe('Lendo o projeto');
  });

  it('sem quadros não mostra nada', () => {
    expect(liveView(emptyTrail(), 1, ['c1'], [])).toBeNull();
  });

  it('títulos em palavras de gente', () => {
    expect(liveStepTitle('message.agent', 'Lia')).toBe('Lia disse');
    expect(liveStepTitle('tool.call', 'Lia')).toBe('Está usando');
  });
});
