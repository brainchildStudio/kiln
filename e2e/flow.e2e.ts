import { expect, k, openExample, pattern, readZip, test } from './support.ts'
import type { Page } from '@playwright/test'

// 앱 점검기(src/lint analyze)로 위반 0, 점수 100 을 확인한 코드. 점검 뒤 바로 굽기까지 간다
const CLEAN_CODE = `export default function Hello() {
  return (
    <div style={{ background: "var(--surface-canvas)", color: "var(--text-default)", padding: "var(--space-4)" }}>
      <p style={{ fontSize: 16, margin: 0 }}>안녕하세요</p>
    </div>
  )
}
`

const nextBar = (page: Page) => page.getByRole('group', { name: k('nb.label') })

/** 홈의 붙여넣기 상자에 코드를 넣고 점검을 시작한다 */
async function startFromPaste(page: Page, code: string) {
  await page.goto('/')
  await page.getByRole('textbox', { name: k('home.boxLabel') }).fill(code)
  await page.getByRole('button', { name: k('home.go') }).click()
  await expect(page).toHaveURL(/\/w\//)
}

test.describe('흐름 1: 예시 시작에서 굽기와 zip 까지', () => {
  test('자동 고침, 남은 곳 예외 처리, 굽기, zip 다운로드가 한 줄로 이어진다', async ({ page }) => {
    await openExample(page)
    const bar = nextBar(page)

    // 처음엔 막힌 이유가 글자로 보이고 헤더 굽기는 잠겨 있다
    await expect(bar.getByText(pattern('wk.fireWhy'))).toBeVisible()
    await expect(page.getByRole('banner').getByRole('button', { name: k('hm.step3') })).toBeDisabled()

    // 안전한 것 자동 고침
    await bar.getByRole('button', { name: pattern('pn.autofix') }).click()
    const rest = bar.getByRole('button', { name: pattern('nb.rest') })
    await expect(rest).toBeVisible()

    // 남은 곳은 사유를 적어 예외로 둔다. 바가 굽기로 바뀔 때까지 되풀이
    const fire = bar.getByRole('button', { name: k('hm.step3') })
    for (let i = 0; i < 20 && !(await fire.isVisible()); i++) {
      await rest.click()
      await page.getByRole('button', { name: pattern('pn.exceptN') }).first().click()
      const sheet = page.getByRole('dialog', { name: k('sh.exTitle') })
      // 같은 규칙 모두는 기본 켜짐, 직전 사유는 미리 채워져 있다. 첫 규칙만 직접 적고 나머지는 Enter 한 번
      const reason = sheet.getByRole('textbox', { name: k('sh.reason') })
      if (!(await reason.inputValue())) await reason.fill('예시 화면이라 그대로 둠')
      const whole = sheet.getByRole('checkbox')
      if (await whole.count()) await expect(whole).toBeChecked()
      await reason.press('Enter')
      await expect(sheet).toBeHidden()
      await expect(fire.or(rest)).toBeVisible()
    }

    // 「지금 할 일」 바가 굽기로 바뀐다
    await expect(fire).toBeVisible()
    await expect(bar.getByText(k('nb.zero'))).toBeVisible()
    await expect(rest).toHaveCount(0)

    // 굽기 시트에서 내려받기
    await fire.click()
    const sheet = page.getByRole('dialog', { name: k('hm.step3') })
    const [download] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: k('sh.download') }).click()])
    expect(download.suggestedFilename()).toMatch(/-kiln\.zip$/)

    // zip 안 파일 목록: 코드, 스타일 파일, 보고서
    const files = await readZip(download)
    expect(Object.keys(files).sort()).toEqual(['kiln-report.md', 'tokens.css', 'work.tsx'])

    // 굽고 나면 바가 끝났음과 다시 내려받기를 보인다
    await expect(bar.getByText(k('nb.done'))).toBeVisible()
    await expect(bar.getByRole('button', { name: k('nb.redownload') })).toBeVisible()
  })
})

test.describe('흐름 2: 코드 붙여 넣기에서 굽기까지(최단 길)', () => {
  test('깨끗한 코드는 점검 뒤 바로 굽기 단계가 되고 zip 이 내려온다', async ({ page }) => {
    await startFromPaste(page, CLEAN_CODE)
    const bar = nextBar(page)
    await expect(bar.getByText(k('nb.zero'))).toBeVisible()

    await bar.getByRole('button', { name: k('hm.step3') }).click()
    const sheet = page.getByRole('dialog', { name: k('hm.step3') })
    const [download] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: k('sh.download') }).click()])

    const files = await readZip(download)
    expect(Object.keys(files).some((n) => n.endsWith('.tsx'))).toBe(true)
    await expect(bar.getByText(k('nb.done'))).toBeVisible()
  })
})

test.describe('흐름 3: 굽은 뒤 zip 다시 내려받기', () => {
  test('다시 내려받은 zip 이 처음 것과 같은 파일 목록이다', async ({ page }) => {
    await startFromPaste(page, CLEAN_CODE)
    const bar = nextBar(page)
    await bar.getByRole('button', { name: k('hm.step3') }).click()
    const sheet = page.getByRole('dialog', { name: k('hm.step3') })
    const [first] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: k('sh.download') }).click()])
    await expect(bar.getByRole('button', { name: k('nb.redownload') })).toBeVisible()

    const [again] = await Promise.all([page.waitForEvent('download'), bar.getByRole('button', { name: k('nb.redownload') }).click()])
    expect(again.suggestedFilename()).toBe(first.suggestedFilename())
    expect(Object.keys(await readZip(again)).sort()).toEqual(Object.keys(await readZip(first)).sort())
  })
})

test.describe('흐름 4: 없는 시안 주소', () => {
  test('프로젝트로 돌아가기를 누르면 프로젝트 목록으로 간다', async ({ page }) => {
    await page.goto('/w/no-such-work')
    await expect(page.getByText(k('wk.missing'))).toBeVisible()
    await page.getByRole('link', { name: k('nb.back') }).click()
    await expect(page).toHaveURL(/\/projects$/)
  })
})

test.describe('흐름 5: 첫 방문과 키 없음', () => {
  test('처음 열면 최근 프로젝트 없이 예시 시작만 보인다', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: k('home.title') })).toBeVisible()
    await expect(page.getByRole('button', { name: k('home.example') })).toBeVisible()
    await expect(page.getByRole('heading', { name: k('home.recent') })).toHaveCount(0)
    await expect(page.getByRole('link', { name: k('c.projects') })).toHaveCount(0)
  })

  test('키가 없으면 AI 탭이 키 없이도 굽기까지 갈 수 있다고 알린다', async ({ page }) => {
    await openExample(page)
    await page.getByRole('tab', { name: 'AI' }).click()
    await expect(page.getByText(k('pn.noKeyOk'))).toBeVisible()
    await expect(page.getByRole('button', { name: k('pn.addKey') })).toBeVisible()
  })
})
