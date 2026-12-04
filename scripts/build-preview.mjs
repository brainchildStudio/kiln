// 미리보기 iframe 에 넣을 런타임을 만든다. 결과는 public/preview/ (git 에 넣지 않음, predev, prebuild 가 돌린다).
//   runtime.js   React + 부트 코드 + 핀 위치 보고 (IIFE)
//   tailwind.js  @tailwindcss/browser 그대로 복사 (CDN 대신 번들)
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public/preview')
mkdirSync(out, { recursive: true })

await build({
  root,
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: out,
    emptyOutDir: false,
    minify: true,
    lib: { entry: join(root, 'src/preview/runtime.ts'), formats: ['iife'], name: 'KilnRuntime', fileName: () => 'runtime.js' },
  },
})
copyFileSync(join(root, 'node_modules/@tailwindcss/browser/dist/index.global.js'), join(out, 'tailwind.js'))
console.log('public/preview/ 완료')
