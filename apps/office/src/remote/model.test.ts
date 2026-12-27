import { describe, expect, it } from 'vitest';
import { countdown, deviceNames, parseDevices, parseInvite, parseStatus, pendingValid, reasonWords, safeTunnelUrl, secondsLeft, spacedCode } from './model.ts';

describe('acesso pelo celular: leitura das respostas da central', () => {
  it('só aceita endereço https de trycloudflare.com, sem caminho, porta ou usuário', () => {
    expect(safeTunnelUrl('https://teste-local-aioffice.trycloudflare.com')).toBe('https://teste-local-aioffice.trycloudflare.com');
    for (const bad of ['http://a.trycloudflare.com', 'https://a.trycloudflare.com/x', 'https://a.trycloudflare.com:8443', 'https://trycloudflare.com.evil.example',
      'https://x@a.trycloudflare.com', 'javascript:alert(1)', 'https://A.trycloudflare.com', '', 7, null]) {
      expect(safeTunnelUrl(bad)).toBeUndefined();
    }
  });

  it('lê o estado e nunca mostra endereço fora do estado aberto', () => {
    expect(parseStatus({ available: true, state: 'on', url: 'https://abc.trycloudflare.com' })).toEqual({ available: true, state: 'on', url: 'https://abc.trycloudflare.com' });
    expect(parseStatus({ available: true, state: 'starting', url: 'https://abc.trycloudflare.com' })).toEqual({ available: true, state: 'starting' });
    expect(parseStatus({ available: false, state: 'off', reason: 'cloudflared não encontrado.' })).toEqual({ available: false, state: 'off', reason: 'cloudflared não encontrado.' });
  });

  it('aberto com endereço estranho vira erro, e resposta torta vira desligado', () => {
    expect(parseStatus({ available: true, state: 'on', url: 'https://evil.example' }).state).toBe('error');
    expect(parseStatus('x')).toMatchObject({ available: false, state: 'off' });
    expect(parseStatus({ state: 'talvez' })).toMatchObject({ available: false, state: 'off' });
  });

  it('lê aparelhos e pedidos, e descarta o que veio incompleto', () => {
    const approval = { requestId: 'r1', actionHash: 'h1', kind: 'command', text: 'npm test', at: 5, expiresAt: 900 };
    const out = parseDevices({
      devices: [{ id: 'd1', level: 'command', created: 10 }, { id: 'd2', level: 'dono', created: 11 }, { id: 3 }],
      pending: [
        { id: 'p1', device: 'd1', expiresAt: 500, command: { agentId: 'a1', bind: { requestId: 'r1', actionHash: 'h1', decision: 'approve' } }, approval },
        { id: 'p2', device: 'd1', expiresAt: 500, command: { agentId: 'a1', bind: { actionHash: 'h1', decision: 'talvez' } } },
        { id: 'p3', device: 'd1', expiresAt: 500, command: { agentId: 'a1' } },
      ],
    });
    expect(out.devices).toEqual([{ id: 'd1', level: 'command', created: 10 }]);
    expect(out.pending).toHaveLength(1);
    expect(out.pending[0]).toMatchObject({ id: 'p1', device: 'd1', agentId: 'a1', decision: 'approve', actionHash: 'h1', approval: { text: 'npm test', kind: 'command' } });
    expect(parseDevices(null)).toEqual({ devices: [], pending: [] });
  });

  it('o pedido só vale no prazo e se a ação parada é a mesma que o aparelho viu', () => {
    const base = { id: 'p', device: 'd', agentId: 'a', decision: 'approve' as const, actionHash: 'h1', expiresAt: 100 };
    const approval = { requestId: 'r', actionHash: 'h1', kind: 'other' as const, text: 't', at: 0 };
    expect(pendingValid({ ...base, approval }, 50)).toBe(true);
    expect(pendingValid({ ...base, approval }, 100)).toBe(false);
    expect(pendingValid({ ...base, approval: { ...approval, actionHash: 'h2' } }, 50)).toBe(false);
    expect(pendingValid(base, 50)).toBe(false);
  });

  it('o código precisa ter 8 dígitos e preserva a opção de histórico quando marcada', () => {
    expect(parseInvite({ code: '01234567', expiresAt: 9 }, 'chat')).toEqual({ code: '01234567', expiresAt: 9, level: 'chat' });
    expect(parseInvite({ code: '01234567', expiresAt: 9 }, 'view', true)).toEqual({ code: '01234567', expiresAt: 9, level: 'view', history: true });
    expect(parseInvite({ code: '1234567', expiresAt: 9 }, 'chat')).toBeNull();
    expect(parseInvite({ code: 12345678, expiresAt: 9 }, 'chat')).toBeNull();
    expect(spacedCode('01234567')).toBe('0123 4567');
    expect(parseDevices({ devices: [{ id: 'd1', level: 'view', created: 10, history: true }] }).devices).toEqual([
      { id: 'd1', level: 'view', created: 10, history: true },
    ]);
  });

  it('conta o tempo que falta sem ficar negativo', () => {
    expect(secondsLeft(10_000, 4_100)).toBe(6);
    expect(secondsLeft(10_000, 20_000)).toBe(0);
    expect(countdown(125_000, 0)).toBe('2 min 05 s');
    expect(countdown(59_000, 0)).toBe('59 s');
  });

  it('dá nome aos aparelhos pela ordem de chegada', () => {
    const names = deviceNames([{ id: 'b', level: 'view', created: 20 }, { id: 'a', level: 'chat', created: 10 }]);
    expect(names.get('a')).toBe('Aparelho 1');
    expect(names.get('b')).toBe('Aparelho 2');
  });

  it('explica o motivo em palavras simples, com a saída certa para aplicativo e navegador', () => {
    expect(reasonWords('Entrada de aparelhos desligada.', true).detail).not.toContain('AIOFFICE_V3_REMOTE_PORT');
    expect(reasonWords('Entrada de aparelhos desligada.', false).detail).toContain('AIOFFICE_V3_REMOTE_PORT=auto');
    expect(reasonWords('cloudflared não encontrado.', true).title).toContain('cloudflared');
    expect(reasonWords('outra coisa', true).detail).toBe('outra coisa');
    expect(reasonWords(undefined, true).detail).toBe('A central não respondeu.');
  });
});
