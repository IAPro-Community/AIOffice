import { describe, expect, it } from 'vitest';
import { ALARM_MS, confettiRate, finished, kindOf, Moods, PARTY_MS, screenOf, shortName, SignalFeed, worthy, type Signals } from './signals.ts';

const agent = (o: Partial<Signals> = {}): Signals => ({ id: 'a', status: 'working', ...o });
const cmd = (seq: number, at: number, ok = true) => ({ seq, at, ok });

describe('sinais da central', () => {
  it('o que já estava lá na primeira leitura não anima', () => {
    const f = new SignalFeed(), l = [agent({ lastCommand: cmd(4, 100), githubEvent: { seq: 5, at: 100, kind: 'pr_opened' } })];
    expect(f.next(l)).toEqual([]); expect(f.next(l)).toEqual([]);
  });
  it('avisa uma vez cada mudança, mesmo depois de o sinal sumir', () => {
    const f = new SignalFeed(); f.next([agent()]);
    const git = { seq: 2, at: 50, kind: 'ci_failed' as const };
    expect(f.next([agent({ githubEvent: git })])).toEqual([{ id: 'a', kind: 'github', event: 'ci_failed' }]);
    f.next([agent()]);
    expect(f.next([agent({ githubEvent: git })])).toEqual([]);
  });
  it('só o comando que fez esperar vale comemoração; o tempo conta desde o comando anterior', () => {
    const f = new SignalFeed(); f.next([agent({ status: 'shell', since: 1000 })]);
    const [long] = f.next([agent({ status: 'shell', since: 1000, lastCommand: cmd(3, 21_000) })]);
    expect(long).toEqual({ id: 'a', kind: 'command', ok: true, ms: 20_000 }); expect(worthy(long as { ms: number })).toBe(true);
    const [quick] = f.next([agent({ lastCommand: cmd(5, 22_000, false) })]);
    expect(quick).toMatchObject({ ok: false, ms: 1000 }); expect(worthy(quick as { ms: number })).toBe(false);
  });
  it('quem sai da lista e volta começa do zero; central reiniciada não trava os avisos', () => {
    const f = new SignalFeed(); f.next([agent({ status: 'shell', since: 0, lastCommand: cmd(40, 10) })]); f.next([]);
    expect(f.next([agent({ lastCommand: cmd(41, 50_000) })])).toEqual([]);
    expect(f.next([agent({ lastCommand: cmd(2, 60_000) })])).toHaveLength(1);
  });
});

describe('festa e alarme', () => {
  it('PR, merge e release fazem festa por 12 s; push não faz nada', () => {
    const m = new Moods();
    expect(m.hear('s', 'push', 'a', 0)).toBeNull(); expect(m.at('s', 0)).toBeNull();
    for (const k of ['pr_opened', 'pr_merged', 'release'] as const) expect(m.hear('s', k, 'a', 0)).toBe('party');
    expect(m.at('s', PARTY_MS - 1)?.party?.kind).toBe('release'); expect(m.at('s', PARTY_MS)).toBeNull();
  });
  it('CI vermelho fica até ficar verde, ou por 10 minutos', () => {
    const m = new Moods();
    expect(m.hear('s', 'ci_passed', 'a', 0)).toBeNull();
    expect(m.hear('s', 'ci_failed', 'a', 0)).toBe('alarm'); expect(m.at('s', ALARM_MS - 1)?.alarm).toBeTruthy(); expect(m.at('s', ALARM_MS)).toBeNull();
    m.hear('s', 'ci_failed', 'a', 0); expect(m.hear('s', 'ci_passed', 'a', 10)).toBe('party');
    expect(m.at('s', 11)).toMatchObject({ alarm: null, party: { kind: 'ci_passed' } });
  });
  it('a festa cobre o alarme e ele volta; uma sala não mexe na outra', () => {
    const m = new Moods(); m.hear('s', 'ci_failed', 'a', 0); m.hear('s', 'pr_merged', 'a', 10);
    expect(m.at('s', 20)).toMatchObject({ party: { kind: 'pr_merged' }, alarm: { by: 'a' } });
    expect(m.at('s', 10 + PARTY_MS)).toMatchObject({ party: null, alarm: { by: 'a' } });
    expect(m.at('outra', 20)).toBeNull(); expect(m.rooms(20)).toEqual(['s']);
  });
  it('o papel picado começa forte e rareia no fim', () => {
    expect(confettiRate(0, 12_000, 20)).toBeGreaterThan(confettiRate(5000, 7000, 20)); expect(confettiRate(11_500, 500, 20)).toBeLessThan(confettiRate(5000, 7000, 20)); expect(confettiRate(12_000, 0, 20)).toBe(0);
  });
});

