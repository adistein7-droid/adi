import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cli/main.ts'],
  format: ['esm'],
  target: 'node24',
  clean: true,
  dts: false,
  shims: false,
  outDir: 'dist',
});
