// 와이어 화면 전부(화면 x 상태)를 헤드리스로 찍는다. `pnpm shots:wire`
// 1440x900 PNG -> docs/shots/wire/<id>-<state>.png, Flow 판용 폭 720 webp -> src/design/shots/<id>-<state>.webp
// 상태 목록은 src/wire/*/index.tsx 의 states 를 그대로 읽는다(registry 는 Vite 전용이라 dev 서버 안에서 가져옴).
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const PORT = 4180
const BASE = `http://localhost:${PORT}`
const PNG_DIR = 'docs/shots/wire'
const WEBP_DIR = 'src/design/shots'
await mkdir(PNG_DIR, { recursive: true })
await mkdir(WEBP_DIR, { recursive: true })

const server = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] })
let total = 0
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) break
    } catch {
      await new Promise((r) => setTimeout(r, 500))
    }
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

  // registry 를 브라우저 안에서 불러 화면 id 와 상태 key 를 얻는다
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const wires = await page.evaluate(async () => {
    const { WIRES } = await import('/src/wire/registry.ts')
    return WIRES.map((w) => ({ id: w.id, states: w.states.map((s) => s.key) }))
  })

  const shrink = await browser.newPage()
  await shrink.setContent('<canvas id="c"></canvas>')
  for (const w of wires) {
    for (const key of w.states) {
      const name = `${w.id}-${key}`
      await page.goto(`${BASE}/wire/${w.id}?state=${key}`, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      const png = await page.screenshot({ path: `${PNG_DIR}/${name}.png` })
      const b64 = await shrink.evaluate(async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const c = document.getElementById('c')
        c.width = 720
        c.height = Math.round((img.height * 720) / img.width)
        const ctx = c.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, c.width, c.height)
        const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82))
        const buf = new Uint8Array(await blob.arrayBuffer())
        let s = ''
        for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
        return btoa(s)
      }, `data:image/png;base64,${png.toString('base64')}`)
      await writeFile(`${WEBP_DIR}/${name}.webp`, Buffer.from(b64, 'base64'))
      total++
    }
  }
  console.log(`${total}장 완료`, errors.length ? `콘솔 오류: ${errors.join(' | ')}` : '콘솔 오류 없음')
} finally {
  await browser.close()
  server.kill()
}
