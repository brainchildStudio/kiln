// 미리보기 iframe 안에서 도는 코드. scripts/build-preview.mjs 가 한 파일(IIFE)로 묶어 public/preview/runtime.js 에 둔다.
// React 를 번들해서 쓰므로 외부 CDN 호출이 없고 오프라인에서도 돈다.
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { createRoot } from 'react-dom/client'
import { auditDom, parseRgb, type ContrastLevel, type Rgba } from './measure'
import { sampleStyle } from './styleSample'
import { shimModules } from './shim'

type Win = Window & { __KILN_JS?: string }
const w = window as Win
const send = (msg: Record<string, unknown>) => parent.postMessage({ kiln: true, ...msg }, '*')

// 가져오기는 허용 목록(src/preview/allow.ts)만 준다. 검사 단계에서 다른 것은 걸러져 여기 오지 않는다
const reactNs = { ...React, __esModule: true, default: (React as { default?: unknown }).default ?? React }
const modules: Record<string, unknown> = { react: reactNs, 'react/jsx-runtime': jsxRuntime, ...shimModules }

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
  // default 로 내보냈든 이름으로 내보냈든 렌더한다. 이름 내보내기는 대문자로 시작하는 함수를 먼저 고른다
  const named = Object.entries(ex).filter(([, v]) => typeof v === 'function')
  const Comp = (ex.default ?? named.find(([k]) => /^[A-Z]/.test(k))?.[1] ?? named[0]?.[1]) as React.ComponentType | undefined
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
    scheduleAudit()
  })
}

// 렌더 실측(대비, 누르는 크기, 가로 넘침). 무거워서 변화가 멎은 뒤에 한 번만 잰다. 폭과 테마가 바뀌어도 다시 잰다
const cvs = document.createElement('canvas')
cvs.width = cvs.height = 1
const g2 = cvs.getContext('2d', { willReadFrequently: true })
const colors = new Map<string, Rgba | null>()
// oklch 처럼 rgb 가 아닌 표기도 캔버스에 칠해 sRGB 로 읽는다
function resolveColor(css: string): Rgba | null {
  if (colors.has(css)) return colors.get(css)!
  let out = parseRgb(css)
  if (!out && g2) {
    g2.clearRect(0, 0, 1, 1)
    g2.fillStyle = css
    g2.fillRect(0, 0, 1, 1)
    const d = g2.getImageData(0, 0, 1, 1).data
    out = [d[0], d[1], d[2], d[3] / 255]
  }
  colors.set(css, out)
  return out
}
let auditTimer = 0
let level: ContrastLevel = 'AA'
// 스타일 읽기용 측정은 문서마다 한 번만 보낸다(첫 실측과 같은 때, 값은 그려진 그대로)
let styleSent = false
function scheduleAudit() {
  window.clearTimeout(auditTimer)
  auditTimer = window.setTimeout(() => {
    const dark = document.documentElement.dataset.theme === 'dark'
    // 바탕이 투명하게 끝나면 밝은 모드는 흰 캔버스로 본다. 어두운 모드는 바탕을 알 수 없어 건너뛴다
    send({ type: 'audit', ...auditDom(document, { resolve: resolveColor, canvas: dark ? null : [255, 255, 255], theme: dark ? 'dark' : 'light', level }) })
    if (!styleSent) {
      styleSent = true
      send({ type: 'styleread', samples: sampleStyle(document, resolveColor) })
    }
  }, 250)
}

// 고칠 값 미리보기: 요소 하나의 속성 하나를 잠깐 덮는다. 떠나면(clear) 원래 인라인 값으로 되돌린다
let tried: { node: HTMLElement; prop: string; value: string; priority: string } | null = null
function untry() {
  if (!tried) return
  if (tried.value) tried.node.style.setProperty(tried.prop, tried.value, tried.priority)
  else tried.node.style.removeProperty(tried.prop)
  tried = null
}

// 부모가 스타일 기준을 바꾸면 토큰 CSS 만 갈아 끼운다(다시 그리지 않고 토큰만 따라 움직임)
window.addEventListener('message', (e) => {
  if (e.source !== parent) return
  if (e.data?.kiln === 'theme') {
    // 토큰 CSS 의 :root[data-theme="dark"] 와 :root.dark, 그리고 Tailwind 의 dark: 변형이 함께 따라온다
    const root = document.documentElement
    const dark = e.data.theme === 'dark'
    // 같은 값을 다시 쓰면 MutationObserver 가 또 울려 rects 와 theme 이 서로 불러 대므로(실측이 영영 안 돎) 바뀔 때만 쓴다
    if (root.dataset.theme === (dark ? 'dark' : undefined)) return
    if (dark) root.dataset.theme = 'dark'
    else delete root.dataset.theme
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
    return
  }
  if (e.data?.kiln === 'level') {
    const next: ContrastLevel = e.data.level === 'AAA' ? 'AAA' : 'AA'
    if (next !== level) {
      level = next
      scheduleAudit()
    }
    return
  }
  if (e.data?.kiln === 'try') {
    untry()
    const { el, prop, value } = e.data as { el?: number; prop?: string; value?: string }
    const node = typeof el === 'number' ? document.querySelector<HTMLElement>(`[data-kiln-el="${el}"]`) : null
    if (node && typeof prop === 'string' && typeof value === 'string' && /^[a-z-]+$/.test(prop)) {
      tried = { node, prop, value: node.style.getPropertyValue(prop), priority: node.style.getPropertyPriority(prop) }
      node.style.setProperty(prop, value, 'important')
    }
    return
  }
  if (e.data?.kiln !== 'tokens' || typeof e.data.css !== 'string') return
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
