import { describe, expect, it } from 'vitest';
import { INPUT_CHUNK, clampSize, createInputQueue, folderName, isAbsoluteFolder, parsePtyList, readFolders, rememberFolder, tabTitle } from './model.ts';

describe('terminal: o que a central manda', () => {
  it('lê a lista e ignora linha torta', () => {
    const { status, ptys } = parsePtyList({ status: { enabled: true }, ptys: [{ id: 'a-1', cwd: '/p', cols: 90, rows: 20, startedAt: 5, agentId: 'x' }, { id: '../x', cwd: '/p' }, null, { id: 'b', cwd: 3 }] });
    expect(status).toEqual({ enabled: true });
    expect(ptys).toEqual([{ id: 'a-1', cwd: '/p', cols: 90, rows: 20, startedAt: 5, agentId: 'x' }]);
  });

  it('resposta estranha vira desligado', () => {
    expect(parsePtyList('x')).toEqual({ status: { enabled: false }, ptys: [] });
    expect(parsePtyList({ status: { enabled: 'sim', reason: 'Terminal desligado.' } }).status).toEqual({ enabled: false, reason: 'Terminal desligado.' });
  });
});

describe('terminal: pastas e nomes', () => {
  it('reconhece caminho inteiro nos três sistemas', () => {
    for (const ok of ['/home/ana/projeto', 'C:\\Users\\Ana\\projeto', 'c:/projeto', '\\\\servidor\\pasta']) expect(isAbsoluteFolder(ok), ok).toBe(true);
    for (const no of ['', 'projeto', './projeto', '~/projeto', 'C:projeto', '/a\nb']) expect(isAbsoluteFolder(no), no).toBe(false);
  });

  it('chama a pasta pelo último pedaço', () => {
    expect(folderName('/home/ana/loja/')).toBe('loja');
    expect(folderName('C:\\Users\\Ana\\site')).toBe('site');
  });

  it('aba leva o nome do agente quando a central sabe quem é', () => {
    const info = { id: 'a', cwd: '/home/ana/loja', cols: 100, rows: 30, startedAt: 1 };
    expect(tabTitle(info)).toBe('loja');
    expect(tabTitle(info, 'Lia')).toBe('Lia');
    expect(tabTitle({ ...info, exitedAt: 9 })).toBe('loja (encerrado)');
  });

  it('guarda as pastas sem repetir, a mais recente primeiro', () => {
    expect(rememberFolder(['/a', '/b'], '/b')).toEqual(['/b', '/a']);
    expect(rememberFolder(['/a'], 'relativa')).toEqual(['/a']);
    expect(rememberFolder(Array.from({ length: 12 }, (_, i) => `/p${i}`), '/novo')).toHaveLength(8);
    expect(readFolders('["/a", 3, "x", "/b"]')).toEqual(['/a', '/b']);
    expect(readFolders('{')).toEqual([]);
  });

  it('tamanho fica dentro do que a central aceita', () => {
    expect(clampSize(5, 500)).toEqual({ cols: 20, rows: 200 });
    expect(clampSize(Number.NaN, 24.9)).toEqual({ cols: 100, rows: 24 });
  });
});

describe('terminal: fila de teclas', () => {
  const tick = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));

  it('envia na ordem e junta o que chegou durante o envio', async () => {
    const got: string[] = [];
    let release: (() => void) | undefined;
    const queue = createInputQueue((data) => new Promise<void>((ok) => { got.push(data); release = ok; }), () => undefined);
    queue.push('a');
    queue.push('b');
    queue.push('c');
    await tick();
    expect(got).toEqual(['a']);
    release?.();
    await tick();
    expect(got).toEqual(['a', 'bc']);
  });

  it('colagem grande vai em partes', async () => {
    const got: number[] = [];
    const queue = createInputQueue(async (data) => { got.push(data.length); }, () => undefined);
    queue.push('x'.repeat(INPUT_CHUNK + 10));
    await tick();
    expect(got).toEqual([INPUT_CHUNK, 10]);
  });

  it('falha descarta o resto e avisa uma vez', async () => {
    const errors: unknown[] = [];
    const got: string[] = [];
    let fail = true;
    const queue = createInputQueue(async (data) => { got.push(data); if (fail) throw new Error('caiu'); }, (e) => errors.push(e));
    queue.push('a');
    queue.push('b');
    await tick();
    expect(got).toEqual(['a']);
    expect(errors).toHaveLength(1);
    fail = false;
    queue.push('c');
    await tick();
    expect(got).toEqual(['a', 'c']);
  });

  it('colagem absurda é recusada inteira', async () => {
    const errors: unknown[] = [];
    const got: string[] = [];
    const queue = createInputQueue(async (data) => { got.push(data); }, (e) => errors.push(e));
    queue.push('x'.repeat(300_000));
    await tick();
    expect(got).toEqual([]);
    expect(errors).toHaveLength(1);
  });
});
