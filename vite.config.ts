import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // 검사 worker 가 oxc wasm 을 최상위 await 로 불러와서 es 형식이어야 한다
  worker: { format: 'es' },
  // 토큰 CSS 를 ?raw 로 읽는 코드(스타일 기준)를 시험에서도 실제 내용으로 읽는다. 다른 css 는 비워 둔다
  test: { environment: 'node', setupFiles: ['./src/test-setup.ts'], css: { include: [/default-tokens\.css/] } },
})
