import { chromium } from '@playwright/test'
import { ko } from '../src/i18n/ko.ts'

/**
 * 개발 서버는 처음 보는 화면의 의존성을 그때 묶고 페이지를 다시 읽는다. 시험 도중에 그러면 클릭이 날아가므로,
 * 시험 전에 일회용 맥락으로 홈, 작업대, 설정을 한 번씩 열어 둔다(상태를 기다릴 뿐 sleep 은 없다).
 */
export default async function warmup() {
  const base = `http://127.0.0.1:${Number(process.env.E2E_PORT ?? 5188)}`
  const browser = await chromium.launch({ args: ['--mute-audio'] })
  try {
    const page = await (await browser.newContext()).newPage()
    await page.addInitScript(() => localStorage.setItem('kiln:lang', 'ko'))
    await page.goto(base)
    await page.getByRole('button', { name: ko['home.example'] }).click()
    await page.getByRole('group', { name: ko['nb.label'] }).waitFor()
    await page.getByRole('tab', { name: 'AI' }).click()
    await page.goto(`${base}/settings`)
    await page.getByText(ko['st.keysSub']).waitFor()
  } finally {
    await browser.close()
  }
}
