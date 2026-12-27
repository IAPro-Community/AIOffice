import { describe, expect, it } from 'vitest';
import { GROUP_OF, loudness, MAX_PER_SECOND, MIN_GAP, readSound, SOUND_PREFS, SoundCues, SoundGate, StatusBell, type Scene, type SoundKind } from './sound.ts';

const on = (patch: Partial<typeof SOUND_PREFS> = {}): SoundGate => { const s = new SoundGate(); s.configure(true, { ...SOUND_PREFS, ...patch }); return s; };
const empty: Scene = { lifts: [], typing: [], rallies: [], arcades: [], near: 1 };

describe('o que pode tocar', () => {
  it('nada toca até ligar', () => {
    const s = new SoundGate();
    expect(s.decide('chime', 0)).toBeNull();
    s.configure(true, SOUND_PREFS); expect(s.decide('chime', 0)).not.toBeNull();
    s.configure(false, SOUND_PREFS); expect(s.decide('chime', 10_000)).toBeNull();
  });
  it('categoria desligada fica quieta', () => {
    const s = on({ keys: false, social: false });
    expect((['keys', 'pingpong', 'table', 'arcade', 'elevator', 'chime'] as SoundKind[]).map((k) => s.decide(k, 0) !== null)).toEqual([false, false, false, false, true, true]);
    expect(on({ alerts: false }).decide('pop', 0)).toBeNull();
    for (const k of Object.keys(GROUP_OF) as SoundKind[]) expect(SOUND_PREFS[GROUP_OF[k]]).toBe(true);
  });
  it('volume zero emudece e a distância abaixa', () => {
    expect([0, 0.5, 1, 2].map(loudness)).toEqual([0, 0.25, 1, 1]);
    expect(on({ volume: 0 }).decide('chime', 0)).toBeNull();
    expect(on({ volume: 1 }).decide('elevator', 0, { gain: 0.5 })).toBeCloseTo(0.5);
    expect(on({ volume: 1 }).decide('keys', 0, { gain: 7 })).toBe(1);
    expect(on({ volume: 1 }).decide('keys', 0, { gain: 0 })).toBeNull();
  });
  it('cada canal espera a sua vez', () => {
    const s = on();
    expect(s.decide('keys', 1000)).not.toBeNull();
    expect(s.decide('keys', 1000 + MIN_GAP.keys - 1)).toBeNull();
    expect(s.decide('keys', 1000 + MIN_GAP.keys)).not.toBeNull();
    expect(s.decide('chime', 5000)).not.toBeNull();
    expect(s.decide('pop', 5500)).toBeNull();
    expect(s.decide('pingpong', 9000)).not.toBeNull();
    expect(s.decide('table', 9050)).toBeNull();
    expect(s.decide('elevator', 9050)).not.toBeNull();
  });
  it('há um teto por segundo, e o sino sempre passa', () => {
    const s = on(); let n = 0;
    for (let t = 0; t < 1000; t += 10) for (const k of ['keys', 'elevator', 'pingpong', 'arcade'] as SoundKind[]) if (s.decide(k, t) !== null) n++;
    expect(n).toBeLessThanOrEqual(MAX_PER_SECOND);
    expect(s.decide('chime', 999)).not.toBeNull();
    expect(s.decide('elevator', 2600)).not.toBeNull();
  });
  it('com a aba escondida só o sino, e o recusado não gasta a vez', () => {
    const s = on();
    for (const k of ['pop', 'keys', 'elevator'] as SoundKind[]) expect(s.decide(k, 0, { hidden: true })).toBeNull();
    expect(s.decide('pop', 10)).not.toBeNull();
    expect(on().decide('chime', 0, { hidden: true })).not.toBeNull();
  });
  it('preferência estragada volta ao padrão', () => {
    expect(readSound(undefined)).toEqual(SOUND_PREFS);
    expect(readSound({ volume: 0.3, keys: false, social: 'sim' })).toEqual({ ...SOUND_PREFS, volume: 0.3, keys: false });
    expect([readSound({ volume: NaN }).volume, readSound({ volume: 9 }).volume]).toEqual([SOUND_PREFS.volume, 1]);
  });
});

describe('avisos', () => {
  it('toca na mudança, nunca na primeira leitura nem na volta de quem sumiu', () => {
    const b = new StatusBell();
    expect(b.next([{ id: 'a', status: 'waiting_user' }, { id: 'b', status: 'working' }])).toBeNull();
    expect(b.next([{ id: 'a', status: 'waiting_user' }, { id: 'b', status: 'waiting_user' }])).toBe('chime');
    expect(b.next([])).toBeNull();
    expect(b.next([{ id: 'b', status: 'waiting_user' }])).toBeNull();
  });
  it('tarefa concluída dá o estalo, e o pedido de ajuda ganha dele', () => {
    const b = new StatusBell();
    b.next([{ id: 'a', status: 'working' }, { id: 'b', status: 'working' }, { id: 'c', status: 'idle' }]);
    expect(b.next([{ id: 'a', status: 'idle' }, { id: 'b', status: 'working' }, { id: 'c', status: 'working' }])).toBe('pop');
    expect(b.next([{ id: 'a', status: 'idle' }, { id: 'b', status: 'done' }, { id: 'c', status: 'waiting_user' }])).toBe('chime');
    expect(b.next([{ id: 'a', status: 'working' }, { id: 'b', status: 'idle' }, { id: 'c', status: 'working' }])).toBeNull();
  });
});

describe('ambiente', () => {
  it('o elevador toca uma vez a cada abertura, mais baixo fora da vista', () => {
    const c = new SoundCues(() => 0.5), lift = (seen: boolean): Scene => ({ ...empty, lifts: [{ id: 'e', x: 1, seen }] });
    expect(c.next(0, lift(true))).toEqual([{ kind: 'elevator', gain: 1, pan: 0.7 }]);
    expect(c.next(16, lift(true))).toEqual([]);
    expect(c.next(32, empty)).toEqual([]);
    expect(c.next(48, lift(false))[0]).toMatchObject({ gain: 0.5 });
  });
  it('mais gente digitando, mais rajadas', () => {
    const run = (n: number): number => { let i = 0; const c = new SoundCues(() => (i = (i * 7 + 3) % 11) / 11), s = { ...empty, typing: Array.from({ length: n }, () => ({ x: 0 })) }; let k = 0; for (let t = 0; t < 60_000; t += 50) k += c.next(t, s).length; return k; };
    expect(run(0)).toBe(0);
    expect(run(1)).toBeGreaterThan(10);
    expect(run(6)).toBeGreaterThan(run(1));
  });
  it('pingue-pongue alterna raquete e mesa', () => {
    const c = new SoundCues(), s = { ...empty, rallies: [{ id: 'm', x: 0 }] }, got: string[] = [];
    for (let t = 0; t < 2800; t += 50) got.push(...c.next(t, s).map((q) => q.kind));
    expect(got).toEqual(['table', 'pingpong', 'table', 'pingpong', 'table']);
  });
  it('com jogo de verdade, o som segue a bolinha e cala entre os pontos', () => {
    const c = new SoundCues(() => 1), hear = (beat: number, table = false): string[] => c.next(0, { lifts: [], typing: [], arcades: [], near: 1, rallies: [{ id: 'm', x: 0, beat, table }] }).map((q) => q.kind);
    expect([hear(0), hear(1), hear(1), hear(2, true), hear(3), hear(0), hear(0), hear(1)]).toEqual([[], ['pingpong'], [], ['table'], ['pingpong'], [], [], ['pingpong']]);
  });
});
