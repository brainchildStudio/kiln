// Figma 플러그인을 만든다. 결과는 figma-plugin/dist/ (git 에 넣지 않음). `pnpm figma:build`
//   code.js  Figma 쪽 본체(src/figma/code.ts, IIFE)
//   ui.html  패널(src/figma/ui.ts + ui.css). Figma 는 패널을 파일 하나로 받으므로 JS 와 CSS 를 안에 넣는다
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'figma-plugin/dist')
const tmp = join(out, '.tmp')
mkdirSync(tmp, { recursive: true })

const lib = (entry, name, fileName, outDir) =>
  build({
    root,
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    build: { outDir, emptyOutDir: false, minify: true, target: 'es2017', cssCodeSplit: false, lib: { entry: join(root, entry), formats: ['iife'], name, fileName: () => fileName, cssFileName: 'ui' } },
  })

await lib('src/figma/code.ts', 'KilnFigma', 'code.js', out)
await lib('src/figma/ui.ts', 'KilnFigmaUi', 'ui.js', tmp)

const js = readFileSync(join(tmp, 'ui.js'), 'utf8').replace(/<\/script/gi, '<\\/script')
let css = ''
try {
  css = readFileSync(join(tmp, 'ui.css'), 'utf8')
} catch {
  /* css 없음 */
}
writeFileSync(join(out, 'ui.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`)
rmSync(tmp, { recursive: true, force: true })
console.log('figma-plugin/dist: code.js, ui.html')
