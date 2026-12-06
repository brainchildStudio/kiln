// 미리보기 iframe 안에서 도는 코드. scripts/build-preview.mjs 가 한 파일(IIFE)로 묶어 public/preview/runtime.js 에 둔다.
// React 를 번들해서 쓰므로 외부 CDN 호출이 없고 오프라인에서도 돈다.
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { createRoot } from 'react-dom/client'

type Win = Window & { __KILN_JS?: string }
const w = window as Win
const send = (msg: Record<string, unknown>) => parent.postMessage({ kiln: true, ...msg }, '*')

// 가져오기는 react 만 허용한다(검사 단계에서 다른 것은 걸러져 여기 오지 않는다)
const reactNs = { ...React, __esModule: true, default: (React as { default?: unknown }).default ?? React }
const modules: Record<string, unknown> = { react: reactNs, 'react/jsx-runtime': jsxRuntime }

class Boundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: Error) {
    send({ type: 'error', message: err.message })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function boot(js: string) {
  const mod: { exports: Record<string, unknown> } = { exports: {} }
  new Function('require', 'exports', 'module', js)(
    (name: string) => {
      if (!(name in modules)) throw new Error(`${name} 은 미리보기에서 쓸 수 없음`)
      return modules[name]
    },
    mod.exports,
    mod,
  )
  const ex = mod.exports
  const Comp = (ex.default ?? Object.values(ex).find((v) => typeof v === 'function')) as React.ComponentType | undefined
  if (!Comp) throw new Error('내보낸 컴포넌트 없음. export default 나 export function 필요')
  createRoot(document.getElementById('root')!).render(React.createElement(Boundary, null, React.createElement(Comp)))
}

// 위반 핀을 꽂을 요소의 자리를 부모에 알린다. 요소는 변환할 때 심은 data-kiln-el 번호로 찾는다
let queued = false
function report() {
  if (queued) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    const rects: Record<string, [number, number, number, number]> = {}
    document.querySelectorAll<HTMLElement>('[data-kiln-el]').forEach((el) => {
      const r = el.getBoundingClientRect()
      rects[el.dataset.kilnEl!] = [Math.round(r.left + scrollX), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)]
    })
    send({ type: 'rects', rects, height: Math.ceil(document.documentElement.scrollHeight), width: Math.ceil(document.documentElement.scrollWidth) })
  })
}

// 부모가 스타일 기준을 바꾸면 토큰 CSS 만 갈아 끼운다(다시 그리지 않고 토큰만 따라 움직임)
window.addEventListener('message', (e) => {
  if (e.source !== parent || e.data?.kiln !== 'tokens' || typeof e.data.css !== 'string') return
  const el = document.getElementById('kiln-tokens')
  if (el) el.textContent = e.data.css
})

window.addEventListener('error', (e) => send({ type: 'error', message: e.message }))
window.addEventListener('unhandledrejection', (e) => send({ type: 'error', message: String(e.reason?.message ?? e.reason) }))

function start() {
  try {
    if (w.__KILN_JS !== undefined) boot(w.__KILN_JS)
  } catch (err) {
    send({ type: 'error', message: (err as Error).message })
  }
  new ResizeObserver(report).observe(document.documentElement)
  new MutationObserver(report).observe(document.documentElement, { subtree: true, childList: true, attributes: true })
  window.addEventListener('load', report)
  report()
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
else start()
