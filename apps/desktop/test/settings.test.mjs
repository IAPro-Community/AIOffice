import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { effectiveFeatures, featureEnvironment, featureQuestion, readFeatures, settingsFile, writeFeatures } from '../settings.mjs';

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aioffice-settings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('a escolha mora na pasta da 3.x, nunca solta na pasta do aplicativo', () => {
  assert.equal(settingsFile('/dados/AIOffice'), resolve('/dados/AIOffice', 'office3', 'desktop.json'));
});

test('sem arquivo, ou com arquivo torto, tudo fica desligado', (t) => {
  const dir = scratch(t);
  assert.deepEqual(readFeatures(join(dir, 'nada.json')), { terminal: false, phone: false });
  writeFileSync(join(dir, 'torto.json'), '{ "features": ');
  assert.deepEqual(readFeatures(join(dir, 'torto.json')), { terminal: false, phone: false });
  writeFileSync(join(dir, 'texto.json'), JSON.stringify({ features: { terminal: 'sim', phone: 1 } }));
  assert.deepEqual(readFeatures(join(dir, 'texto.json')), { terminal: false, phone: false });
  writeFileSync(join(dir, 'grande.json'), JSON.stringify({ features: { terminal: true }, lixo: 'x'.repeat(20_000) }));
  assert.deepEqual(readFeatures(join(dir, 'grande.json')), { terminal: false, phone: false });
});

test('grava e lê de volta, criando a pasta, sem deixar arquivo temporário', (t) => {
  const dir = scratch(t);
  const file = settingsFile(dir);
  assert.deepEqual(writeFeatures(file, { terminal: true, phone: 'sim', outra: true }), { terminal: true, phone: false });
  assert.deepEqual(readFeatures(file), { terminal: true, phone: false });
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { features: { terminal: true, phone: false } });
  assert.deepEqual(readdirSync(join(dir, 'office3')), ['desktop.json']);
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
});

test('ligado no menu vira variável da central; desligado não acrescenta nada', () => {
  assert.deepEqual(featureEnvironment({ terminal: false, phone: false }, {}), {});
  assert.deepEqual(featureEnvironment({ terminal: true, phone: true }, {}), { AIOFFICE_V3_PTY: '1', AIOFFICE_V3_REMOTE_PORT: 'auto' });
  assert.deepEqual(featureEnvironment(undefined, {}), {});
});

test('variável configurada à mão vence a escolha do menu, para ligar e para desligar', () => {
  assert.deepEqual(featureEnvironment({ terminal: true, phone: true }, { AIOFFICE_V3_PTY: '0', AIOFFICE_V3_REMOTE_PORT: '4999' }), {});
  assert.deepEqual(effectiveFeatures({ terminal: true, phone: false }, { AIOFFICE_V3_PTY: '0', AIOFFICE_V3_REMOTE_PORT: '4999' }), { terminal: false, phone: true, fixed: { terminal: true, phone: true } });
  assert.deepEqual(effectiveFeatures({ terminal: true, phone: false }, {}), { terminal: true, phone: false, fixed: { terminal: false, phone: false } });
  assert.deepEqual(effectiveFeatures({ terminal: false, phone: true }, { AIOFFICE_V3_REMOTE_PORT: 'off', AIOFFICE_V3_PTY: ' ' }), { terminal: false, phone: false, fixed: { terminal: false, phone: true } });
});

test('a pergunta diz o que muda e avisa que a central reinicia', () => {
  for (const name of ['terminal', 'phone']) {
    for (const on of [true, false]) {
      const question = featureQuestion(name, on);
      assert.ok(question.message.endsWith('?'));
      assert.match(question.detail, /A central reinicia agora/);
      assert.match(question.confirm, on ? /^Ligar/ : /^Desligar/);
    }
  }
  assert.match(featureQuestion('phone', true).detail, /nenhum endereço é aberto agora/);
  assert.equal(featureQuestion('outra', true), undefined);
});
