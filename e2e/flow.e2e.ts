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

    // 남은 곳: 예외 시트 한 번으로 끝낸다. 자동 고침 직후(남은 규칙 여럿)에서 굽기 버튼이 나올 때까지 4동작
    // 1) 첫 지적의 예외 단추  2) 사유 입력  3) 「남은 규칙도 같은 사유로」 켜기  4) Enter
    const fire = bar.getByRole('button', { name: k('hm.step3') })
    await page.getByRole('button', { name: pattern('pn.exceptN') }).first().click()
    const exSheet = page.getByRole('dialog', { name: k('sh.exTitle') })
    const reason = exSheet.getByRole('textbox', { name: k('sh.reason') })
    await reason.fill('예시 화면이라 그대로 둠')
    // 같은 규칙 모두는 기본 켜짐, 남은 규칙도는 기본 꺼짐(켜기 전에는 굽기가 열리지 않는다)
    await expect(exSheet.getByRole('checkbox', { name: pattern('sh.sameRule') })).toBeChecked()
    const all = exSheet.getByRole('checkbox', { name: pattern('sh.allRules') })
    await expect(all).not.toBeChecked()
    await exSheet.getByText(pattern('sh.allRules')).click()
    await expect(all).toBeChecked()
    // 켜면 함께 예외가 되는 규칙 목록과 총 건수가 보인다
    await expect(exSheet.getByRole('status')).toContainText(k('sh.allList', { list: '' }).trim())
    await expect(exSheet.getByRole('button', { name: pattern('sh.exceptTotal') })).toBeEnabled()
    await reason.press('Enter')
    await expect(exSheet).toBeHidden()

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

test.describe('흐름 1-2: 한꺼번에 둔 예외 되돌리기', () => {
  test('남은 규칙도 같은 사유로 둔 뒤 모두 되돌리면 남은 곳이 그대로 돌아온다', async ({ page }) => {
    await openExample(page)
    const bar = nextBar(page)
    await bar.getByRole('button', { name: pattern('pn.autofix') }).click()
    const rest = bar.getByRole('button', { name: pattern('nb.rest') })
    await expect(rest).toBeVisible()
    const before = await rest.textContent()

    await page.getByRole('button', { name: pattern('pn.exceptN') }).first().click()
    const sheet = page.getByRole('dialog', { name: k('sh.exTitle') })
    await sheet.getByRole('textbox', { name: k('sh.reason') }).fill('한꺼번에 둠')
    await sheet.getByText(pattern('sh.allRules')).click()
    await sheet.getByRole('textbox', { name: k('sh.reason') }).press('Enter')
    await expect(bar.getByRole('button', { name: k('hm.step3') })).toBeVisible()

    // 결과가 보이고 한 번에 되돌릴 수 있다
    const undo = page.getByRole('status').filter({ hasText: pattern('pn.exBatch') }).getByRole('button', { name: k('pn.exBatchUndo') })
    await expect(undo).toBeVisible()
    await undo.click()
    await expect(rest).toBeVisible()
    expect(await rest.textContent()).toBe(before)
    await expect(bar.getByRole('button', { name: k('hm.step3') })).toHaveCount(0)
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
