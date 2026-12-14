import { defineConfig } from '@playwright/test'

// 사용자 흐름 e2e. 단위 시험(vitest, pnpm test)과 섞이지 않게 e2e/ 만 본다.
// 개발 서버는 이 시험이 직접 띄우고 끝나면 같이 끈다. 남이 띄운 서버는 쓰지 않는다(reuseExistingServer: false).
// 기본 포트 5173 은 평소 개발 서버가 쓰므로 비켜서 쓴다. 바꾸려면 E2E_PORT.
const PORT = Number(process.env.E2E_PORT ?? 5188)

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  globalSetup: './e2e/warmup.ts',
  outputDir: './e2e/.results',
  // 한 흐름은 순서대로 여러 화면을 지나므로 개별 제한을 넉넉히 둔다(고정 sleep 대신 상태를 기다림)
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: './e2e/.report' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    // 소리는 내지 않는다
    launchOptions: { args: ['--mute-audio'] },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    // pnpm dev = predev(미리보기 런타임 만들기) + vite. 포트가 쓰이고 있으면 다른 곳으로 가지 않고 실패한다
    command: `pnpm dev --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
