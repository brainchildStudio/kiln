import { en } from '../src/i18n/en.ts'
import { expect, homeGo, homeInput, k, openExample, pattern, readZip, startFromPaste, stubClipboard, test } from './support.ts'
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
  test('처음 열면 「시안 점검」과 큰 입력 하나, 그 아래 작은 링크 둘, 예시 시작만 보인다', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: '시안 점검' })).toBeVisible()
    // 입력은 하나. 입구 셋이 한 칸을 돌려 쓰던 칩은 없다
    await expect(page.getByRole('textbox')).toHaveCount(1)
    await expect(homeInput(page)).toBeVisible()
    await expect(page.getByRole('button', { name: k('home.go') })).toHaveCount(1)
    await expect(page.locator('[aria-pressed]')).toHaveCount(0)
    // 사이트 주소와 스타일 만들기는 입력 밖의 작은 링크
    const alt = page.getByRole('navigation', { name: k('home.entries') })
    await expect(alt.getByRole('button', { name: k('home.siteLink') })).toBeVisible()
    await expect(alt.getByRole('button', { name: k('home.styleLink') })).toBeVisible()
    await expect(page.getByRole('button', { name: k('home.example') })).toBeVisible()
    await expect(page.getByRole('heading', { name: k('home.recent') })).toHaveCount(0)
    await expect(page.getByRole('link', { name: k('c.projects') })).toHaveCount(0)
    // 주 버튼은 주황이 아니다(주황은 굽기 전용)
    const bg = await homeGo(page).evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(bg).not.toBe('rgb(255, 122, 47)')
  })

  test('키가 없으면 AI 탭이 키 없이도 굽기까지 갈 수 있다고 알린다', async ({ page }) => {
    await openExample(page)
    await page.getByRole('tab', { name: 'AI' }).click()
    await expect(page.getByText(k('pn.noKeyOk'))).toBeVisible()
    await expect(page.getByRole('button', { name: k('pn.addKey') })).toBeVisible()
  })
})

