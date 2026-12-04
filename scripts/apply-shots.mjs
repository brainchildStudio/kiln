// 시안 D 입히기 확인용 캡처(WK). 헤드리스 크롬, 1440x900 DSF2, 소리·창 없음. 캡처는 .omc/apply-out/ 에만 둔다.
// 사용: BASE=http://localhost:5199 node scripts/apply-shots.mjs   (pnpm dev 를 띄운 뒤)
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = process.env.BASE ?? 'http://localhost:5199'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, '.omc/apply-out')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true })
const page = await ctx.newPage()
const problems = []
page.on('pageerror', (e) => problems.push(`pageerror ${e}`))
page.on('console', (m) => m.type() === 'error' && problems.push(`console ${m.text()}`))
const shot = (n) => page.screenshot({ path: join(out, n + '.png') })
const pins = () => page.evaluate(() => [...document.querySelectorAll('.k-pin')].reduce((s, e) => s + Number(e.dataset.count), 0))

try {
  await page.goto(base + '/w/example', { waitUntil: 'networkidle' })
  await page.waitForURL(/\/w\/[\w-]+$/)
  const workUrl = page.url()
  await page.locator('.k-pin').first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(400)
  await shot('01-original')

  await page.locator('.k-pin').nth(3).click()
  await page.waitForTimeout(300)
  await shot('02-pin-focus')

  await page.getByRole('button', { name: /안전한 것 자동 고침/ }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('.k-pin')].reduce((s, e) => s + Number(e.dataset.count), 0) === 14, null, { timeout: 30000 })
  await page.waitForTimeout(400)
  await shot('03-autofix')

  await page.getByRole('tab', { name: 'AI' }).click()
  await page.waitForTimeout(200)
  await shot('04-ai-nokey')

  await page.getByRole('tab', { name: '코드' }).click()
  await page.getByRole('button', { name: '원본과 비교' }).click()
  await shot('05-code-diff')
  await page.getByRole('tab', { name: '검사' }).click()

  // 나란히 보기: Shift 로 원본을 더 고른다
  await page.locator('.k-vitem').first().click({ modifiers: ['Shift'] })
  await page.waitForFunction(() => document.querySelectorAll('.k-frame-wrap').length === 2)
  await page.waitForTimeout(600)
  await shot('06-side-by-side')
  await page.locator('.k-vitem').nth(1).click()

  // 예외 시트
  await page.locator('.k-ghead').evaluateAll((els) => els.forEach((e) => e.getAttribute('aria-expanded') === 'false' && e.click()))
  await page.locator('.k-more').first().click()
  await page.waitForTimeout(200)
  await shot('07-exception-sheet')
  await page.getByRole('dialog', { name: '예외 사유' }).getByRole('button', { name: '취소' }).click()

  // 위반을 전부 예외로 두고 굽기 시트
  let rounds = 0
  while ((await page.locator('.k-ghead').count()) > 0 && rounds++ < 20) {
    await page.locator('.k-ghead').evaluateAll((els) => els.forEach((e) => e.getAttribute('aria-expanded') === 'false' && e.click()))
    await page.locator('.k-vrow .k-more').first().click()
    const s = page.getByRole('dialog', { name: '예외 사유' })
    await s.getByRole('textbox', { name: '사유' }).fill('디자인 판단으로 그대로 둠')
    const whole = s.locator('label.k-check')
    if (await whole.count()) await whole.click()
    await s.getByRole('button', { name: '예외로 두기' }).click()
    await s.waitFor({ state: 'detached' })
  }
  await page.waitForTimeout(300)
  await shot('08-ready')
  await page.locator('.k-top').getByRole('button', { name: /^굽기/ }).click()
  await page.getByRole('dialog', { name: '굽기' }).waitFor()
  await shot('09-fire-sheet')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: '내려받기(zip)' }).click()
  await dl
  await page.waitForFunction(() => document.querySelector('.k-top')?.textContent?.includes('굽기 완료'))
  await page.waitForTimeout(400)
  await shot('10-fired')

  // 미리보기 오류: 직접 고친 판에 react 밖 import
  await page.locator('.k-frame-wrap .k-btn', { hasText: '여기서 새 판' }).click()
  await page.getByRole('button', { name: '고치기' }).click()
  const box = page.getByRole('textbox', { name: '코드 편집' })
  await box.fill("import _ from 'lodash'\n" + (await box.inputValue()))
  await page.getByRole('button', { name: '새 판으로' }).click()
  await page.locator('.k-perr b', { hasText: '미리보기 오류' }).waitFor({ timeout: 30000 })
  await shot('11-preview-error')

  // 와이어와 기획판은 모양이 그대로여야 한다
  await page.goto(base + '/wire/wk', { waitUntil: 'networkidle' })
  await shot('wire-wk')
  await page.goto(base + '/design/flow', { waitUntil: 'networkidle' })
  await shot('design-flow')
  void workUrl
} finally {
  console.log(problems.length ? '문제 ' + problems.join('\n') : '콘솔 오류 없음')
  await browser.close()
}
