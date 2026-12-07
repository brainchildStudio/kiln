import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))

// Node bundle of the checker. The app's modules are bundled in; ?raw token CSS is inlined.
export default defineConfig({
  root: here,
  logLevel: 'warn',
  build: {
    ssr: true,
    target: 'node20',
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      input: { cli: 'src/cli.ts', index: 'src/index.ts' },
      external: [/^node:/, 'oxc-parser', /^@modelcontextprotocol\/sdk/, 'zod'],
      output: { format: 'es', entryFileNames: '[name].js', banner: (c) => (c.name === 'cli' ? '#!/usr/bin/env node' : '') },
    },
  },
  ssr: { noExternal: true },
})