test.describe('흐름 6: 홈의 입력 상태', () => {
  test('빈 입력으로 시작하면 오류를 알리고 그대로 홈에 머문다', async ({ page }) => {
    await page.goto('/')
    await homeGo(page).click()
    await expect(page.getByRole('alert')).toHaveText(k('home.emptyScreen'))
    await expect(page).toHaveURL(/\/$/)
  })

  test('코드로 읽을 수 없는 글은 오류를 알리고 프로젝트를 만들지 않는다', async ({ page }) => {
    await page.goto('/')
    await homeInput(page).fill('그냥 메모입니다')
    await homeGo(page).click()
    await expect(page.getByRole('alert')).toHaveText(k('home.notCode'))
    await expect(page).toHaveURL(/\/$/)
    await page.goto('/')
    await expect(page.getByRole('link', { name: k('c.projects') })).toHaveCount(0)
  })

  test('코드 붙여넣기: 권한이 없으면 안내하고, 비었으면 알리고, 있으면 입력칸에 채운다', async ({ page }) => {
    await stubClipboard(page, null)
    await page.goto('/')
    await page.getByRole('button', { name: k('home.pasteCode') }).click()
    await expect(page.getByRole('alert')).toHaveText(k('home.pasteFail'))
    await expect(homeInput(page)).toBeFocused()
  })

  test('코드 붙여넣기: 클립보드가 비었으면 알린다', async ({ page }) => {
    await stubClipboard(page, '  ')
    await page.goto('/')
    await page.getByRole('button', { name: k('home.pasteCode') }).click()
    await expect(page.getByRole('alert')).toHaveText(k('home.pasteEmpty'))
  })

  test('코드 붙여넣기: 클립보드 글이 입력칸에 채워진다', async ({ page }) => {
    await stubClipboard(page, '<p>hi</p>')
    await page.goto('/')
    await page.getByRole('button', { name: k('home.pasteCode') }).click()
    await expect(homeInput(page)).toHaveValue('<p>hi</p>')
  })

  test('사이트 주소 링크는 주 입력과 따로 열리고, 잘못된 주소는 그 입력 아래에 알린다', async ({ page }) => {
    await page.goto('/')
    const link = page.getByRole('button', { name: k('home.siteLink'), exact: true })
    await expect(link).toHaveAttribute('aria-expanded', 'false')
    await link.click()
    await expect(link).toHaveAttribute('aria-expanded', 'true')
    const site = page.getByRole('textbox', { name: k('home.siteLabel') })
    await expect(site).toBeVisible()
    await expect(homeInput(page)).toBeVisible()
    await site.fill('이건 주소가 아님')
    await page.getByRole('button', { name: k('home.siteGo'), exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(k('im.urlErr.bad-url'))
    // 다시 누르면 접힌다
    await link.click()
    await expect(site).toHaveCount(0)
  })

  test('스타일 만들기 링크는 주소 없이도 스타일 화면으로 간다', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: k('home.styleLink') }).click()
    await page.getByRole('button', { name: k('home.styleGo'), exact: true }).click()
    await expect(page).toHaveURL(/\/p\/[^/]+\/style$/)
  })

  test('예시를 누르면 버튼이 「예시 준비 중」으로 바뀌어 잠기고, 끝나면 시안이 열린다', async ({ page }) => {
    // 예시 시작 묶음을 늦게 줘서 대기 상태를 붙잡는다
    await page.route('**/src/app/startExample.ts*', async (route) => {
      await new Promise((r) => setTimeout(r, 1500))
      await route.continue()
    })
    await page.goto('/')
    await page.getByRole('button', { name: k('home.example') }).click()
    const busy = page.getByRole('button', { name: k('home.exampleBusy') })
    await expect(busy).toBeDisabled()
    await expect(busy).toHaveAttribute('aria-busy', 'true')
    await expect(homeGo(page)).toBeDisabled()
    await expect(page).toHaveURL(/\/w\//)
  })

  test('예시를 만들다 실패하면 오류를 보이고 시안 없는 프로젝트를 남기지 않는다', async ({ page }) => {
    // 시안 만들기만 실패하는 가짜 모듈(프로젝트는 먼저 만들어진다)
    await page.route('**/src/app/example.ts*', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: 'export const createExampleWork = async () => { throw new Error("boom") }\nexport const exampleCode = () => ""\nexport const importInto = async () => { throw new Error("boom") }\nexport const takeStyleRead = () => false\n',
      }),
    )
    await page.goto('/')
    await page.getByRole('button', { name: k('home.example') }).click()
    await expect(page.getByRole('alert')).toHaveText(k('home.exampleErr'))
    await expect(page.getByRole('button', { name: k('home.example') })).toBeEnabled()
    await expect(page).toHaveURL(/\/$/)
    // 다시 열어도 프로젝트가 없다(있었다면 「프로젝트」 링크와 최근 목록이 뜬다)
    await page.reload()
    await expect(page.getByRole('button', { name: k('home.example') })).toBeVisible()
    await expect(page.getByRole('link', { name: k('c.projects') })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: k('home.recent') })).toHaveCount(0)
  })
})

test.describe('흐름 7: 첫 방문 언어', () => {
  // 저장된 언어가 없는 새 맥락에서 브라우저 언어만 바꿔 연다
  for (const [locale, title] of [
    ['ko-KR', k('home.title')],
    ['en-US', en['home.title']],
  ] as const) {
    test(`저장 언어 없음 + 브라우저 ${locale} 이면 ${locale === 'ko-KR' ? '한국어' : '영어'}로 열린다`, async ({ browser, baseURL }) => {
      const ctx = await browser.newContext({ baseURL, locale })
      try {
        const page = await ctx.newPage()
        await page.goto('/')
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
        expect(await page.evaluate(() => localStorage.getItem('kiln:lang'))).toBeNull()
      } finally {
        await ctx.close()
      }
    })
  }
})

