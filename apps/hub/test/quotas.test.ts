import assert from 'node:assert/strict';
import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { QuotaAccount, QuotasResponse } from '@aioffice3/protocol';
import {
  QUOTA_STALE_MS, claudeWindows, createQuotas, demoQuotas, lastCodexReading, readingFromClaudeJson, readingFromCodexLimits, settle, toEpochMs,
} from '../src/quotas.ts';
import { startHub, tempDir } from './helpers.ts';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const base = { id: 'q_x', provider: 'claude-code', label: 'Claude' };

/** Tudo aqui é inventado: nenhum dado de conta real entra nos testes. */
const SECRET_MAIL = 'pessoa@exemplo.test';
const SECRET_UUID = '11111111-2222-3333-4444-555555555555';

function claudeJson(fetchedAtMs: number, utilization: Record<string, unknown>): string {
  return JSON.stringify({
    oauthAccount: { emailAddress: SECRET_MAIL, accountUuid: SECRET_UUID, planDisplayName: 'Plano de teste' },
    cachedUsageUtilization: { fetchedAtMs, accountUuid: SECRET_UUID, utilization },
  });
}

const codexLine = (timestamp: number, rateLimits: unknown): string =>
  JSON.stringify({ timestamp: new Date(timestamp).toISOString(), type: 'event_msg', payload: { type: 'token_count', info: null, rate_limits: rateLimits } });

test('datas: ISO, milissegundos e segundos viram milissegundos', () => {
  assert.equal(toEpochMs('2027-01-15T08:00:00.000Z'), NOW);
  assert.equal(toEpochMs(NOW), NOW);
  assert.equal(toEpochMs(NOW / 1000), NOW);
  assert.equal(toEpochMs(String(NOW / 1000)), NOW);
  assert.equal(toEpochMs('nada'), undefined);
  assert.equal(toEpochMs(0), undefined);
});

test('Claude Code: janela sem número não vira 0%', () => {
  const windows = claudeWindows({
    five_hour: null,
    seven_day: { utilization: 41.26, resets_at: '2027-01-18T08:00:00.000Z' },
    seven_day_opus: null,
    seven_day_sonnet: { utilization: 130 },
    outra_coisa: { utilization: 5 },
  });
  assert.deepEqual(windows, [
    { kind: 'week', usedPercent: 41.3, resetsAt: NOW + 72 * HOUR },
    { kind: 'week_sonnet', usedPercent: 100 },
  ]);
});

test('Claude Code: do arquivo só saem números, plano e a chave interna', () => {
  const reading = readingFromClaudeJson(JSON.parse(claudeJson(NOW - 60_000, { five_hour: { utilization: 12, resets_at: (NOW + HOUR) / 1000 } })), NOW);
  assert.deepEqual(reading, { readAt: NOW - 60_000, windows: [{ kind: 'session', usedPercent: 12, resetsAt: NOW + HOUR }], plan: 'Plano de teste', key: SECRET_UUID });
  assert.equal(readingFromClaudeJson({ oauthAccount: {} }, NOW), undefined);
  assert.equal(readingFromClaudeJson('texto', NOW), undefined);
});

test('Codex: só a cota padrão, 300 min é a sessão e 10080 min é a semana', () => {
  const limits = {
    limit_id: 'codex', plan_type: 'plus',
    primary: { used_percent: 37.5, window_minutes: 300, resets_at: (NOW + HOUR) / 1000 },
    secondary: { used_percent: 80, window_minutes: 10080, resets_at: (NOW + 50 * HOUR) / 1000 },
  };
  assert.deepEqual(readingFromCodexLimits(limits, NOW), {
    readAt: NOW, plan: 'Plus',
    windows: [{ kind: 'session', usedPercent: 37.5, resetsAt: NOW + HOUR }, { kind: 'week', usedPercent: 80, resetsAt: NOW + 50 * HOUR }],
  });
  assert.equal(readingFromCodexLimits({ ...limits, limit_id: 'codex_outro_modelo' }, NOW), undefined);
  assert.equal(readingFromCodexLimits({ primary: { used_percent: 5, window_minutes: 60 } }, NOW), undefined);
  assert.deepEqual(readingFromCodexLimits({ primary: null, secondary: null, rate_limit_reached_type: 'usage_limit' }, NOW), { readAt: NOW, windows: [], exhausted: true });
});

