import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { pageHandler } from './api/_lib/page.ts'

// 개발 서버에서 Vercel 함수(api/page.ts)와 같은 길을 연다. KILN_ALLOW_LOCAL=1 이면 시험용으로 내 컴퓨터 안 주소도 받는다(배포에는 없음)
const pageApi = (): Plugin => ({
  name: 'kiln-page-api',
  configureServer(server) {
    server.middlewares.use('/api/page', (req, res) => {
      void pageHandler({ method: req.method, url: req.url }, res, { allowLocal: process.env.KILN_ALLOW_LOCAL === '1' })
    })
  },
})

export default defineConfig({
  plugins: [react(), pageApi()],
  // 검사 worker 가 oxc wasm 을 최상위 await 로 불러와서 es 형식이어야 한다
  worker: { format: 'es' },
  // 토큰 CSS 를 ?raw 로 읽는 코드(스타일 기준)를 시험에서도 실제 내용으로 읽는다. 다른 css 는 비워 둔다
  test: { environment: 'node', setupFiles: ['./src/test-setup.ts'], css: { include: [/default-tokens\.css/] } },
})
