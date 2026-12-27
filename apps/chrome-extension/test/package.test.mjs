import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { ZIP_NAME, buildZip, packageExtension } from '../package-extension.mjs';
import { OFFICIAL_EXTENSION_ID, SHIPPED_FILES, extensionIdFromKey, validateExtension } from '../validate.mjs';

const extensionDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** Lê um ZIP pelo índice do fim do arquivo, como um descompactador faz. */
function readZip(zip) {
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50, 'fim do ZIP');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const files = new Map();
  for (let i = 0; i < count; i += 1) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50, 'entrada do índice');
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const packedSize = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    assert.equal(zip.readUInt32LE(local), 0x04034b50, `cabeçalho de ${name}`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const packed = zip.subarray(start, start + packedSize);
    const data = method === 8 ? zlib.inflateRawSync(packed) : packed;
    assert.equal(data.length, size, name);
    assert.equal(zlib.crc32(data), crc, name);
    files.set(name, data);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

test('extensão confere: manifesto, permissões, identidade da 2.x e sintonia com a central', async () => {
  const result = await validateExtension();
  assert.equal(result.extensionId, OFFICIAL_EXTENSION_ID);
  assert.equal(result.permissions, 5);
  const manifest = JSON.parse(await readFile(path.join(extensionDir, 'manifest.json'), 'utf8'));
  assert.equal(extensionIdFromKey(manifest.key), 'kcapmchomgbpjgdfdijhlnnjehmhdfdc', 'mesma identidade da extensão 2.x: as preferências do usuário continuam');
  assert.equal(manifest.permissions.includes('nativeMessaging'), true, 'como na 2.x: o painel liga, abre e para o aplicativo pelo ajudante dele');
  assert.notEqual(extensionIdFromKey('AAAA'), OFFICIAL_EXTENSION_ID);
});

test('pacote: só os arquivos da extensão, íntegros, e sempre igual para o mesmo conteúdo', async () => {
  const out = await mkdtemp(path.join(tmpdir(), 'aioffice3-ext-'));
  try {
    const result = await packageExtension(out);
    assert.equal(path.basename(result.file), ZIP_NAME);
    assert.deepEqual(await readdir(out), ['AIOffice-Chrome-Extension.zip']);
    const zip = await readFile(result.file);
    const files = readZip(zip);
    assert.deepEqual([...files.keys()], [...SHIPPED_FILES]);
    for (const name of SHIPPED_FILES) assert.ok(files.get(name).equals(await readFile(path.join(extensionDir, name))), name);
    for (const name of files.keys()) assert.doesNotMatch(name, /test|package|validate|build|\.ts$|\.mjs$|README|\//);
    assert.ok(JSON.parse(files.get('manifest.json').toString('utf8')).key, 'o manifesto do pacote leva a chave que fixa a identidade');
    assert.ok((await packageExtension(out)).size === result.size && (await readFile(result.file)).equals(zip));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('ZIP: arquivo vazio, texto que comprime e conteúdo que não comprime', () => {
  const noise = Buffer.from(Array.from({ length: 64 }, (_, i) => (i * 97 + 13) % 256));
  const files = readZip(buildZip([
    { name: 'vazio.txt', data: Buffer.alloc(0) },
    { name: 'texto.txt', data: Buffer.from('aaaa'.repeat(500)) },
    { name: 'ruído.bin', data: noise },
  ]));
  assert.deepEqual([...files.keys()], ['vazio.txt', 'texto.txt', 'ruído.bin']);
  assert.equal(files.get('texto.txt').toString(), 'aaaa'.repeat(500));
  assert.ok(files.get('ruído.bin').equals(noise));
});