test('Codex: vale a última linha boa, mesmo com o começo do pedaço cortado', () => {
  const good = { primary: { used_percent: 10, window_minutes: 300 } };
  const newer = { primary: { used_percent: 22, window_minutes: 300 } };
  const chunk = [
    'ts":"cortada","payload":{"rate_limits":{"primary":{"used_percent":99,"window_minutes":300}}}}',
    codexLine(NOW - 2 * HOUR, good),
    '{"type":"response_item","payload":{"text":"sem números aqui"}}',
    codexLine(NOW - HOUR, newer),
    codexLine(NOW - 60_000, { limit_id: 'codex_outro_modelo', primary: { used_percent: 1, window_minutes: 300 } }),
    '{"type":"event_msg","payload":{"type":"token_count","rate_limits":',
  ].join('\n');
  assert.deepEqual(lastCodexReading(chunk, NOW), { readAt: NOW - HOUR, windows: [{ kind: 'session', usedPercent: 22 }] });
  assert.equal(lastCodexReading('{"type":"x"}\n{"type":"y"}', NOW), undefined);
});

test('junção: cada janela vem da leitura mais nova; janela já reiniciada sai', () => {
  const account = settle(base, [
    { readAt: NOW - 20 * 60_000, plan: 'Plano', windows: [{ kind: 'session', usedPercent: 50, resetsAt: NOW - 1 }, { kind: 'week', usedPercent: 30, resetsAt: NOW + HOUR }, { kind: 'week_opus', usedPercent: 9 }] },
    { readAt: NOW - 60_000, windows: [{ kind: 'week', usedPercent: 33, resetsAt: NOW + HOUR }] },
  ], NOW);
  assert.deepEqual(account, {
    ...base, plan: 'Plano', state: 'ok', readAt: NOW - 60_000,
    windows: [{ kind: 'week', usedPercent: 33, resetsAt: NOW + HOUR }, { kind: 'week_opus', usedPercent: 9 }],
  });
});

test('uma sessão renovada não recupera o esgotamento antigo de outra fonte', () => {
  const account = settle(base, [
    { readAt: NOW - HOUR, windows: [{ kind: 'session', usedPercent: 100 }, { kind: 'week', usedPercent: 25 }] },
    { readAt: NOW - 1000, windows: [{ kind: 'session', usedPercent: 98, resetsAt: NOW }] },
  ], NOW);
  assert.deepEqual(account?.windows, [{ kind: 'week', usedPercent: 25 }]);
  assert.equal(account?.exhausted, undefined);
  assert.equal(account?.state, 'stale');
  assert.equal(account?.readAt, NOW - HOUR);
});

test('Claude: esgotar Opus ou Sonnet não esgota a conta', () => {
  for (const model of ['opus', 'sonnet']) {
    const windows = claudeWindows({ seven_day: { utilization: 40 }, ['seven_day_' + model]: { utilization: 100 } });
    const account = settle(base, [{ readAt: NOW, windows }], NOW);
    assert.equal(account?.exhausted, undefined);
    assert.deepEqual(account?.windows, [{ kind: 'week', usedPercent: 40 }, { kind: 'week_' + model, usedPercent: 100 }]);
  }
});

test('uso de 99,99% não vira esgotamento por arredondamento', () => {
  const windows = claudeWindows({ five_hour: { utilization: 99.99 } });
  const account = settle(base, [{ readAt: NOW, windows }], NOW);
  assert.equal(account?.exhausted, undefined);
  assert.ok(windows[0] && windows[0].usedPercent < 100);
});

test('junção: leitura antiga, sem número e cota esgotada', () => {
  const old = settle(base, [{ readAt: NOW - QUOTA_STALE_MS - 1, windows: [{ kind: 'week', usedPercent: 10 }] }], NOW);
  assert.equal(old?.state, 'stale');
  const fresh = settle(base, [{ readAt: NOW - QUOTA_STALE_MS, windows: [{ kind: 'week', usedPercent: 10 }] }], NOW);
  assert.equal(fresh?.state, 'ok');
  const empty = settle(base, [{ readAt: NOW, windows: [{ kind: 'session', usedPercent: 80, resetsAt: NOW - 5 }] }], NOW);
  assert.deepEqual([empty?.state, empty?.windows, empty?.exhausted], ['unknown', [], undefined]);
  const full = settle(base, [{ readAt: NOW, windows: [{ kind: 'session', usedPercent: 100, resetsAt: NOW + 5 }] }], NOW);
  assert.equal(full?.exhausted, true);
  const blocked = settle(base, [{ readAt: NOW, windows: [], exhausted: true }], NOW);
  assert.deepEqual([blocked?.state, blocked?.exhausted], ['ok', true]);
  assert.equal(settle(base, [], NOW), undefined);
});

