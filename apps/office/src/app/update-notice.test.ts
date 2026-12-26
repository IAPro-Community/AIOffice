import { describe, expect, it, vi } from 'vitest';

vi.mock('./update-notice.css', () => ({}));
const { updateWords } = await import('./update-notice.ts');

describe('aviso de atualização', () => {
  it('fica calado quando não há o que avisar', () => {
    for (const state of ['idle', 'checking', 'current', 'ahead', 'disabled', 'manual', 'outro']) expect(updateWords({ state })).toBeNull();
    expect(updateWords(null)).toBeNull();
    expect(updateWords('available')).toBeNull();
  });

  it('avisa a versão nova e pede o toque', () => {
    expect(updateWords({ state: 'available', latestVersion: '3.0.1' })).toMatchObject({ label: 'Versão 3.0.1 disponível', action: true, tone: 'info' });
    expect(updateWords({ state: 'downloaded', latestVersion: '3.0.1' })).toMatchObject({ label: 'Versão 3.0.1 pronta para instalar', action: true });
  });

  it('mostra o andamento do download sem pedir toque', () => {
    expect(updateWords({ state: 'downloading', progress: 41.6 })).toMatchObject({ label: 'Baixando a atualização: 42%', action: false, tone: 'busy' });
    expect(updateWords({ state: 'downloading', progress: Number.NaN })?.label).toBe('Baixando a atualização: 0%');
    expect(updateWords({ state: 'downloading', progress: 900 })?.label).toBe('Baixando a atualização: 100%');
  });

  it('não repete texto estranho no lugar da versão', () => {
    expect(updateWords({ state: 'available', latestVersion: '<b>x</b>' })?.label).toBe('Versão nova disponível');
    expect(updateWords({ state: 'available', latestVersion: 7 })?.label).toBe('Versão nova disponível');
  });

  it('erro diz que a versão instalada continua valendo', () => {
    const words = updateWords({ state: 'error', message: 'Falha no download.' });
    expect(words).toMatchObject({ tone: 'warn', action: true });
    expect(words?.title).toContain('Falha no download.');
    expect(words?.title).toContain('continua funcionando');
  });
});
