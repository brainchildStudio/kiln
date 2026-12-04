// M2-a 실제 흐름을 헤드리스 크롬으로 돌려 확인하고 캡처를 docs/shots/m2a/ 에 남긴다. 소리·창 없음.
// 사용: BASE=http://localhost:4173 node scripts/m2a-shots.mjs   (pnpm build 후 pnpm preview, 또는 pnpm dev)
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = process.env.BASE ?? 'http://localhost:4173'
const out = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'docs/shots/m2a')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const problems = []
page.on('pageerror', (e) => problems.push(`pageerror ${e}`))
page.on('console', (m) => m.type() === 'error' && problems.push(`console ${m.text()}`))
page.on('requestfailed', (r) => problems.push(`requestfailed ${r.url()}`))
const external = []
page.on('request', (r) => {
  const u = new URL(r.url())
  if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(r.url())
})

const ok = (c, msg) => {
  if (!c) throw new Error('실패: ' + msg)
  console.log('확인', msg)
}
const shot = (n) => page.screenshot({ path: join(out, n + '.png') })
const frame = () => page.frameLocator('iframe').first()

try {
  // 1 홈 처음
  await page.goto(base + '/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '예시로 해 보기' }).waitFor()
  await shot('01-home-first')

  // 2 예시 열기, 미리보기와 핀
  await page.getByRole('button', { name: '예시로 해 보기' }).click()
  await page.waitForURL(/\/w\/[\w-]+$/)
  await page.locator('.k-pin').first().waitFor({ timeout: 60000 })
  await frame().getByText('송금 후에는 취소할 수 없습니다.').waitFor()
  const sandbox = await page.locator('iframe').getAttribute('sandbox')
  ok(sandbox === 'allow-scripts', `iframe sandbox="${sandbox}"`)
  const isolated = await page.evaluate(() => {
    try {
      return document.querySelector('iframe').contentWindow.document ? 'reach' : 'none'
    } catch {
      return 'blocked'
    }
  })
  ok(isolated === 'blocked', '부모에서 iframe 문서에 접근할 수 없음')
  const pinCount = await page.evaluate(() => [...document.querySelectorAll('.k-pin')].reduce((s, e) => s + Number(e.dataset.count), 0))
  ok(pinCount === 42, `핀 무더기가 담은 위반 42개 (실제 ${pinCount})`)
  const groupSum = async () => (await page.locator('.k-gcount').allTextContents()).reduce((s, t) => s + Number(t), 0)
  ok((await groupSum()) === 42, '위반 목록 합계 42')
  ok((await page.locator('.k-score').textContent()) === '0', '원본 점수 0')
  await shot('02-example-original')

  // 3 핀과 목록 초점
  await page.locator('.k-pin').nth(3).click()
  await page.waitForTimeout(300)
  const n = await page.locator('.k-pin.is-focus').getAttribute('data-pin')
  ok(await page.locator(`.k-vrow.is-focus[data-n="${n}"]`).count() === 1, `핀 ${n} 을 누르면 목록의 같은 줄에 초점`)
  await shot('03-pin-focus')
  const other = page.locator('.k-vrow:not(.is-focus)').first()
  const m = await other.getAttribute('data-n')
  await other.click()
  ok(await page.locator(`.k-pin.is-focus[data-pin="${m}"]`).count() === 1, `목록 ${m} 을 누르면 핀에 초점`)

  // 4 자동 고침
  const fixBtn = page.getByRole('button', { name: /안전한 것 자동 고침/ })
  ok((await fixBtn.textContent()).includes('28개'), '자동 고침 버튼 28개')
  await fixBtn.click()
  await page.waitForFunction(() => document.querySelectorAll('.k-vlist li').length === 2)
  await page.waitForFunction(() => [...document.querySelectorAll('.k-pin')].reduce((s, e) => s + Number(e.dataset.count), 0) === 14, null, { timeout: 30000 })
  ok((await groupSum()) === 14, '자동 고침 뒤 남은 위반 14')
  ok((await page.locator('.k-vlist li').allTextContents()).join('|').includes('자동 고침'), '판 목록에 자동 고침 판')
  const score = Number(await page.locator('.k-score').textContent())
  console.log('자동 고침 점수', score)
  await shot('04-autofix')

  // 5 코드 탭 diff
  await page.getByRole('tab', { name: '코드' }).click()
  await page.getByRole('button', { name: '원본과 비교' }).click()
  ok((await page.locator('.k-cl.is-add').count()) > 0, '원본과 비교 diff 에 추가 줄')
  await shot('05-code-diff')

  // 5b 나란히
  await page.getByRole('tab', { name: '검사' }).click()
  await page.locator('.k-vlist li').first().click({ modifiers: ['Shift'] })
  await page.waitForFunction(() => document.querySelectorAll('iframe').length === 2)
  await page.locator('.k-pin').nth(8).waitFor({ timeout: 30000 })
  await shot('06-side-by-side')
  await page.locator('.k-vlist li').nth(1).click()

  // 6 홈 작업 목록
  await page.getByRole('link', { name: '홈' }).click()
  await page.locator('.k-hm-card:not(.is-example)').first().waitFor()
  await shot('07-home-works')

  // 7 HTML 붙여 넣기
  await page.getByRole('button', { name: '새 작업' }).click()
  await page.getByRole('dialog', { name: '가져오기' }).waitFor()
  await shot('08-import-empty')
  const html = `<!doctype html>
<html lang="ko">
<head><style>.plan { padding: 13px; background: #f4f4f4; } .price { font-size: 30px; color: #111; }</style></head>
<body>
  <h1>요금제 안내</h1>
  <div class="plan"><p class="price">9,900원</p></div>
  <button style="height:32px;background:#2b6cff;color:#8fb2ff">시작하기</button>
</body>
</html>`
  await page.getByRole('textbox', { name: '코드' }).fill(html)
  await page.getByRole('radio', { name: 'HTML' }).waitFor()
  ok((await page.getByRole('radio', { name: 'HTML' }).getAttribute('aria-checked')) === 'true', 'HTML 자동 감지')
  await shot('09-import-html')
  await page.getByRole('button', { name: '가져오기' }).last().click()
  await page.waitForURL(/\/w\/[\w-]+$/)
  await page.locator('.k-pin').first().waitFor({ timeout: 30000 })
  await frame().getByText('9,900원').waitFor()
  ok((await page.locator('.k-name').textContent()) === '요금제 안내', '이름은 첫 제목에서')
  ok((await page.locator('.k-pin').count()) > 0, 'HTML 핀 표시')
  await shot('10-html-work')

  // 8 react 밖 import 는 미리보기 오류
  await page.getByRole('link', { name: '홈' }).click()
  await page.getByRole('button', { name: '새 작업' }).click()
  await page.getByRole('textbox', { name: '코드' }).fill(`import _ from 'lodash'\nexport default function A() {\n  return <div style={{ color: '#999' }}>{_.upperCase('hi')}</div>\n}\n`)
  await page.getByRole('textbox', { name: '이름' }).fill('밖 import')
  await page.getByRole('button', { name: '가져오기' }).last().click()
  await page.waitForURL(/\/w\/[\w-]+$/)
  await page.locator('.k-perr b', { hasText: '미리보기 오류' }).waitFor({ timeout: 30000 })
  ok((await page.locator('.k-perr').textContent()).includes('lodash'), 'react 밖 import 는 미리보기 오류')
  ok((await page.locator('.k-score').textContent()) !== '', '오류여도 점수는 나옴')
  await shot('11-preview-error')

  // 9 삭제
  await page.getByRole('link', { name: '홈' }).click()
  await page.locator('.k-hm-card:not(.is-example)').first().waitFor()
  const before = await page.locator('.k-hm-card:not(.is-example)').count()
  await page.getByRole('button', { name: /밖 import 더보기/ }).click()
  await page.getByRole('menuitem', { name: '삭제' }).click()
  await page.getByRole('alertdialog').waitFor()
  await shot('12-delete-sheet')
  await page.getByRole('alertdialog').getByRole('button', { name: '삭제' }).click()
  await page.waitForFunction((b) => document.querySelectorAll('.k-hm-card:not(.is-example)').length === b - 1, before)
  ok(true, '작업 삭제')

  // 10 새로 고침 뒤에도 남음
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.k-hm-card:not(.is-example)').first().waitFor()
  ok((await page.locator('.k-hm-card:not(.is-example)').count()) === before - 1, '새로 고침 뒤에도 저장됨')

  // 11 예시 주소
  await page.goto(base + '/w/example', { waitUntil: 'networkidle' })
  await page.waitForURL(/\/w\/(?!example)[\w-]+$/)
  ok(true, '/w/example 은 복사본을 만들고 주소가 바뀜')
} finally {
  await browser.close()
}
console.log('외부 요청', external.length ? external : '없음')
console.log('문제', problems.length ? problems : '없음')
process.exit(problems.length || external.length ? 1 : 0)