test('demonstração: sempre marcada e com percentuais válidos', () => {
  for (const at of [NOW, NOW + 3 * HOUR + 17, NOW + 40 * HOUR]) {
    const accounts = demoQuotas(at);
    assert.equal(accounts.length, 2);
    for (const a of accounts) {
      assert.equal(a.demo, true);
      assert.match(a.label, /\(demo\)/);
      for (const w of a.windows) {
        assert.ok(w.usedPercent >= 0 && w.usedPercent <= 100);
        assert.ok((w.resetsAt ?? 0) > at);
      }
    }
  }
});

test('arquivos: junta as fontes do Claude, separa outra conta, lê o Codex e não vaza a conta', () => {
  const dir = tempDir();
  try {
    const config = join(dir, 'claude-config');
    const live = join(dir, 'ao-vivo');
    const codex = join(dir, 'codex', '2027', '01', '15');
    mkdirSync(live, { recursive: true });
    mkdirSync(codex, { recursive: true });
    writeFileSync(join(dir, 'claude.json'), claudeJson(NOW - 10 * 60_000, {
      five_hour: null,
      seven_day: { utilization: 60, resets_at: new Date(NOW + 40 * HOUR).toISOString() },
      seven_day_opus: { utilization: 15, resets_at: new Date(NOW + 40 * HOUR).toISOString() },
    }));
    writeFileSync(join(live, 'principal.json'), JSON.stringify({
      accountId: SECRET_UUID, configDir: config, fetchedAt: NOW - 60_000, source: 'statusline',
      five_hour: { utilization: 25, resets_at: (NOW + 2 * HOUR) / 1000 }, seven_day: { utilization: 61, resets_at: (NOW + 40 * HOUR) / 1000 },
    }));
    writeFileSync(join(live, 'segunda.json'), JSON.stringify({
      accountId: 'outra-conta', configDir: join(dir, 'outra-config'), fetchedAt: NOW - 50 * 60_000, seven_day: { utilization: 5, resets_at: (NOW + 90 * HOUR) / 1000 },
    }));
    writeFileSync(join(live, 'enorme.json'), JSON.stringify({ configDir: join(dir, 'gigante'), fetchedAt: NOW, seven_day: { utilization: 99 }, lixo: 'x'.repeat(70_000) }));
    writeFileSync(join(live, 'quebrado.json'), '{ isto não é JSON');
    const rollout = join(codex, 'rollout-teste.jsonl');
    writeFileSync(rollout, [
      codexLine(NOW - 53 * HOUR, { limit_id: 'codex', plan_type: 'plus', primary: { used_percent: 90, window_minutes: 300, resets_at: (NOW - HOUR) / 1000 }, secondary: { used_percent: 44, window_minutes: 10080, resets_at: (NOW + 20 * HOUR) / 1000 } }),
      '{"type":"response_item","payload":{"text":"conversa que não pode aparecer"}}',
    ].join('\n') + '\n');
    utimesSync(rollout, new Date(NOW - 53 * HOUR), new Date(NOW - 53 * HOUR));

    const quotas = createQuotas({ claudeJson: join(dir, 'claude.json'), claudeConfigDir: config, liveDir: live, codexDir: join(dir, 'codex'), demo: 'auto' });
    const out = quotas.read(NOW);
    assert.equal(out.now, NOW);
    assert.deepEqual(out.accounts.map((a) => [a.label, a.provider, a.state, a.plan]), [
      ['Claude', 'claude-code', 'ok', 'Plano de teste'],
      ['Claude 2', 'claude-code', 'stale', undefined],
      ['Codex', 'codex', 'stale', 'Plus'],
    ]);
    const [main, second, cdx] = out.accounts as [QuotaAccount, QuotaAccount, QuotaAccount];
    assert.deepEqual(main.windows, [
      { kind: 'session', usedPercent: 25, resetsAt: NOW + 2 * HOUR },
      { kind: 'week', usedPercent: 61, resetsAt: NOW + 40 * HOUR },
      { kind: 'week_opus', usedPercent: 15, resetsAt: NOW + 40 * HOUR },
    ]);
    assert.equal(main.readAt, NOW - 60_000);
    assert.deepEqual(second.windows, [{ kind: 'week', usedPercent: 5, resetsAt: NOW + 90 * HOUR }]);
    // A sessão de 5 h do Codex já reiniciou: some, em vez de aparecer como 90% ou 0%.
    assert.deepEqual(cdx.windows, [{ kind: 'week', usedPercent: 44, resetsAt: NOW + 20 * HOUR }]);
    assert.equal(cdx.readAt, NOW - 53 * HOUR);

    const wire = JSON.stringify(out);
    for (const secret of [SECRET_MAIL, SECRET_UUID, 'outra-conta', dir, 'conversa que não pode aparecer']) assert.equal(wire.includes(secret), false);
    for (const a of out.accounts) assert.match(a.id, /^q_[a-z0-9]+_[a-z0-9]+$/);
    assert.equal(new Set(out.accounts.map((a) => a.id)).size, 3);
    assert.deepEqual(Object.keys(main).sort(), ['id', 'label', 'plan', 'provider', 'readAt', 'state', 'windows']);

    // Segunda consulta logo em seguida: mesma resposta, sem reler o disco.
    writeFileSync(join(dir, 'claude.json'), claudeJson(NOW, { seven_day: { utilization: 99 } }));
    assert.deepEqual(quotas.read(NOW + 1000).accounts, out.accounts);
    assert.equal(quotas.read(NOW + 11_000).accounts[0]?.windows.find((w) => w.kind === 'week_opus'), undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('arquivos: sem fonte nenhuma, demonstração só quando o modo deixa', () => {
  const dir = tempDir();
  try {
    const missing = { claudeJson: join(dir, 'nao-existe.json'), claudeConfigDir: join(dir, 'c'), liveDir: join(dir, 'nada'), codexDir: join(dir, 'vazio') };
    assert.deepEqual(createQuotas({ ...missing, demo: 'never' }).read(NOW).accounts, []);
    assert.deepEqual(createQuotas({ ...missing, demo: 'auto' }).read(NOW).accounts.map((a) => a.demo), [true, true]);
    writeFileSync(join(dir, 'claude.json'), claudeJson(NOW, { seven_day: { utilization: 7 } }));
    const real = { ...missing, claudeJson: join(dir, 'claude.json') };
    assert.deepEqual(createQuotas({ ...real, demo: 'auto' }).read(NOW).accounts.map((a) => a.demo), [undefined]);
    assert.deepEqual(createQuotas({ ...real, demo: 'always' }).read(NOW).accounts.map((a) => a.demo), [undefined, true, true]);
    assert.deepEqual(createQuotas({ demo: 'never' }).read(NOW).accounts, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('central: anuncia e atende /api/quotas; sem a fonte, a rota não existe', async () => {
  const hub = await startHub({ quotas: { demo: 'always' } });
  try {
    assert.deepEqual((await hub.call('GET', '/api/health')).body.features, ['building', 'quotas']);
    const reply = await hub.call('GET', '/api/quotas');
    assert.equal(reply.status, 200);
    const body = reply.body as QuotasResponse;
    assert.equal(body.now, hub.clock.now);
    assert.deepEqual(body.accounts.map((a) => a.id), ['q_demo_claude', 'q_demo_codex']);
    assert.equal((await hub.call('POST', '/api/quotas', {})).status, 405);
  } finally {
    await hub.close();
  }
  const plain = await startHub();
  try {
    assert.deepEqual((await plain.call('GET', '/api/health')).body.features, ['building']);
    assert.equal((await plain.call('GET', '/api/quotas')).status, 404);
  } finally {
    await plain.close();
  }
});

test('migração: o registro do plugin do Claude Code renova a cota sem o aplicativo 2.x e envelhece sem coleta', () => {
  const liveDir = tempDir();
  try {
    const configDir = join(liveDir, '.claude');
    const file = join(liveDir, '.claude.json');
    const quotas = createQuotas({ demo: 'never', liveDir, claudeConfigDir: configDir });
    const measure = (fetchedAt: number, utilization: number) => {
      writeFileSync(file, JSON.stringify({
        source: 'mod', configDir, accountId: '.claude', fetchedAt, seven_day: { utilization },
      }));
      utimesSync(file, fetchedAt / 1000, fetchedAt / 1000);
      return quotas.read(fetchedAt).accounts[0];
    };
    assert.equal(measure(NOW, 25)?.windows[0]?.usedPercent, 25);
    const later = NOW + 12_000;
    const renewed = measure(later, 57);
    assert.equal(renewed?.windows[0]?.usedPercent, 57);
    assert.equal(renewed?.state, 'ok');
    const stale = quotas.read(later + QUOTA_STALE_MS + 1).accounts[0];
    assert.equal(stale?.state, 'stale');
    assert.equal(stale?.readAt, later);
  } finally { rmSync(liveDir, { recursive: true, force: true }); }
});
