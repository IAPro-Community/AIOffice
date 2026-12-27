import { describe, expect, it, vi } from 'vitest';
import {
  createChromeExtensionController,
  parseChromeExtensionState,
  summarizeExtensionConnection,
} from './settings-extension.ts';

describe('settings-extension (A11)', () => {
  it('mostra aviso claro fora do aplicativo e quando a ponte ainda não existe', () => {
    const browserCtrl = createChromeExtensionController({ desktop: null, onChange: vi.fn() });
    const browserSummary = summarizeExtensionConnection(browserCtrl.state(), 'hub');
    expect(browserSummary.tone).toBe('info');
    expect(browserSummary.headline).toContain('navegador');
    expect(browserSummary.canRepair).toBe(false);

    const oldDesktopCtrl = createChromeExtensionController({ desktop: { getStatus: vi.fn() }, onChange: vi.fn() });
    const oldSummary = summarizeExtensionConnection(oldDesktopCtrl.state(), 'hub');
    expect(oldDesktopCtrl.state().inDesktopApp).toBe(true);
    expect(oldDesktopCtrl.state().bridgeAvailable).toBe(false);
    expect(oldSummary.headline).toContain('indisponível');
  });

  it('consulta estado da ligação, escuta eventos e permite configurar/reparar quando a ponte existe', async () => {
    let pushed: ((s: unknown) => void) | undefined;
    const getChromeExtensionState = vi.fn(async () => ({
      state: 'missing',
      hostInstalled: false,
      connected: false,
      canRepair: true,
    }));
    const repairChromeExtensionHost = vi.fn(async () => ({
      ok: true,
      state: { state: 'ready', hostInstalled: true, connected: false, canRepair: false },
    }));
    const onChromeExtensionState = vi.fn((fn: (s: unknown) => void) => {
      pushed = fn;
      return () => {
        pushed = undefined;
      };
    });

    const onChange = vi.fn();
    const ctrl = createChromeExtensionController({
      desktop: { getChromeExtensionState, repairChromeExtensionHost, onChromeExtensionState },
      onChange,
    });

    await ctrl.load();
    expect(getChromeExtensionState).toHaveBeenCalledTimes(1);
    let summary = summarizeExtensionConnection(ctrl.state(), 'hub');
    expect(summary.tone).toBe('warn');
    expect(summary.canRepair).toBe(true);

    await ctrl.repair();
    expect(repairChromeExtensionHost).toHaveBeenCalledTimes(1);
    summary = summarizeExtensionConnection(ctrl.state(), 'hub');
    expect(summary.tone).toBe('ok');
    expect(summary.headline).toContain('pronto');
    expect(ctrl.state().notice).toContain('configurado');

    const emitState = pushed as ((s: unknown) => void) | undefined;
    emitState?.({ state: 'connected', hostInstalled: true, connected: true });
    summary = summarizeExtensionConnection(ctrl.state(), 'hub');
    expect(summary.tone).toBe('ok');
    expect(summary.headline).toContain('ligada');

    ctrl.dispose();
    expect(pushed).toBeUndefined();
  });

  it('normaliza payload parcial sem inventar campos inválidos', () => {
    expect(parseChromeExtensionState(null)).toBeNull();
    expect(parseChromeExtensionState({ connected: true })).toEqual({ state: 'connected', connected: true });
    expect(parseChromeExtensionState({ supported: false })).toEqual({ state: 'unsupported', supported: false });
    expect(parseChromeExtensionState({ hostInstalled: true })).toEqual({ state: 'ready', hostInstalled: true });
  });
});