test.describe('흐름 8: 가져오기 시트와 스타일 한 곳', () => {
  test('가져오기 시트: 고른 탭은 밑줄과 굵은 글씨로 구분되고, 코드 탭은 한 줄 설명, Figma 탭은 접속 키와 도움말 링크를 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openExample(page)
    await page.getByRole('button', { name: k('src.code') }).click()
    const dialog = page.getByRole('dialog', { name: k('pj.importDraft') })
    const tabs = dialog.getByRole('tab')
    await expect(tabs).toHaveCount(5)
    const on = dialog.getByRole('tab', { selected: true })
    await expect(on).toHaveCount(1)
    await expect(on).toHaveText(k('src.code'))
    const look = (el: Element) => {
      const s = getComputedStyle(el)
      return { weight: Number(s.fontWeight), shadow: s.boxShadow }
    }
    const a = await on.evaluate(look)
    const b = await dialog.getByRole('tab', { selected: false }).first().evaluate(look)
    expect(a.weight).toBeGreaterThanOrEqual(700)
    expect(b.weight).toBeLessThan(700)
    // 색이 아니라 밑줄 그림자로도 다르다
    expect(a.shadow).not.toBe(b.shadow)
    await expect(dialog.getByText(k('im.kinds'), { exact: true })).toBeVisible()

    await dialog.getByRole('tab', { name: k('src.figma') }).click()
    await expect(dialog.getByRole('tab', { selected: true })).toHaveText(k('src.figma'))
    await expect(dialog.locator('.k-hm-lab').filter({ hasText: k('im.figToken') })).toBeVisible()
    const help = dialog.getByRole('link', { name: k('im.figTokenHow') })
    await expect(help).toHaveAttribute('href', /^https:\/\/help\.figma\.com\//)
    await expect(dialog).not.toContainText('액세스 토큰')
    await page.screenshot({ path: '.omc/ux-shots/import-sheet-1280.png' })
  })

  test('스타일 편집은 스타일 화면에만 있다: 다이얼 이름, 내보내기 한 곳, 작업대에는 요약과 편집 링크', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await page.getByRole('button', { name: k('home.styleLink') }).click()
    await page.getByRole('button', { name: k('home.styleGo'), exact: true }).click()
    await expect(page).toHaveURL(/\/p\/[^/]+\/style$/)

    for (const key of ['sy.hue', 'sy.unit', 'sy.motion'] as const) {
      await expect(page.getByText(k(key), { exact: true }).first()).toBeVisible()
    }
    // 코드 이름은 작은 보조 글씨로만
    await expect(page.locator('.k-sy-tag').first()).toBeVisible()
    // 내보내기는 한 곳, 파일 이름은 열기 전까지 보이지 않는다
    const exp = page.getByTestId('sy-export')
    await expect(page.getByTestId('sy-export')).toHaveCount(1)
    await expect(exp.locator('summary')).toContainText(k('sy.export'))
    await expect(page.getByText('tailwind-theme.css').first()).toBeHidden()
    await page.screenshot({ path: '.omc/ux-shots/style-page-1280.png' })
    await exp.locator('summary').click()
    await expect(page.getByText('tailwind-theme.css').first()).toBeVisible()

    // 작업대: 다이얼 없이 요약과 편집 링크
    await openExample(page)
    await expect(page.locator('input[type="range"]')).toHaveCount(0)
    await expect(page.getByTestId('sy-export')).toHaveCount(0)
    const edit = page.getByRole('link', { name: /스타일 편집/ })
    await expect(edit).toHaveText(k('pj.styleEdit'))
    await expect(edit).toHaveAttribute('href', /\/p\/[^/]+\/style$/)
    await page.screenshot({ path: '.omc/ux-shots/workbench-style-1280.png' })
    await edit.click()
    await expect(page).toHaveURL(/\/p\/[^/]+\/style$/)
    await expect(page.locator('input[type="range"]').first()).toBeVisible()
  })

  test('설정은 「키 없이도」 줄이 키 입력보다 먼저 나온다', async ({ page }) => {
    await page.goto('/settings')
    const first = page.getByTestId('st-nokey')
    await expect(first).toHaveText(k('st.noKey'))
    const y1 = (await first.boundingBox())!.y
    const y2 = (await page.getByRole('textbox').first().boundingBox())!.y
    expect(y1).toBeLessThan(y2)
  })
})

test.describe('흐름 9: 미리보기가 실제로 그려진다', () => {
  test('네트워크 제한 meta 가 붙은 미리보기에서 런타임이 돌고 핀 위치 보고가 앱에 도착한다', async ({ page }) => {
    await openExample(page)
    const frame = page.locator('iframe[sandbox="allow-scripts"]').first()
    await expect(frame).toBeVisible()
    // 제한 meta 는 문서에 들어 있고, 문서 안에서는 런타임이 요소에 번호를 붙였다(런타임 스크립트가 막히지 않았다)
    await expect(frame).toHaveAttribute('srcdoc', /connect-src 'none'; worker-src 'none'; form-action 'none'/)
    const inner = page.frameLocator('iframe[sandbox="allow-scripts"]').first()
    await expect(inner.locator('[data-kiln-el]').first()).toBeAttached()
    // 런타임이 보낸 rects 를 앱이 받아 핀을 그린다
    await expect(page.locator('.k-pin').first()).toBeVisible()
  })
})
