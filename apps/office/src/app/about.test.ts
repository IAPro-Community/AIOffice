import { describe, expect, it, vi } from 'vitest';

vi.mock('./about.css', () => ({}));
const { aboutSource, aboutStatus, checkedWords, chipWords, desktopInfo, safeGithubUrl } = await import('./about.ts');

describe('bloco Sobre: botão da barra de cima', () => {
  it('mostra só o número da versão quando não há o que avisar', () => {
    for (const state of ['idle', 'checking', 'current', 'ahead', 'disabled', 'manual', 'outro']) expect(chipWords({ state }, '3.0.0')).toEqual({ label: 'v3.0.0', short: 'i', tone: 'off', news: false });
    expect(chipWords(null, '3.0.0').label).toBe('v3.0.0');
    expect(chipWords('available', '')).toEqual({ label: 'Sobre', short: 'i', tone: 'off', news: false });
  });

  it('avisa a versão nova e o andamento', () => {
    expect(chipWords({ state: 'available', latestVersion: '3.0.1' }, '3.0.0')).toEqual({ label: 'Nova versão 3.0.1', short: 'Nova', tone: 'new', news: true });
    expect(chipWords({ state: 'downloading', progress: 41.6 }, '3.0.0')).toEqual({ label: 'Baixando 42%', short: '42%', tone: 'busy', news: true });
    expect(chipWords({ state: 'downloading', progress: 900 }, '3.0.0').label).toBe('Baixando 100%');
    expect(chipWords({ state: 'downloaded', latestVersion: '3.0.1' }, '3.0.0')).toEqual({ label: 'Instalar a 3.0.1', short: 'Nova', tone: 'new', news: true });
    expect(chipWords({ state: 'installing' }, '3.0.0')).toMatchObject({ tone: 'busy', news: true });
    expect(chipWords({ state: 'error', message: 'x' }, '3.0.0')).toEqual({ label: 'Atualização falhou', short: '!', tone: 'warn', news: true });
  });

  it('não repete texto estranho no lugar da versão', () => {
    expect(chipWords({ state: 'available', latestVersion: '<b>x</b>' }, '3.0.0').label).toBe('Nova versão');
    expect(chipWords({ state: 'downloaded', latestVersion: 7 }, '3.0.0').label).toBe('Instalar a versão nova');
  });
});

