import { defineConfig } from 'vite';

/**
 * Página do celular: uma pasta separada (dist/mobile), servida pela porta de aparelhos da central.
 * A central manda uma regra de segurança que só aceita arquivos da própria pasta, então nada aqui
 * pode ir embutido na página: script e estilo saem sempre em arquivos, com caminho relativo.
 * Roda depois da tela principal, que esvazia a pasta dist.
 */
export default defineConfig({
  root: 'src/mobile',
  base: './',
  publicDir: false,
  build: {
    outDir: '../../dist/mobile',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    sourcemap: false,
  },
});
