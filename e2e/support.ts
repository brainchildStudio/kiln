import { test as base, expect, type Download, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { ko } from '../src/i18n/ko.ts'

export { expect }

type Key = keyof typeof ko

/** 화면 문구는 ko 사전에서 읽는다(문구가 바뀌어도 시험은 따라간다) */
export const k = (key: Key, vars?: Record<string, string | number>): string => {
  const s: string = ko[key]
  return vars ? s.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : s
}

/** 문구 속 {n} 같은 자리를 숫자로 받는 정규식(개수가 달라져도 잡는다) */
export const pattern = (key: Key, vars: Record<string, string> = {}): RegExp => {
  const esc = ko[key].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const src = esc.replace(/\\\{(\w+)\\\}/g, (_m, name: string) => vars[name] ?? '\\d+')
  return new RegExp(src)
}

/**
 * 시험마다 새 브라우저 맥락(저장소 비어 있음)에서 시작한다.
 * 언어는 한국어로 고정하고, 앱이 낸 곳 밖으로 나가는 요청(외부 주소, 로컬 브리지)은 모두 끊는다.
 */
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const origin = new URL(baseURL!).origin
    await page.addInitScript(() => localStorage.setItem('kiln:lang', 'ko'))
    await page.route('**/*', (route) => {
      const url = route.request().url()
      if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      return route.abort()
    })
    await use(page)
  },
})

/** 내려받은 zip 의 파일 이름과 내용 */
export async function readZip(download: Download): Promise<Record<string, string>> {
  const path = await download.path()
  const { readFile } = await import('node:fs/promises')
  const files = unzipSync(new Uint8Array(await readFile(path)))
  return Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]))
}

/** 홈에서 「예시로 보기」를 눌러 작업대가 열릴 때까지 간다 */
export async function openExample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: k('home.example') }).click()
  await expect(page).toHaveURL(/\/w\//)
}

/** 홈의 주 입력(점검할 시안). 홈에는 이 입력이 하나뿐이고, 사이트 주소 입력은 작은 링크를 눌러야 따로 열린다 */
export const homeInput = (page: Page) => page.getByRole('textbox', { name: k('home.boxLabel') })

/** 홈의 「점검 시작」 */
export const homeGo = (page: Page) => page.getByRole('button', { name: k('home.go') })

/** 홈의 주 입력에 코드를 넣고 점검을 시작해 시안 화면이 열릴 때까지 간다 */
export async function startFromPaste(page: Page, code: string) {
  await page.goto('/')
  await homeInput(page).fill(code)
  await homeGo(page).click()
  await expect(page).toHaveURL(/\/w\//)
}

/** 클립보드 읽기를 시험용으로 바꾼다(권한 상태에 기대지 않는다). text 가 null 이면 권한 거부 */
export async function stubClipboard(page: Page, text: string | null) {
  await page.addInitScript((value) => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: () => (value === null ? Promise.reject(new DOMException('denied', 'NotAllowedError')) : Promise.resolve(value)) },
    })
  }, text)
}