describe('bloco Sobre: situação da atualização', () => {
  it('tem texto para todos os estados do aplicativo', () => {
    for (const state of ['idle', 'checking', 'current', 'ahead', 'available', 'downloading', 'downloaded', 'installing', 'error', 'disabled', 'manual']) {
      expect(aboutStatus({ state }).text.length, state).toBeGreaterThan(10);
    }
    expect(aboutStatus(null)).toMatchObject({ tone: 'off', action: null });
    expect(aboutStatus({ state: 'inventado' })).toMatchObject({ tone: 'off', action: null });
  });

  it('oferece verificar quando está parado ou em dia', () => {
    expect(aboutStatus({ state: 'idle' })).toMatchObject({ tone: 'off', action: 'Verificar agora' });
    expect(aboutStatus({ state: 'current', latestVersion: '3.0.0' })).toMatchObject({ tone: 'ok', text: 'Você está na versão mais recente (3.0.0).', action: 'Verificar agora' });
    expect(aboutStatus({ state: 'ahead', currentVersion: '3.1.0', latestVersion: '3.0.0' }).text).toBe('Esta cópia (3.1.0) está à frente da última versão publicada (3.0.0).');
  });

  it('versão nova: o botão baixa, depois instala, sempre com confirmação do aplicativo', () => {
    expect(aboutStatus({ state: 'available', latestVersion: '3.0.1' })).toMatchObject({ tone: 'new', action: 'Baixar a versão 3.0.1' });
    expect(aboutStatus({ state: 'available', latestVersion: '3.0.1' }).text).toContain('sem você confirmar');
    expect(aboutStatus({ state: 'downloaded', latestVersion: '3.0.1' })).toMatchObject({ tone: 'new', action: 'Instalar agora' });
  });

  it('não oferece botão enquanto trabalha', () => {
    expect(aboutStatus({ state: 'checking' })).toMatchObject({ tone: 'busy', action: null });
    expect(aboutStatus({ state: 'downloading', latestVersion: '3.0.1', progress: 41.6 })).toMatchObject({ tone: 'busy', action: null, text: 'Baixando a versão 3.0.1: 42%. Você pode continuar usando.' });
    expect(aboutStatus({ state: 'downloading', progress: Number.NaN }).text).toContain('0%');
    expect(aboutStatus({ state: 'installing' })).toMatchObject({ tone: 'busy', action: null });
  });

  it('erro diz o que houve, que a versão instalada continua e deixa tentar de novo', () => {
    const status = aboutStatus({ state: 'error', message: 'Falha no download ou na validação da atualização.' });
    expect(status).toMatchObject({ tone: 'warn', action: 'Tentar de novo' });
    expect(status.text).toContain('Falha no download');
    expect(status.text).toContain('continua funcionando');
    expect(aboutStatus({ state: 'error', message: 7 }).text).toContain('Não foi possível atualizar.');
  });

  it('cópia sem atualização própria não mostra botão que não funciona', () => {
    expect(aboutStatus({ state: 'manual', message: 'x' })).toMatchObject({ tone: 'off', action: null });
    expect(aboutStatus({ state: 'disabled', message: 'As atualizações automáticas foram desativadas nas configurações.' })).toMatchObject({ action: null, text: 'As atualizações automáticas foram desativadas nas configurações.' });
  });

  it('não repete texto estranho no lugar da versão nem link de fora do GitHub', () => {
    expect(aboutStatus({ state: 'available', latestVersion: '<b>x</b>' })).toMatchObject({ action: 'Baixar a versão nova' });
    expect(aboutStatus({ state: 'current', latestVersion: '3.0.0', releaseUrl: 'https://github.com/IAPro-Community/AIOffice/releases/tag/v3.0.0' }).releaseUrl).toBe('https://github.com/IAPro-Community/AIOffice/releases/tag/v3.0.0');
    expect(aboutStatus({ state: 'current', releaseUrl: 'https://exemplo.com/x' }).releaseUrl).toBeUndefined();
    expect(safeGithubUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeGithubUrl('https://github.com.exemplo.com/x')).toBeUndefined();
    expect(safeGithubUrl('https://github.com/a/b" onclick="x')).toBeUndefined();
    expect(safeGithubUrl(7)).toBeUndefined();
  });
});

describe('bloco Sobre: dados do aplicativo', () => {
  it('lê versão, sistema e o jeito de atualizar desta cópia', () => {
    expect(desktopInfo({ version: '3.0.0', platform: 'linux', updateMode: 'linux-portable' })).toMatchObject({ version: '3.0.0', system: 'Linux' });
    expect(desktopInfo({ version: '3.0.0', platform: 'linux', updateMode: 'linux-portable' })?.how).toContain('.anterior');
    expect(desktopInfo({ version: '3.0.0', platform: 'linux', updateMode: 'linux-deb' })?.how).toContain('senha');
    expect(desktopInfo({ version: '3.0.0', platform: 'win32', updateMode: 'github-installer' })?.system).toBe('Windows');
  });

  it('aplicativo antigo ou resposta estranha não quebra', () => {
    expect(desktopInfo({ version: '3.0.0', platform: 'haiku' })).toEqual({ version: '3.0.0', system: '', how: '' });
    expect(desktopInfo({ version: '<x>' })).toBeNull();
    expect(desktopInfo('3.0.0')).toBeNull();
    expect(desktopInfo(null)).toBeNull();
  });

  it('diz há quanto tempo verificou', () => {
    const now = 1_000_000_000;
    expect(checkedWords(null, now)).toBe('');
    expect(checkedWords(now - 20_000, now)).toBe('Verificado agora há pouco.');
    expect(checkedWords(now - 5 * 60_000, now)).toBe('Verificado há 5 min.');
    expect(checkedWords(now - 3 * 3_600_000, now)).toBe('Verificado há 3 h.');
    expect(checkedWords(now - 30 * 3_600_000, now)).toBe('Verificado há mais de um dia.');
  });
});

