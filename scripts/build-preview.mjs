// 미리보기 iframe 에 넣을 런타임을 만든다. 결과는 public/preview/ (git 에 넣지 않음, predev, prebuild 가 돌린다).
//   runtime.js   React + 부트 코드 + 핀 위치 보고 (IIFE)
//   tailwind.js  @tailwindcss/browser 그대로 복사 (CDN 대신 번들)
//   lucide.json  lucide-react 아이콘 데이터 {i: {파일명: 안쪽 SVG}, n: {별칭이나 특이한 이름: 파일명}}. 앱이 쓰인 이름만 골라 srcdoc 에 넣는다
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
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

// ── lucide.json ──
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const lucideDir = join(root, 'node_modules/lucide-react/dist/esm')
const pascal = (stem) => stem.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('')
const icons = {}
const names = {}
for (const line of readFileSync(join(lucideDir, 'lucide-react.mjs'), 'utf8').split('\n')) {
  const m = /^export \{ (.+) \} from '\.\/icons\/(.+)\.mjs';$/.exec(line)
  if (!m) continue
  const stem = m[2]
  if (!icons[stem]) {
    const { __iconData } = await import(pathToFileURL(join(lucideDir, 'icons', `${stem}.mjs`)).href)
    icons[stem] = __iconData.node.map(([tag, attrs]) => `<${tag}${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}/>`).join('')
  }
  for (const part of m[1].split(', ')) {
    // lucide-react 는 같은 아이콘을 X, XIcon, LucideX 로 내보낸다. 접두와 접미를 벗긴 이름만 둔다
    const name = part.replace(/^default as /, '').replace(/^Lucide(?=[A-Z])/, '').replace(/(?<=.)Icon$/, '')
    if (name !== pascal(stem)) names[name] = stem
  }
}
writeFileSync(join(out, 'lucide.json'), JSON.stringify({ i: icons, n: names }))
console.log(`public/preview/ 완료 (lucide ${Object.keys(icons).length}개)`)
