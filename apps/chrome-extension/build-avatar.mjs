// Gera `avatar-renderer.js`: o desenhista de bonecos do painel, a partir de packages/pixel-art.
import { build } from 'rolldown';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const extensionDir = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(extensionDir, 'avatar-renderer.js');
await build({
  input: path.join(extensionDir, 'avatar-renderer-entry.ts'),
  platform: 'browser',
  logLevel: 'warn',
  output: { file, format: 'iife', minify: true, comments: false },
});
const { size } = await stat(file);
console.log(`Desenhista de bonecos gerado para a extensão (${Math.round(size / 1024)} kB).`);
