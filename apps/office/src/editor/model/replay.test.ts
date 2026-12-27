import { describe, expect, it } from 'vitest';
import { isPast, LEAP, paceOf, PastRooms, ReplayClock } from './replay.ts';

const T = 1_766_800_000_000, MIN = 60_000;
describe('replay na cena', () => {
  it('separa os bonecos do passado dos de agora', () => { expect(isPast('replay:abc')).toBe(true); expect(isPast('abc')).toBe(false); });
  it('anda mais rápido com a velocidade, como na 2.4.7, e para na pausa', () => {
    expect([60, 180, 600].map(paceOf)).toEqual([6, 10, 16]); expect(paceOf(1)).toBe(1); expect(paceOf(0)).toBe(0);
    const c = new ReplayClock(); c.next([], { at: T, speed: 600, playing: false }); expect(c.pace).toBe(0);
    c.next([], { at: T, speed: 60, playing: true }); expect(c.pace).toBe(6);
  });
  it('sem a hora do quadro, usa a mudança mais nova e nunca anda para trás sozinho', () => {
    const c = new ReplayClock();
    expect(c.next([{ id: 'a', since: T }, { id: 'b', since: T - 5 * MIN }])).toBe(true); expect(c.at).toBe(T);
    expect(c.next([{ id: 'b', since: T - 5 * MIN }])).toBe(false); expect(c.at).toBe(T);
    expect(c.next([{ id: 'b', since: T + MIN }])).toBe(false); expect(c.at).toBe(T + MIN);
    expect(c.next([])).toBe(false); expect(c.at).toBe(T + MIN);
  });
  it('arrastar a barra para trás ou longe para a frente é pulo', () => {
    const c = new ReplayClock(); c.next([{ id: 'a', since: T }]);
    expect(c.next([{ id: 'a', since: T - 60 * MIN }])).toBe(true); expect(c.at).toBe(T - 60 * MIN);
    expect(c.next([{ id: 'a', since: T - 60 * MIN + LEAP + 1 }])).toBe(true);
    const d = new ReplayClock(); d.next([], { at: T });
    expect(d.next([], { at: T + 5 * MIN })).toBe(false); expect(d.next([], { at: T })).toBe(true); expect(d.next([], { at: T })).toBe(false);
  });
  it('depois de um quadro vazio, voltar ao começo do dia também é pulo', () => {
    const c = new ReplayClock(); c.next([{ id: 'a', since: T + 60 * MIN }]); c.next([]);
    expect(c.next([{ id: 'a', since: T }])).toBe(true); expect(c.at).toBe(T);
  });
  it('ao sair, esquece tudo', () => { const c = new ReplayClock(); c.next([{ id: 'a', since: T }]); c.reset(); expect(c.at).toBe(0); expect(c.next([{ id: 'a', since: T - 1 }])).toBe(true); });
  it('cada um vai para a sala que teria naquela hora, e a placa diz o projeto daquele dia', () => {
    const rooms = [{ id: 's1', name: 'Projeto A', role: 'project' as const }, { id: 's2', name: 'Projeto B', role: 'project' as const }, { id: 'r', name: 'Recepção', role: 'reception' as const }, { id: 'c', name: 'Copa', role: 'cafe' as const }];
    const who = (id: string, status: string, projectId: string) => ({ id, status, projectId, projectName: projectId.toUpperCase() });
    const p = new PastRooms();
    p.place(rooms, [who('a', 'working', 'velho'), who('b', 'shell', 'loja'), who('c', 'idle', 'loja'), who('d', 'waiting_user', 'velho')], new Map([['loja', 's1']]));
    expect(['a', 'b', 'c', 'd'].map((k) => p.of(k))).toEqual(['s2', 's1', 'c', 'r']);
    expect(p.tags.map((t) => [t.roomId, t.project, t.count, t.waiting])).toEqual([['s1', 'LOJA', 1, false], ['s2', 'VELHO', 1, false], ['r', undefined, 1, true], ['c', undefined, 1, false]]);
    // O quadro seguinte não troca ninguém de sala à toa; quadro vazio zera as placas.
    p.place(rooms, [who('a', 'working', 'velho')]); expect(p.of('a')).toBe('s2'); expect(p.of('b')).toBeUndefined();
    p.place(rooms, []); expect(p.tags.every((t) => !t.count && !t.waiting && !t.project)).toBe(true);
  });
  it('andar sem salas não manda ninguém para sala nenhuma', () => { const p = new PastRooms(); p.place([], [{ id: 'a', status: 'working', projectId: 'x' }]); expect(p.of('a')).toBeUndefined(); expect(p.tags).toEqual([]); });
});
