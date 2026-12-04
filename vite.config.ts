import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // 검사 worker 가 oxc wasm 을 최상위 await 로 불러와서 es 형식이어야 한다
  worker: { format: 'es' },
  test: { environment: 'node' },
})
