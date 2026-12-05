import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// 개발 서버에서만: 클레이 스튜디오의 public/models 를 3D 작업대 예시로 보여 준다.
// 빌드(apply: 'serve' 가 아니면 빠짐)에는 들어가지 않는다. 폴더는 CLAY_STUDIO_DIR 로 바꾼다.
function devModels(): Plugin {
  const dir = process.env.CLAY_STUDIO_DIR ?? join(homedir(), 'Works_jiyu/lab/clay-studio')
  const models = resolve(dir, 'public/models')
  const thumbs = resolve(dir, 'public/thumbs')
  const NAMES: Record<string, string> = { boomchi: '붐치', hochi: '호치', solchi: '솔치', menchi: '멘치', dandi: '단디' }
  const inside = (root: string, rel: string) => {
    const p = resolve(root, rel)
    return p.startsWith(root + sep) && existsSync(p) && statSync(p).isFile() ? p : null
  }
  return {
    name: 'kiln-dev-models',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev-models', (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const path = decodeURIComponent(url.pathname)
        if (path === '/index.json') {
          if (!existsSync(models)) {
            res.setHeader('content-type', 'application/json')
            return void res.end('[]')
          }
          const list: object[] = readdirSync(models)
            .filter((f) => f.endsWith('.glb'))
            .map((f) => {
              const id = f.replace(/\.glb$/, '')
              return { id: `dev-${id}`, name: NAMES[id] ?? id, kind: 'character', url: `/__dev-models/m/${f}`, thumb: inside(thumbs, `${id}.png`) ? `/__dev-models/t/${id}.png` : null }
            })
          const iconsJson = join(models, 'icons.json')
          if (existsSync(iconsJson)) {
            for (const e of JSON.parse(readFileSync(iconsJson, 'utf8')) as { id: string; name: string; files: { clay?: string }; thumb?: string }[]) {
              const file = e.files.clay?.replace(/^\/models\//, '')
              if (file && inside(models, file)) list.push({ id: `dev-${e.id}`, name: e.name, kind: 'icon', url: `/__dev-models/m/${file}`, thumb: inside(thumbs, `${e.id}.png`) ? `/__dev-models/t/${e.id}.png` : null })
            }
          }
          res.setHeader('content-type', 'application/json')
          return void res.end(JSON.stringify(list))
        }
        const m = /^\/([mt])\/(.+)$/.exec(path)
        const file = m && inside(m[1] === 'm' ? models : thumbs, m[2])
        if (!file) return next()
        res.setHeader('content-type', m![1] === 'm' ? 'model/gltf-binary' : 'image/png')
        createReadStream(file).pipe(res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devModels()],
  // 검사 worker 가 oxc wasm 을 최상위 await 로 불러와서 es 형식이어야 한다
  worker: { format: 'es' },
  // 토큰 CSS 를 ?raw 로 읽는 코드(스타일 기준)를 시험에서도 실제 내용으로 읽는다. 다른 css 는 비워 둔다
  test: { environment: 'node', css: { include: [/default-tokens\.css/] } },
})
