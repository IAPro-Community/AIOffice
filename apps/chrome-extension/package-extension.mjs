// Monta `AIOffice-Chrome-Extension.zip` com os arquivos da extensão, pronto para "Carregar sem compactação".
// Escreve o ZIP sem depender de programa externo: vale igual no Windows, no macOS e no Linux.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';
import { SHIPPED_FILES, validateExtension } from './validate.mjs';

const extensionDir = path.dirname(fileURLToPath(import.meta.url));
export const ZIP_NAME = 'AIOffice-Chrome-Extension.zip';
/** Data fixa nas entradas: o mesmo conteúdo gera sempre o mesmo arquivo. */
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

export function buildZip(entries) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const stored = packed.length < data.length ? packed : data;
    const method = stored === packed ? 8 : 0;
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(method, 10);
    header.writeUInt16LE(DOS_TIME, 12);
    header.writeUInt16LE(DOS_DATE, 14);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(stored.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(nameBytes.length, 28);
    header.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, stored);
    central.push(header, nameBytes);
    offset += local.length + nameBytes.length + stored.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

export async function packageExtension(outDir) {
  await validateExtension();
  const entries = [];
  for (const name of SHIPPED_FILES) entries.push({ name, data: await readFile(path.join(extensionDir, name)) });
  const zip = buildZip(entries);
  await mkdir(outDir, { recursive: true });
  const file = path.join(outDir, ZIP_NAME);
  await writeFile(file, zip);
  return { file, size: zip.length, files: entries.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outDir = path.resolve(process.argv[2] || path.join(extensionDir, '..', '..', 'dist', 'release-assets'));
  const result = await packageExtension(outDir);
  console.log(`${ZIP_NAME}: ${result.files} arquivos, ${Math.round(result.size / 1024)} kB em ${result.file}`);
}
