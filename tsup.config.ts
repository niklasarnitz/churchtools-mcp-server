import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  clean: true,
  dts: true,
  sourcemap: true,
  outDir: 'dist',
  banner: {
    js: '#!/usr/bin/env node',
  },
})