describe('bloco Sobre: uma leitura só para a barra de cima e para a aba Sobre', () => {
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
  function bridge() {
    let listener: (state: unknown) => void = () => undefined;
    let state: unknown = { state: 'idle' };
    let finish: () => void = () => undefined;
    const calls = { status: 0, state: 0, check: [] as unknown[] };
    return {
      calls,
      emit(next: unknown) { state = next; listener(next); },
      finishCheck() { finish(); },
      desktop: {
        getStatus: async () => { calls.status += 1; return { version: '3.0.0', platform: 'linux', updateMode: 'linux-portable' }; },
        getUpdateState: async () => { calls.state += 1; return state; },
        onUpdateState: (fn: (state: unknown) => void) => { listener = fn; return () => undefined; },
        checkForUpdates: (options: unknown) => { calls.check.push(options); return new Promise<void>((resolve) => { finish = resolve; }); },
      },
    };
  }

  it('lê a versão e a situação do aplicativo e avisa a cada novidade, nunca dentro da chamada', async () => {
    const b = bridge();
    let changes = 0;
    const source = aboutSource({ link: 'hub', hubVersion: '3.0.0', desktop: b.desktop as never }, () => { changes += 1; });
    expect(changes).toBe(0);
    expect(source.model()).toMatchObject({ link: 'hub', hubVersion: '3.0.0', hasDesktop: true, canUpdate: true, info: null, update: null, asking: false });
    await tick();
    expect(changes).toBe(2);
    expect(source.model()).toMatchObject({ info: { version: '3.0.0', system: 'Linux' }, update: { state: 'idle' }, checkedAt: null });

    b.emit({ state: 'checking' });
    b.emit({ state: 'available', latestVersion: '3.0.1' });
    expect(source.model().update).toEqual({ state: 'available', latestVersion: '3.0.1' });
    expect(typeof source.model().checkedAt).toBe('number');
    expect(aboutStatus(source.model().update).action).toBe('Baixar a versão 3.0.1');
  });

  it('pede a verificação uma vez só, em silêncio, e destrava quando o aplicativo responde', async () => {
    const b = bridge();
    const source = aboutSource({ link: 'hub', desktop: b.desktop as never }, () => undefined);
    source.ask();
    source.ask();
    expect(b.calls.check).toEqual([{ quiet: true }]);
    expect(source.model().asking).toBe(true);
    b.finishCheck();
    await tick();
    expect(source.model().asking).toBe(false);
  });

  it('pergunta de novo ao aplicativo quando a aba abre', async () => {
    const b = bridge();
    const source = aboutSource({ link: 'hub', desktop: b.desktop as never }, () => undefined);
    await tick();
    source.refresh();
    await tick();
    expect(b.calls).toMatchObject({ status: 2, state: 2 });
  });

  it('no navegador ou em aplicativo antigo não oferece atualizar', () => {
    expect(aboutSource({ link: 'local', desktop: null }, () => undefined).model()).toMatchObject({ hasDesktop: false, canUpdate: false, hubVersion: '' });
    const old = aboutSource({ link: 'hub', hubVersion: '<b>', desktop: { getStatus: async () => ({ version: '3.0.0' }) } as never }, () => undefined);
    expect(old.model()).toMatchObject({ hasDesktop: true, canUpdate: false, hubVersion: '' });
    old.ask();
    expect(old.model().asking).toBe(false);
  });
});
