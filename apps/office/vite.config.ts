import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Bonecos em pixel art e marca: peças herdadas da linha 2.x, em packages/pixel-art.
const legacy = fileURLToPath(new URL('../../packages/pixel-art', import.meta.url));

// Portas fixas: tela em 4851, central em 4850. Só na própria máquina.
export default defineConfig({
  resolve: { alias: { '@aioffice': legacy } },
  server: {
    host: '127.0.0.1',
    port: 4851,
    strictPort: true,
    // changeOrigin: a central recebe Host 127.0.0.1:4850 (o dela); o Origin continua sendo o da tela (4851).
    proxy: { '/api': { target: 'http://127.0.0.1:4850', changeOrigin: true } },
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url)), legacy] },
  },
  preview: { host: '127.0.0.1', port: 4851, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['src/**/*.test.ts'] },
});
