// 판 두 장을 헤드리스로 찍는다. 먼저 `pnpm build`, 그다음 `node scripts/shots.mjs`
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'

const PORT = 4179
const server = spawn('pnpm', ['exec', 'vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1500))

const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  for (const [path, name] of [['/design/ia', 'ia'], ['/design/flow', 'flow']]) {
    await page.goto(`http://localhost:${PORT}${path}`, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `docs/shots/${name}.png`, fullPage: true })
  }
  console.log(errors.length ? `콘솔 오류: ${errors.join(' | ')}` : '콘솔 오류 없음')
} finally {
  await browser.close()
  server.kill()
}
