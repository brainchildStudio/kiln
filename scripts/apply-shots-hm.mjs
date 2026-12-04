// 시안 D 입히기 확인용 캡처(HM). 헤드리스 크롬, 1440x900 DSF2, 소리·창 없음. 캡처는 .omc/apply-out/hm-*.png
// 사용: BASE=http://localhost:5198 node scripts/apply-shots-hm.mjs   (pnpm dev 를 띄운 뒤)
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = process.env.BASE ?? 'http://localhost:5198'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, '.omc/apply-out')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
const problems = []
page.on('pageerror', (e) => problems.push(`pageerror ${e}`))
page.on('console', (m) => m.type() === 'error' && problems.push(`console ${m.text()}`))
const shot = (n) => page.screenshot({ path: join(out, `hm-${n}.png`) })
const home = async () => {
  await page.goto(base + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
}
const importCode = async (code, name) => {
  await page.getByRole('button', { name: '새 작업' }).click()
  await page.getByRole('textbox', { name: '코드' }).fill(code)
  await page.getByRole('textbox', { name: '이름' }).fill(name)
  await page.getByRole('button', { name: '가져오기' }).last().click()
  await page.waitForURL(/\/w\/[\w-]+$/)
  await page.waitForTimeout(800)
}

try {
  await home()
  await shot('01-first')

  await page.getByRole('button', { name: '예시로 해 보기' }).click()
  await page.waitForURL(/\/w\/[\w-]+$/)
  await page.getByRole('button', { name: /안전한 것 자동 고침/ }).waitFor({ timeout: 60000 })
  await page.getByRole('button', { name: /안전한 것 자동 고침/ }).click()
  await page.waitForTimeout(1500)
  await home()
  await importCode(`<!doctype html><html><body style="font-family:sans-serif;padding:16px"><h1 style="color:#999">요금제 안내</h1><p style="color:#aaa;font-size:11px">월 9,900원</p><button style="height:28px;width:60px">신청</button></body></html>`, '요금제 안내 (HTML)')
  await home()
  await importCode(`export default function Login() {\n  return (\n    <div className="p-4"><h1 className="text-xl font-bold">로그인</h1><input className="border mt-3 w-full h-8" /><button className="mt-3 bg-blue-600 text-white w-full h-8 rounded">로그인</button></div>\n  )\n}\n`, '로그인')
  await home()
  await shot('02-works')

  await page.getByRole('button', { name: '새 작업' }).click()
  await page.getByRole('textbox', { name: '코드' }).fill('<h1>안녕</h1>\n<p>요금제</p>')
  await page.waitForTimeout(300)
  await shot('03-import')
  await page.getByRole('button', { name: '취소' }).click()

  await page.getByRole('button', { name: /로그인 더보기/ }).click()
  await page.waitForTimeout(200)
  await shot('04-menu')
  await page.getByRole('menuitem', { name: '삭제' }).click()
  await page.getByRole('alertdialog').waitFor()
  await shot('05-delete')
  await page.getByRole('button', { name: '취소' }).click()

  await page.getByRole('button', { name: /로그인 더보기/ }).click()
  await page.getByRole('menuitem', { name: '이름 바꾸기' }).click()
  await shot('06-rename')
  await page.getByRole('button', { name: '취소' }).click()

  await page.getByRole('tab', { name: /다듬기/ }).click()
  await page.getByRole('textbox', { name: '작업 찾기' }).fill('송금')
  await page.waitForTimeout(300)
  await shot('07-filter')

  for (const p of ['/wire/hm', '/design']) {
    await page.goto(base + p, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    await shot('99-' + p.replace(/\W/g, ''))
  }
} catch (e) {
  problems.push(`script ${e}`)
  await shot('zz-fail').catch(() => {})
}
await browser.close()
console.log(problems.length ? problems.join('\n') : '문제 없음')