describe('tela e subagente', () => {
  it('a tela segue o trabalho de quem está na cadeira', () => {
    expect([screenOf('working', 'edit', true, 0), screenOf('working', 'read', true, 0), screenOf('working', undefined, true, 0), screenOf('shell', 'shell', true, 0), screenOf('shell', 'shell', true, 60_000)]).toEqual(['code', 'docs', 'code', 'terminal', 'progress']);
    expect(screenOf('working', 'edit', false, 0)).toBe('idle'); expect(screenOf('waiting_user', 'wait', false, 0)).toBe('alert');
  });
  it('só subagente que parou entrega; o nome não repete a palavra', () => {
    expect(finished({ parentId: 'p', status: 'done' })).toBe(true); expect(finished({ parentId: 'p', status: 'working' })).toBe(false); expect(finished({ status: 'done' })).toBe(false);
    expect(shortName({ parentId: 'p', name: 'Subagente · Core' })).toBe('Core'); expect(shortName({ name: 'Subagente · Core' })).toBe('Subagente · Core');
  });
});
describe('duração informada e ícones de teste e web', () => {
  it('comando em segundo plano comemora pela duração que a central informa', () => {
    const f = new SignalFeed(); f.next([agent({ status: 'working', lastCommand: cmd(1, 100) })]);
    const [n] = f.next([agent({ status: 'idle', lastCommand: { ...cmd(2, 90_000), durationMs: 75_000 } })]);
    expect(n).toMatchObject({ ok: true, ms: 75_000 }); expect(worthy(n as { ms: number })).toBe(true);
    const [q] = f.next([agent({ status: 'idle', lastCommand: { ...cmd(3, 95_000), durationMs: 900 } })]); expect(worthy(q as { ms: number })).toBe(false);
  });
  it('a frase separa testes e web do tipo geral', () => {
    expect(kindOf('shell', 'No terminal: Run unit tests')).toBe('test'); expect(kindOf('shell', 'No terminal: Rodando os testes da tela')).toBe('test');
    expect(kindOf('shell', 'No terminal: Show latest contest')).toBe('shell'); expect(kindOf('edit', 'Editando tests.ts')).toBe('edit');
    expect(kindOf('search', 'Pesquisando na web')).toBe('web'); expect(kindOf('read', 'Lendo uma página da web')).toBe('web'); expect(kindOf('read', 'Lendo web.ts')).toBe('read');
    expect(kindOf('tool', 'Usando browser')).toBe('web'); expect(kindOf(undefined)).toBeUndefined();
    expect(screenOf('working', 'search', true, 0, 'Pesquisando na web')).toBe('browser'); expect(screenOf('working', 'search', true, 0, 'Procurando nos arquivos')).toBe('search');
  });
});

describe('comando de teste, como a central vai mandar do Codex', () => {
  it('reconhece os comandos que a 2.4.7 reconhecia, sozinhos ou no meio de outros', () => {
    for (const c of ['npm test', 'npm run test:unit', 'pnpm vitest run', 'npx jest src/a.test.ts', 'python -m pytest -q', 'python3 -m unittest', 'go test ./...', 'cargo test', 'deno test', 'bun test', 'node --test', 'npx playwright test', 'vendor/bin/phpunit; phpunit', 'bundle exec rspec', 'cd app && npm test', '$ npm test', 'No terminal: npm test', "bash -lc 'npm test'"]) expect(kindOf('shell', c), c).toBe('test');
  });
  it('mexer em arquivo de teste ou instalar a ferramenta não conta', () => {
    for (const c of ['cat src/a.test.ts', 'ls tests', 'git add test', 'git commit -m "add tests"', 'npm install vitest', 'npm i -D jest', 'npx playwright install', 'NODE_ENV=test npm start', 'node test-utils.js', 'npm run build', 'Rodando comandos no terminal']) expect(kindOf('shell', c), c).toBe('shell');
  });
});
